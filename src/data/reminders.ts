/**
 * Tägliche Lernerinnerung per Web Push. Die Lerndaten bleiben auf dem Gerät;
 * der Server kennt nur Uhrzeit, Zeitzone und den zuletzt gemeldeten Stand
 * (gelernt am, Serie, fällige Karten), damit er entscheiden kann, ob er erinnert.
 */
import type { DeviceStateInput } from '../../api/_lib/schemas';
import { AiRequestError, callAi } from '@/lib/aiClient';
import { computeDeckStats } from '@/domain/deckStats';
import { toLocalDateString } from '@/domain/dates';
import { learningStreak } from '@/domain/stats';
import { getAppSetting, setAppSetting } from './appSettings';
import { db } from './db';

export type PushSupport = 'supported' | 'unsupported' | 'ios-install' | 'denied';

export function pushSupport(): PushSupport {
  if (typeof window === 'undefined') return 'unsupported';
  const hasApi = 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window;
  const ios = /iPad|iPhone|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  const standalone = window.matchMedia?.('(display-mode: standalone)').matches || (navigator as { standalone?: boolean }).standalone === true;
  // iPhone/iPad: Push gibt es nur für installierte Web-Apps (Home-Bildschirm)
  if (ios && !standalone) return 'ios-install';
  if (!hasApi) return 'unsupported';
  if (Notification.permission === 'denied') return 'denied';
  return 'supported';
}

export const timeZone = () => Intl.DateTimeFormat().resolvedOptions().timeZone || 'Europe/Berlin';

function base64UrlToBytes(s: string): Uint8Array<ArrayBuffer> {
  const pad = '='.repeat((4 - (s.length % 4)) % 4);
  const bin = atob((s + pad).replace(/-/g, '+').replace(/_/g, '/'));
  const out = new Uint8Array(new ArrayBuffer(bin.length));
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}

const sameKey = (a: ArrayBuffer | null, b: Uint8Array) => !!a && a.byteLength === b.length && new Uint8Array(a).every((x, i) => x === b[i]);

/** Aktueller Lernstand für den Erinnerungstext. */
export async function currentDeviceState(now = new Date()): Promise<DeviceStateInput> {
  const times = (await db.reviewLog.orderBy('at').keys()) as string[];
  const last = times.at(-1);
  const [cardIds, progress] = await Promise.all([db.cards.filter((c) => !c.deletedAt).primaryKeys(), db.progress.toArray()]);
  const due = computeDeckStats(progress, new Set(cardIds as string[]), now).due;
  return {
    studiedOn: last ? toLocalDateString(new Date(last)) : undefined,
    streak: learningStreak(times, now).current,
    due,
  };
}

async function registration() {
  if (!('serviceWorker' in navigator)) throw new Error('Kein Service Worker');
  return navigator.serviceWorker.ready;
}

const LAST_SYNC_KEY = 'karteikarten-erinnerung-stand';

/** Erinnerungen einschalten: Erlaubnis holen, beim Push-Dienst anmelden, beim Server speichern. */
export async function enableReminders(time: string): Promise<void> {
  const code = await getAppSetting('accessCode');
  if (!code) throw new AiRequestError('no-code');
  const permission = await Notification.requestPermission();
  if (permission !== 'granted') throw new Error('Benachrichtigungen wurden nicht erlaubt.');
  const { publicKey } = await callAi<{ publicKey: string }>('/api/reminders/key', code, undefined, 15_000);
  const key = base64UrlToBytes(publicKey);
  const reg = await registration();
  let sub = await reg.pushManager.getSubscription();
  if (sub && !sameKey(sub.options.applicationServerKey, key)) {
    await sub.unsubscribe();
    sub = null;
  }
  sub ??= await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: key });
  const json = sub.toJSON() as { endpoint: string; keys: { p256dh: string; auth: string } };
  const state = await currentDeviceState();
  await callAi('/api/reminders/subscribe', code, { subscription: { endpoint: json.endpoint, keys: json.keys }, time, timeZone: timeZone(), state });
  await setAppSetting('reminderTime', time);
  await setAppSetting('reminderEndpoint', json.endpoint);
  localStorage.setItem(LAST_SYNC_KEY, JSON.stringify({ ...state, tz: timeZone() }));
}

export async function disableReminders(): Promise<void> {
  const endpoint = await getAppSetting('reminderEndpoint');
  await setAppSetting('reminderEndpoint', '');
  localStorage.removeItem(LAST_SYNC_KEY);
  try {
    const sub = await (await registration()).pushManager.getSubscription();
    await sub?.unsubscribe();
  } catch {
    /* lokal egal – der Server entfernt tote Anmeldungen ohnehin */
  }
  if (endpoint) await callAi('/api/reminders/unsubscribe', await getAppSetting('accessCode'), { endpoint }).catch(() => undefined);
}

export async function changeReminderTime(time: string): Promise<void> {
  const endpoint = await getAppSetting('reminderEndpoint');
  await setAppSetting('reminderTime', time);
  if (endpoint) await callAi('/api/reminders/update', await getAppSetting('accessCode'), { endpoint, time, timeZone: timeZone() });
}

export async function sendTestReminder(): Promise<void> {
  const endpoint = await getAppSetting('reminderEndpoint');
  if (!endpoint) throw new Error('Erinnerungen sind nicht eingeschaltet.');
  await callAi('/api/reminders/test', await getAppSetting('accessCode'), { endpoint });
}

/**
 * Meldet den Lernstand, falls er sich geändert hat (z. B. nach einer Lernrunde),
 * damit die Erinnerung ausfällt, wenn heute schon gelernt wurde.
 */
export async function syncReminderState(): Promise<void> {
  const endpoint = await getAppSetting('reminderEndpoint');
  const code = await getAppSetting('accessCode');
  if (!endpoint || !code || !navigator.onLine) return;
  // Anmeldung beim Push-Dienst verloren (z. B. Browserdaten gelöscht)? Dann still neu anmelden.
  const sub = await (await registration()).pushManager.getSubscription();
  if (!sub || sub.endpoint !== endpoint) {
    if (Notification.permission === 'granted') await enableReminders(await getAppSetting('reminderTime'));
    else await setAppSetting('reminderEndpoint', '');
    return;
  }
  const state = await currentDeviceState();
  const serialized = JSON.stringify({ ...state, tz: timeZone() });
  if (localStorage.getItem(LAST_SYNC_KEY) === serialized) return;
  try {
    await callAi('/api/reminders/update', code, { endpoint, timeZone: timeZone(), state });
    localStorage.setItem(LAST_SYNC_KEY, serialized);
  } catch (e) {
    // Server kennt das Gerät nicht mehr ⇒ neu anmelden
    if (e instanceof AiRequestError && e.kind === 'bad_request') await enableReminders(await getAppSetting('reminderTime'));
    else throw e;
  }
}
