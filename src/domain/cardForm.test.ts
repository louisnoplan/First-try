import { describe, expect, it } from 'vitest';
import { applyTermSuggestion, applyVocabSuggestion, termFormFromCard, termSuggestable, validateTermForm, validateVocabForm, vocabSuggestable } from './cardForm';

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

  it('Begriff: Falschantworten zeilenweise, ohne Leerzeilen, Dubletten und die richtige Erklärung', () => {
    const r = validateTermForm({ term: 'NPV', explanation: 'abgezinst', aliases: [], distractors: ' nicht abgezinst \n\naufgezinst\nAbgezinst\naufgezinst' }, 'd');
    expect(r.ok && r.card.distractors).toEqual(['nicht abgezinst', 'aufgezinst']);
    const leer = validateTermForm({ term: 'NPV', explanation: 'abgezinst', aliases: [], distractors: '  ' }, 'd');
    expect(leer.ok && leer.card.distractors).toBeUndefined();
    expect(termFormFromCard({ ...(r.ok ? r.card : ({} as never)), id: 'x', createdAt: '', updatedAt: '' }).distractors).toBe('nicht abgezinst\naufgezinst');
  });
});

describe('KI-Vorschläge übernehmen', () => {
  const sug = { en: ['contract', 'agreement'], de: ['Vertrag'], enParaphrase: 'a legal agreement', deParaphrase: 'rechtliche Vereinbarung' };

  it('füllt nur leere Felder', () => {
    const { values, filled } = applyVocabSuggestion({ en: ['contract'], de: [''], enParaphrase: 'meine Paraphrase', deParaphrase: ' ' }, sug);
    expect(values).toEqual({ en: ['contract'], de: ['Vertrag'], enParaphrase: 'meine Paraphrase', deParaphrase: 'rechtliche Vereinbarung' });
    expect(filled).toEqual(['Deutsch', 'deutsche Paraphrase']);
  });

  it('Begriff: Erklärung und Synonyme nur wenn leer', () => {
    const r = applyTermSuggestion({ term: 'Kapitalwert', explanation: 'Eigene Erklärung', aliases: [] }, { explanation: 'KI', aliases: ['NPV'] });
    expect(r.values).toEqual({ term: 'Kapitalwert', explanation: 'Eigene Erklärung', aliases: ['NPV'] });
    expect(r.filled).toEqual(['Synonyme']);
  });

  it('Knopf nur, wenn es eine Quelle und eine Lücke gibt', () => {
    expect(vocabSuggestable({ en: [''], de: [''], enParaphrase: '', deParaphrase: '' })).toBe(false);
    expect(vocabSuggestable({ en: ['x'], de: [''], enParaphrase: '', deParaphrase: '' })).toBe(true);
    expect(vocabSuggestable({ en: ['x'], de: ['y'], enParaphrase: 'a', deParaphrase: 'b' })).toBe(false);
    expect(termSuggestable({ term: 'NPV', explanation: '', aliases: [] })).toBe(true);
    expect(termSuggestable({ term: '', explanation: '', aliases: [] })).toBe(false);
  });
});
