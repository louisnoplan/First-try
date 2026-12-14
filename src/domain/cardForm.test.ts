import { describe, expect, it } from 'vitest';
import { validateTermForm, validateVocabForm } from './cardForm';

describe('Kartenformular', () => {
  it('bereinigt Vokabeln: trimmt, entfernt Leere und Doppelte, behält Groß/Klein', () => {
    const r = validateVocabForm({ en: [' contract ', '', 'contract'], de: ['Vertrag', ' Kontrakt', ''], enParaphrase: '  ', deParaphrase: 'x' }, 'd');
    expect(r).toEqual({
      ok: true,
      card: { kind: 'vocab', deckId: 'd', en: ['contract'], de: ['Vertrag', 'Kontrakt'], enParaphrase: undefined, deParaphrase: 'x' },
    });
  });

  it('meldet fehlende Pflichtfelder', () => {
    const r = validateVocabForm({ en: [' '], de: [''], enParaphrase: '', deParaphrase: '' }, 'd');
    expect(r.ok === false && Object.keys(r.errors)).toEqual(['en', 'de']);
    const t = validateTermForm({ term: 'NPV', explanation: ' ', aliases: [] }, 'd');
    expect(t.ok === false && t.errors.explanation).toBe('Bitte eine Erklärung eingeben.');
  });
});
