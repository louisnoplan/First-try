import { describe, expect, it } from 'vitest';
import { checkVocabTranslation } from './vocabWrite';
import type { VocabCard } from '../types';

const card = { kind: 'vocab', en: ['revenue', 'turnover'], de: ['Umsatz'] } as unknown as VocabCard;

describe('checkVocabTranslation', () => {
  it('prüft je nach Richtung gegen die richtige Sprache', () => {
    expect(checkVocabTranslation(card, 'de→en', 'turnover')).toMatchObject({ lang: 'en', verdict: { result: 'correct', match: 'turnover' } });
    expect(checkVocabTranslation(card, 'en→de', 'Umsatz')).toMatchObject({ lang: 'de', expected: ['Umsatz'], verdict: { result: 'correct' } });
  });
  it('Groß-/Kleinschreibung zählt', () => {
    expect(checkVocabTranslation(card, 'en→de', 'umsatz').verdict.result).toBe('case');
  });
  it('leere Antwort und unbekannte Antwort', () => {
    expect(checkVocabTranslation(card, 'de→en', '  ').verdict.result).toBe('empty');
    expect(checkVocabTranslation(card, 'de→en', 'sales').verdict.result).toBe('no-match');
  });
});
