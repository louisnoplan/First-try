import { checkTranslation, type Lang, type LocalVerdict } from './local';
import type { Direction, VocabCard } from '../types';

export interface TranslationCheck {
  verdict: LocalVerdict;
  /** Alle akzeptierten Formen der gefragten Sprache */
  expected: string[];
  lang: Lang;
}

/** Prüft die getippte Übersetzung einer Vokabel lokal. */
export function checkVocabTranslation(card: VocabCard, direction: Direction, input: string): TranslationCheck {
  const toEnglish = direction === 'de→en';
  const expected = toEnglish ? card.en : card.de;
  const lang: Lang = toEnglish ? 'en' : 'de';
  return { verdict: checkTranslation(input, expected, lang), expected, lang };
}
