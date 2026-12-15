import { describe, expect, it, vi } from 'vitest';
import { checkCronSecret } from './pushServer.js';
import { MAX_REMINDERS, reminderApi } from './reminderApi.js';
import { localNow, memoryStore, previousDay, reminderMessage, runReminders, shouldRemind, type PushSender, type StoredReminder } from './reminders.js';
import { reminderSubscribeSchema } from './schemas.js';

const sub = (endpoint = 'https://push.example/abc') => ({ endpoint, keys: { p256dh: 'p', auth: 'a' } });
const rec = (over: Partial<StoredReminder> = {}): StoredReminder => ({
  id: 'r1',
  subscription: sub(),
  time: '19:00',
  timeZone: 'Europe/Berlin',
  createdAt: '2026-12-01T00:00:00Z',
  ...over,
});
// 15.12.2026, 18:10 UTC = 19:10 in Berlin (Winterzeit)
const at1910 = new Date('2026-12-15T18:10:00Z');

describe('Zeitlogik', () => {
  it('rechnet in der Zeitzone des Geräts', () => {
    expect(localNow(at1910, 'Europe/Berlin')).toEqual({ date: '2026-12-15', minutes: 19 * 60 + 10 });
    expect(localNow(at1910, 'America/New_York')).toEqual({ date: '2026-12-15', minutes: 13 * 60 + 10 });
    expect(localNow(new Date('2026-12-15T23:30:00Z'), 'Europe/Berlin').date).toBe('2026-12-16');
    expect(previousDay('2027-01-01')).toBe('2026-12-31');
  });

  it('erinnert einmal am Tag im Zeitfenster und nur, wenn noch nicht gelernt', () => {
    expect(shouldRemind(rec(), at1910)).toEqual({ send: true, today: '2026-12-15' });
    expect(shouldRemind(rec({ time: '19:30' }), at1910).send).toBe(false);
    expect(shouldRemind(rec({ time: '15:00' }), at1910).send).toBe(false); // Fenster (3 h) vorbei
    expect(shouldRemind(rec({ lastSentOn: '2026-12-15' }), at1910).send).toBe(false);
    expect(shouldRemind(rec({ studiedOn: '2026-12-15' }), at1910).send).toBe(false);
    expect(shouldRemind(rec({ timeZone: 'America/New_York' }), at1910).send).toBe(false);
  });

  it('Text: Serie nur, wenn gestern gelernt wurde', () => {
    expect(reminderMessage({ studiedOn: '2026-12-14', streak: 9, due: 12 }, '2026-12-15').title).toContain('9 Tage');
    expect(reminderMessage({ studiedOn: '2026-12-10', streak: 9, due: 1 }, '2026-12-15')).toEqual({
      title: 'Zeit zum Lernen',
      body: '1 Karte ist fällig. Ein paar Minuten reichen.',
      url: '/',
    });
  });
});

describe('Erinnerungslauf', () => {
  it('sendet, merkt sich den Tag und entfernt abgelaufene Anmeldungen', async () => {
    const store = memoryStore();
    await store.put(rec());
    await store.put(rec({ id: 'r2', subscription: sub('https://push.example/gone') }));
    await store.put(rec({ id: 'r3', studiedOn: '2026-12-15' }));
    const send = vi.fn<PushSender['send']>(async (s) => (s.endpoint.endsWith('gone') ? 'gone' : 'ok'));
    expect(await runReminders(store, { send }, at1910)).toEqual({ checked: 3, sent: 1, removed: 1, failed: 0 });
    expect((await store.get('r1'))?.lastSentOn).toBe('2026-12-15');
    expect(await store.get('r2')).toBeUndefined();
    expect((await runReminders(store, { send }, at1910)).sent).toBe(0);
  });
});

