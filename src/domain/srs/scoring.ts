/**
 * Normalisierung aller Antworten auf einen Score 0–10 (Plan 5.3).
 */

export const MC_SCORE = { correct: 10, wrong: 0 } as const;

export interface VocabWriteResult {
  translationCorrect: boolean;
  /** KI-Score 0–10 für die Paraphrase; nur wenn die Karte eine Paraphrase hat */
  paraphraseScore?: number;
  /** Nutzer hat nach richtiger Antwort „War schwer“ angetippt */
  hard?: boolean;
}

const clamp = (n: number) => Math.min(10, Math.max(0, n));
const round1 = (n: number) => Math.round(n * 10) / 10;

export function scoreVocabWrite({ translationCorrect, paraphraseScore, hard }: VocabWriteResult): number {
  if (paraphraseScore === undefined) {
    if (!translationCorrect) return 2;
    return hard ? 6 : 9;
  }
  const p = clamp(paraphraseScore);
  if (!translationCorrect) return round1(Math.min(4, p / 2));
  const score = 5 + p / 2;
  return round1(hard ? Math.min(score, 6) : score);
}

/**
 * „Wort → Umschreibung“: nur die Umschreibung zählt (0–10 wie von KI oder Selbsteinschätzung).
 * „War schwer“ deckelt bei 7 (gerade noch richtig).
 */
export function scoreParaphraseOnly(paraphraseScore: number, hard = false): number {
  const p = round1(clamp(paraphraseScore));
  return hard ? Math.min(p, 7) : p;
}

/**
 * Selbsteinschätzung einer geschriebenen Begriffserklärung (Platzhalter, bis die
 * KI-Bewertung verfügbar ist). „Größtenteils“ liegt genau auf der Richtig-Schwelle (7).
 */
export const TERM_SELF_SCORES = [
  { label: 'Daneben', score: 1 },
  { label: 'Teilweise', score: 4 },
  { label: 'Größtenteils', score: 7 },
  { label: 'Vollständig', score: 10 },
] as const;
