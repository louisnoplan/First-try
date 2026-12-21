import type { GrammarCard, LearnType } from '../types';

const NOW = new Date(2026, 11, 14, 18, 0);

/** Test-Thema mit Lücken, Fehlersätzen, Umform-Aufgabe, Übersetzung und Beispiel (nur für Tests) */
export function topic(id: string, learnType: LearnType | undefined, extra: Partial<GrammarCard> = {}): GrammarCard {
  return {
    id,
    kind: 'grammar',
    deckId: 'd',
    name: `Thema ${id}`,
    use: 'Wofür',
    form: 'Bildung',
    createdAt: NOW.toISOString(),
    updatedAt: NOW.toISOString(),
    ...(learnType && { learnType }),
    gaps: [
      { sentence: `She ___ (${id}) every day.`, answer: ['works'], options: ['is working', 'work'] },
      { sentence: `They ___ (${id}) now.`, answer: ['are working'], options: ['work', 'works'] },
    ],
    fixes: [
      { wrong: `He go to school ${id}.`, correct: [`He goes to school ${id}.`], why: 'he/she/it → -s' },
      { wrong: `I working ${id}.`, correct: [`I am working ${id}.`], why: 'be + -ing' },
      { wrong: `She plays ${id}.`, correct: [`Does she play ${id}?`], task: 'Make it a question' },
    ],
    translate: [{ de: 'Sie arbeitet.', answer: ['She works.'] }],
    examples: [{ sentence: `We live in Berlin ${id}.` }],
    ...extra,
  } as GrammarCard;
}
