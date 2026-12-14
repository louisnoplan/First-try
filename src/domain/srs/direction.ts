import { SRS } from './config';
import type { Direction } from '../types';

/**
 * Abfragerichtung bei Vokabeln: pro Karte DE→EN (×ratio), dann EN→DE, dann von vorn.
 * `askCount` = Zahl bisheriger Abfragen dieser Karte.
 */
export function vocabDirection(askCount: number, deToEnPerCycle: number = SRS.deToEnPerCycle): Direction {
  const ratio = Math.max(1, Math.round(deToEnPerCycle));
  return askCount % (ratio + 1) < ratio ? 'de→en' : 'en→de';
}
