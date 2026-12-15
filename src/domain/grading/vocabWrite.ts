import { checkTranslation, type Lang, type LocalVerdict } from './local';
import type { Direction, VocabCard } from '../types';

export interface TranslationCheck {
  verdict: LocalVerdict;
  /** Alle akzeptierten Formen der gefragten Sprache */
  expected: string[];
  lang: Lang;
}

/** Prüft die getippte Übersetzung einer Vokabel lokal. */
/** `foreign` = Sprachcode der Fremdsprache des Stapels (Standard Englisch) */
export function checkVocabTranslation(card: VocabCard, direction: Direction, input: string, foreign: Lang = 'en'): TranslationCheck {
  const toForeign = direction === 'de→en';
  const expected = toForeign ? card.en : card.de;
  const lang: Lang = toForeign ? foreign : 'de';
  return { verdict: checkTranslation(input, expected, lang), expected, lang };
}
