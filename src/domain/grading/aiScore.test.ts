import { describe, expect, it } from 'vitest';
import { vocabScoreFromAi } from './aiScore';

const ai = (correct: boolean | null, paraphraseScore: number | null) => ({
  translation: correct === null ? null : { correct, meaningCorrect: correct, correction: null },
  paraphraseScore,
  feedback: '',
});

describe('vocabScoreFromAi', () => {
  it('KI entscheidet die Übersetzung, wenn lokal offen', () => {
    expect(vocabScoreFromAi({ translationCorrect: null, hasParaphrase: false }, ai(true, null))).toEqual({ score: 9, translationCorrect: true });
    expect(vocabScoreFromAi({ translationCorrect: null, hasParaphrase: false }, ai(false, null)).score).toBe(2);
  });
  it('lokales Ergebnis hat Vorrang, Paraphrase fließt ein', () => {
    expect(vocabScoreFromAi({ translationCorrect: true, hasParaphrase: true }, ai(null, 8)).score).toBe(9);
    // Paraphrase hinterlegt, aber leer gelassen ⇒ 0 Punkte dafür
    expect(vocabScoreFromAi({ translationCorrect: true, hasParaphrase: true }, ai(null, null)).score).toBe(5);
  });
});
