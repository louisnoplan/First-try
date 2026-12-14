import { daysUntil, parseLocalDate, startOfDay } from '../dates';
import { NEW_PER_DAY_MAX } from '../deckForm';

/**
 * Zieldatum-Planung (Plan 5.6). Alle Funktionen sind neutral, wenn kein
 * (zukünftiges) Zieldatum gesetzt ist.
 */

/** Ab so vielen neuen Karten pro Tag gilt der Plan als „nicht mehr schaffbar“ */
export const REASONABLE_NEW_PER_DAY = 60;

/** Puffertage vor dem Ziel, in denen nur noch wiederholt wird */
export function bufferDays(daysLeft: number): number {
  return Math.min(3, Math.floor(daysLeft / 4));
}

function activeDaysLeft(targetDate: string | undefined, today: Date): number | null {
  if (!targetDate) return null;
  const t = daysUntil(targetDate, today);
  return t > 0 ? t : null;
}

/**
 * Wie viele neue Karten heute eingeführt werden sollen: mindestens die
 * Stapel-Einstellung, bei knapper Zeit so viele, dass alle Karten vor dem
 * Puffer die MC- und Schreibstufe durchlaufen können.
 */
export function effectiveNewPerDay(
  deck: { newPerDay: number; targetDate?: string },
  newCards: number,
  today: Date,
): number {
  const t = activeDaysLeft(deck.targetDate, today);
  if (t === null || newCards === 0) return deck.newPerDay;
  const introDays = Math.max(1, t - bufferDays(t) - 2);
  return Math.min(NEW_PER_DAY_MAX, Math.max(deck.newPerDay, Math.ceil(newCards / introDays)));
}

/** Höchstes Wiederholungsintervall, damit jede Karte vor dem Ziel noch ~2× drankommt. */
export function maxIntervalForTarget(targetDate: string | undefined, today: Date): number | null {
  const t = activeDaysLeft(targetDate, today);
  if (t === null) return null;
  return Math.max(1, Math.floor((t - 1) / 2));
}

/**
 * Begrenzt einen Fälligkeitstermin: spätestens am Vortag des Ziels
 * (aber frühestens morgen).
 */
export function clampDueToTarget(due: Date, targetDate: string | undefined, today: Date): Date {
  const t = activeDaysLeft(targetDate, today);
  if (t === null) return due;
  const dayBefore = startOfDay(parseLocalDate(targetDate!), -1);
  const tomorrow = startOfDay(today, 1);
  const latest = dayBefore < tomorrow ? tomorrow : dayBefore;
  return due > latest ? latest : due;
}

export type ForecastStatus = 'on-track' | 'tight' | 'not-feasible' | 'none';

export interface TargetForecast {
  status: ForecastStatus;
  daysLeft: number | null;
  /** Empfohlene neue Karten pro Tag */
  newPerDay: number;
  /** Anteil der Karten in der Wiederholungsphase (0–1) */
  learnedShare: number;
}

/** Prognose für die Anzeige: im Plan / knapp / nicht mehr schaffbar. */
export function forecastTarget(
  deck: { newPerDay: number; targetDate?: string },
  counts: { total: number; fresh: number; review: number },
  today: Date,
): TargetForecast {
  const learnedShare = counts.total ? counts.review / counts.total : 0;
  const daysLeft = deck.targetDate ? daysUntil(deck.targetDate, today) : null;
  const newPerDay = effectiveNewPerDay(deck, counts.fresh, today);
  if (daysLeft === null) return { status: 'none', daysLeft, newPerDay, learnedShare };
  if (daysLeft <= 0) {
    return { status: counts.fresh > 0 ? 'not-feasible' : 'none', daysLeft, newPerDay, learnedShare };
  }
  let status: ForecastStatus = 'on-track';
  if (newPerDay > REASONABLE_NEW_PER_DAY) status = 'not-feasible';
  else if (newPerDay > deck.newPerDay) status = 'tight';
  return { status, daysLeft, newPerDay, learnedShare };
}
