/**
 * Lernerinnerungen per Web Push. Reine Logik (wann, welcher Text) und
 * Schnittstellen für Speicher und Versand – getrennt, damit testbar.
 */

export interface PushSubscriptionJson {
  endpoint: string;
  keys: { p256dh: string; auth: string };
}

/** Was das Gerät zuletzt gemeldet hat (die Lerndaten liegen ja nur auf dem Gerät). */
export interface DeviceState {
  /** Letzter Lerntag (YYYY-MM-DD, Ortszeit des Geräts) */
  studiedOn?: string;
  /** Lernserie bis einschließlich studiedOn */
  streak?: number;
  /** Fällige Karten beim letzten Melden */
  due?: number;
}

export interface StoredReminder extends DeviceState {
  id: string;
  subscription: PushSubscriptionJson;
  /** Uhrzeit HH:MM in `timeZone` */
  time: string;
  timeZone: string;
  lastSentOn?: string;
  createdAt: string;
}

export interface ReminderStore {
  get(id: string): Promise<StoredReminder | undefined>;
  put(r: StoredReminder): Promise<void>;
  remove(id: string): Promise<void>;
  list(): Promise<StoredReminder[]>;
  count(): Promise<number>;
}

export interface PushPayload {
  title: string;
  body: string;
  url: string;
}

export type SendResult = 'ok' | 'gone' | 'error';

export interface PushSender {
  send(sub: PushSubscriptionJson, payload: PushPayload): Promise<SendResult>;
}

/** Spätestens so lange nach der Wunschzeit wird noch erinnert (falls der Zeitdienst mal hängt). */
export const SEND_WINDOW_MINUTES = 180;

/** Datum (YYYY-MM-DD) und Minuten seit Mitternacht in einer Zeitzone. */
export function localNow(now: Date, timeZone: string): { date: string; minutes: number } {
  const parts = Object.fromEntries(
    new Intl.DateTimeFormat('en-CA', { timeZone, year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' })
      .formatToParts(now)
      .map((p) => [p.type, p.value]),
  );
  return { date: `${parts.year}-${parts.month}-${parts.day}`, minutes: Number(parts.hour) * 60 + Number(parts.minute) };
}

export const minutesOf = (hhmm: string) => Number(hhmm.slice(0, 2)) * 60 + Number(hhmm.slice(3, 5));

export function isValidTimeZone(tz: string): boolean {
  try {
    new Intl.DateTimeFormat('en', { timeZone: tz });
    return true;
  } catch {
    return false;
  }
}

/** Tag vor `date` (YYYY-MM-DD). */
export function previousDay(date: string): string {
  const d = new Date(`${date}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() - 1);
  return d.toISOString().slice(0, 10);
}

/** Soll jetzt erinnert werden? Nur einmal am Tag, nur wenn heute noch nicht gelernt wurde. */
export function shouldRemind(r: StoredReminder, now: Date): { send: boolean; today: string } {
  const { date, minutes } = localNow(now, r.timeZone);
  const start = minutesOf(r.time);
  const inWindow = minutes >= start && minutes < start + SEND_WINDOW_MINUTES;
  return { send: inWindow && r.lastSentOn !== date && r.studiedOn !== date, today: date };
}

export function reminderMessage(r: DeviceState, today: string): PushPayload {
  const streak = r.studiedOn === previousDay(today) ? (r.streak ?? 0) : 0;
  const due = r.due ?? 0;
  const dueText = due === 1 ? '1 Karte ist fällig.' : due > 1 ? `${due} Karten sind fällig.` : 'Eine kurze Runde hält dein Wissen frisch.';
  if (streak >= 2) {
    return { title: `🔥 ${streak} Tage in Folge – mach weiter!`, body: `Lerne heute noch, damit deine Serie hält. ${dueText}`, url: '/' };
  }
  return { title: 'Zeit zum Lernen', body: due > 0 ? `${dueText} Ein paar Minuten reichen.` : dueText, url: '/' };
}

/** Ein Durchlauf des Zeitdiensts. */
export async function runReminders(store: ReminderStore, sender: PushSender, now = new Date()) {
  let sent = 0;
  let removed = 0;
  let failed = 0;
  const all = await store.list();
  for (const r of all) {
    const { send, today } = shouldRemind(r, now);
    if (!send) continue;
    const result = await sender.send(r.subscription, reminderMessage(r, today));
    if (result === 'gone') {
      await store.remove(r.id);
      removed++;
    } else if (result === 'ok') {
      await store.put({ ...r, lastSentOn: today });
      sent++;
    } else failed++;
  }
  return { checked: all.length, sent, removed, failed };
}

export function memoryStore(): ReminderStore {
  const m = new Map<string, StoredReminder>();
  return {
    get: async (id) => m.get(id),
    put: async (r) => void m.set(r.id, r),
    remove: async (id) => void m.delete(id),
    list: async () => [...m.values()],
    count: async () => m.size,
  };
}
