/** Datums-Hilfen. Zieldaten sind Kalendertage (YYYY-MM-DD) in lokaler Zeit. */

const DAY_MS = 24 * 60 * 60 * 1000;

export function toLocalDateString(d: Date): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

export function parseLocalDate(s: string): Date {
  const [y, m, d] = s.split('-').map(Number);
  return new Date(y!, m! - 1, d!);
}

export function isValidDateString(s: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(s)) return false;
  return toLocalDateString(parseLocalDate(s)) === s;
}

/** Ganze Kalendertage von `today` bis `target` (negativ = vorbei). Sommerzeit-sicher. */
export function daysUntil(target: string, today: Date = new Date()): number {
  const a = parseLocalDate(toLocalDateString(today));
  const b = parseLocalDate(target);
  return Math.round((b.getTime() - a.getTime()) / DAY_MS);
}

/** Kurztext für ein Zieldatum, z. B. „heute“, „morgen“, „in 12 Tagen“, „vor 3 Tagen“. */
export function formatCountdown(days: number): string {
  if (days === 0) return 'heute';
  if (days === 1) return 'morgen';
  if (days === -1) return 'gestern';
  if (days > 1) return `in ${days} Tagen`;
  return `vor ${-days} Tagen`;
}

export function formatDateDe(s: string): string {
  return parseLocalDate(s).toLocaleDateString('de-DE', { day: 'numeric', month: 'short', year: 'numeric' });
}

/** Restzeit bis zum Ziel, z. B. „Noch 58 Tage“, „Noch 1 Tag“, „Heute“, „Vorbei (vor 3 Tagen)“. */
export function formatRemaining(days: number): string {
  if (days < 0) return `Vorbei (${formatCountdown(days)})`;
  if (days === 0) return 'Heute';
  return days === 1 ? 'Noch 1 Tag' : `Noch ${days} Tage`;
}

/** Lokaler Tagesbeginn (00:00) von `d` plus `days` Tage. */
export function startOfDay(d: Date, days = 0): Date {
  return new Date(d.getFullYear(), d.getMonth(), d.getDate() + days);
}
