import type { VocabGradeResponse } from '../../../api/_lib/schemas';
import { scoreParaphraseOnly, scoreVocabWrite } from '../srs/scoring';

/**
 * Score 0–10 einer geschriebenen Vokabel aus lokalem Ergebnis + KI-Bewertung.
 * `translationCorrect` = lokal entschieden (true/false) oder null ⇒ KI entscheidet.
 */
export function vocabScoreFromAi(
  local: { translationCorrect: boolean | null; hasParaphrase: boolean; hard?: boolean; paraphraseOnly?: boolean },
  ai: VocabGradeResponse,
): { score: number; translationCorrect: boolean } {
  if (local.paraphraseOnly) return { score: scoreParaphraseOnly(ai.paraphraseScore ?? 0, local.hard), translationCorrect: true };
  const translationCorrect = local.translationCorrect ?? ai.translation?.correct ?? false;
  const paraphraseScore = local.hasParaphrase ? (ai.paraphraseScore ?? 0) : undefined;
  return { score: scoreVocabWrite({ translationCorrect, paraphraseScore, hard: local.hard }), translationCorrect };
}