describe('Erinnerungs-API', () => {
  const make = () => {
    const store = memoryStore();
    const send = vi.fn<PushSender['send']>(async () => 'ok');
    const api = reminderApi({ store: () => store, sender: () => ({ send }), id: (e) => `id:${e}`, now: () => at1910 });
    return { store, send, api };
  };

  it('anmelden, Lernstand melden, Test, abmelden', async () => {
    const { store, send, api } = make();
    await api.subscribe({ subscription: sub(), time: '18:30', timeZone: 'Europe/Berlin', state: { due: 4 } });
    await api.update({ endpoint: sub().endpoint, state: { studiedOn: '2026-12-15', streak: 3 } });
    expect(await store.get(`id:${sub().endpoint}`)).toMatchObject({ time: '18:30', due: 4, streak: 3, studiedOn: '2026-12-15' });
    await api.test({ endpoint: sub().endpoint });
    expect(send).toHaveBeenCalledOnce();
    await api.unsubscribe({ endpoint: sub().endpoint });
    expect(await store.count()).toBe(0);
    await expect(api.update({ endpoint: sub().endpoint, time: '10:00' })).rejects.toMatchObject({ code: 'bad_request' });
  });

  it('prüft Zeitzone und Obergrenze', async () => {
    const { store, api } = make();
    await expect(api.subscribe({ subscription: sub(), time: '18:30', timeZone: 'Mars/Olympus' })).rejects.toMatchObject({ code: 'bad_request' });
    for (let i = 0; i < MAX_REMINDERS; i++) await store.put(rec({ id: `x${i}` }));
    await expect(api.subscribe({ subscription: sub(), time: '18:30', timeZone: 'Europe/Berlin' })).rejects.toMatchObject({ code: 'rate_limited' });
  });

  it('Format: nur https-Endpunkte und gültige Uhrzeiten', () => {
    const base = { subscription: sub(), time: '07:05', timeZone: 'Europe/Berlin' };
    expect(reminderSubscribeSchema.safeParse(base).success).toBe(true);
    expect(reminderSubscribeSchema.safeParse({ ...base, time: '24:00' }).success).toBe(false);
    expect(reminderSubscribeSchema.safeParse({ ...base, subscription: sub('http://evil.example/x') }).success).toBe(false);
  });
});

describe('Zeitdienst-Schlüssel', () => {
  const req = (auth?: string) => new Request('http://x/api/reminders/cron', { headers: auth ? { authorization: auth } : {} });
  it('verlangt den richtigen Bearer-Schlüssel', () => {
    expect(() => checkCronSecret(req('Bearer geheim'), 'geheim')).not.toThrow();
    expect(() => checkCronSecret(req('Bearer falsch'), 'geheim')).toThrow();
    expect(() => checkCronSecret(req(), 'geheim')).toThrow();
    expect(() => checkCronSecret(req('Bearer geheim'), undefined)).toThrow(/CRON_SECRET/);
  });
});

describe('Versand mit web-push', () => {
  it('verschlüsselt und signiert die Nachricht', async () => {
    const { createECDH, randomBytes } = await import('node:crypto');
    const { generateRequestDetails, generateVAPIDKeys } = await import('web-push');
    const { pushOptions } = await import('./pushServer.js');
    const ecdh = createECDH('prime256v1');
    ecdh.generateKeys();
    const subscription = { endpoint: 'https://push.example/x', keys: { p256dh: ecdh.getPublicKey('base64url'), auth: randomBytes(16).toString('base64url') } };
    const details = generateRequestDetails(subscription, '{"title":"T"}', pushOptions({ ...generateVAPIDKeys(), subject: 'mailto:test@example.com' }));
    expect(details.headers).toMatchObject({ 'Content-Encoding': 'aes128gcm', TTL: 14400 });
    expect(String(details.headers.Authorization)).toMatch(/^vapid t=.+, k=.+/);
    expect((details.body as Buffer).length).toBeGreaterThan(50);
  });

  it('erkennt abgelaufene Anmeldungen und Fehler', async () => {
    const { webPushSender } = await import('./pushServer.js');
    const vapid = { publicKey: 'p', privateKey: 'k', subject: 'mailto:x@example.com' };
    const fail = (statusCode: number) => (async () => Promise.reject(Object.assign(new Error('x'), { statusCode }))) as never;
    const payload = { title: 'T', body: 'B', url: '/' };
    expect(await webPushSender(vapid, (async () => ({ statusCode: 201 })) as never).send(sub(), payload)).toBe('ok');
    expect(await webPushSender(vapid, fail(410)).send(sub(), payload)).toBe('gone');
    expect(await webPushSender(vapid, fail(404)).send(sub(), payload)).toBe('gone');
    vi.spyOn(console, 'error').mockImplementation(() => {});
    expect(await webPushSender(vapid, fail(500)).send(sub(), payload)).toBe('error');
  });
});
