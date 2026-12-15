import { SRS } from './config';
import type { Direction, VocabCard } from '../types';

/**
 * Abfragerichtung bei Vokabeln, pro Karte reihum nach `askCount` (Zahl bisheriger Abfragen):
 * - DE→Fremdsprache (×ratio), dann Fremdsprache→DE
 * - mit Umschreibung zusätzlich: Wort → Umschreibung
 * - ohne deutsche Übersetzung: immer Wort → Umschreibung
 */
export function vocabDirection(
  card: Pick<VocabCard, 'de' | 'enParaphrase'>,
  askCount: number,
  deToEnPerCycle: number = SRS.deToEnPerCycle,
): Direction {
  if (!card.de.length) return 'en→para';
  const ratio = Math.max(1, Math.round(deToEnPerCycle));
  const cycle: Direction[] = [...Array<Direction>(ratio).fill('de→en'), 'en→de', ...(card.enParaphrase ? (['en→para'] as const) : [])];
  return cycle[askCount % cycle.length]!;
}
