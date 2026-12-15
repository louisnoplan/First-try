import { ApiError } from './http.js';
import { isValidTimeZone, type PushSender, type ReminderStore, type StoredReminder } from './reminders.js';
import type { ReminderSubscribeRequest, ReminderUpdateRequest } from './schemas.js';

/** Obergrenze, damit ein geleakter Zugangscode nicht beliebig viel Speicher füllt. */
export const MAX_REMINDERS = 50;

export interface ReminderDeps {
  store: () => ReminderStore;
  sender: () => PushSender;
  id: (endpoint: string) => string;
  now?: () => Date;
}

function checkZone(tz: string | undefined) {
  if (tz !== undefined && !isValidTimeZone(tz)) throw new ApiError('bad_request', 'Unbekannte Zeitzone.');
}

export function reminderApi(d: ReminderDeps) {
  const now = () => (d.now ?? (() => new Date()))();
  const find = async (endpoint: string) => {
    const r = await d.store().get(d.id(endpoint));
    if (!r) throw new ApiError('bad_request', 'Für dieses Gerät ist keine Erinnerung eingerichtet.');
    return r;
  };
  return {
    async subscribe(r: ReminderSubscribeRequest) {
      checkZone(r.timeZone);
      const store = d.store();
      const id = d.id(r.subscription.endpoint);
      const existing = await store.get(id);
      if (!existing && (await store.count()) >= MAX_REMINDERS) throw new ApiError('rate_limited', 'Es sind schon zu viele Geräte angemeldet.');
      const rec: StoredReminder = {
        ...existing,
        ...r.state,
        id,
        subscription: r.subscription,
        time: r.time,
        timeZone: r.timeZone,
        createdAt: existing?.createdAt ?? now().toISOString(),
      };
      await store.put(rec);
      return { ok: true as const };
    },
    async update(r: ReminderUpdateRequest) {
      checkZone(r.timeZone);
      const rec = await find(r.endpoint);
      await d.store().put({ ...rec, ...r.state, time: r.time ?? rec.time, timeZone: r.timeZone ?? rec.timeZone });
      return { ok: true as const };
    },
    async unsubscribe(r: { endpoint: string }) {
      await d.store().remove(d.id(r.endpoint));
      return { ok: true as const };
    },
    async test(r: { endpoint: string }) {
      const rec = await find(r.endpoint);
      const res = await d.sender().send(rec.subscription, {
        title: 'Erinnerungen funktionieren 🎉',
        body: `Du wirst täglich um ${rec.time} Uhr erinnert – aber nur, wenn du an dem Tag noch nicht gelernt hast.`,
        url: '/',
      });
      if (res === 'gone') {
        await d.store().remove(rec.id);
        throw new ApiError('bad_request', 'Die Anmeldung ist abgelaufen. Bitte Erinnerungen neu einschalten.');
      }
      if (res === 'error') throw new ApiError('upstream', 'Die Testnachricht konnte nicht gesendet werden.');
      return { ok: true as const };
    },
  };
}
