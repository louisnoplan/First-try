import { describe, expect, it } from 'vitest';
import { checkTranslation, levenshtein, normalizeAnswer } from './local';

describe('lokale Antwortprüfung', () => {
  it('akzeptiert alle hinterlegten Alternativen', () => {
    expect(checkTranslation('Kontrakt', ['Vertrag', 'Kontrakt'], 'de')).toEqual({ result: 'correct', match: 'Kontrakt' });
  });

  it('Groß-/Kleinschreibung zählt (eigenes Ergebnis für den Hinweis)', () => {
    expect(checkTranslation('vertrag', ['Vertrag'], 'de')).toEqual({ result: 'case', match: 'Vertrag' });
    expect(checkTranslation('Contract', ['contract'], 'en')).toEqual({ result: 'case', match: 'contract' });
  });

  it('„to“ und Artikel sind optional – in beide Richtungen', () => {
    expect(checkTranslation('negotiate', ['to negotiate'], 'en').result).toBe('correct');
    expect(checkTranslation('to negotiate', ['negotiate'], 'en').result).toBe('correct');
    expect(checkTranslation('der Vertrag', ['Vertrag'], 'de').result).toBe('correct');
    expect(checkTranslation('the invoice', ['invoice'], 'en').result).toBe('correct');
    // Artikel ersetzt nicht die Großschreibung des Substantivs
    expect(checkTranslation('der vertrag', ['Vertrag'], 'de').result).toBe('case');
  });

  it('toleriert Leerraum, Satzzeichen am Ende und typografische Apostrophe', () => {
    expect(checkTranslation('  Vertrag. ', ['Vertrag'], 'de').result).toBe('correct');
    expect(checkTranslation('don’t', ["don't"], 'en').result).toBe('correct');
    expect(normalizeAnswer('„Vertrag“')).toBe('Vertrag');
  });

  it('ohne Treffer: ähnlichste Form + Abstand (für Hinweis/KI)', () => {
    expect(checkTranslation('recieve', ['receive', 'get'], 'en')).toEqual({ result: 'no-match', closest: 'receive', distance: 2 });
    expect(checkTranslation('Abkommen', ['Vertrag'], 'de')).toMatchObject({ result: 'no-match', closest: 'Vertrag' });
    expect(checkTranslation('   ', ['Vertrag'], 'de')).toEqual({ result: 'empty' });
  });

  it('Levenshtein', () => {
    expect(levenshtein('kitten', 'sitting')).toBe(3);
    expect(levenshtein('', 'abc')).toBe(3);
  });
});
