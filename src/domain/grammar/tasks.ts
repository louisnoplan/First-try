import { normalizeAnswer } from '../grading/local';
import type { GrammarCard, GrammarGap, GrammarTranslation } from '../types';
import { pickOne, type Rng } from '@/lib/random';

/**
 * Schreibaufgaben zu einem Grammatik-Thema (Stufen „Übersetzen“ und „Wiederholen“):
 * - translate: deutschen Satz übersetzen (KI bewertet, ob Regel und Satz stimmen)
 * - gap: Lücke selbst ausfüllen (lokal geprüft)
 * - explain: hat das Thema keine Sätze, wird die Regel selbst erklärt (KI wie bei Begriffen)
 */
export type GrammarTask =
  | { kind: 'translate'; item: GrammarTranslation }
  | { kind: 'gap'; item: GrammarGap }
  | { kind: 'explain' };

/** Übersetzungen kommen doppelt so oft wie Lückensätze. */
export function chooseGrammarTask(card: GrammarCard, rng: Rng, avoid?: string): GrammarTask {
  const tasks: GrammarTask[] = [
    ...(card.translate ?? []).flatMap((item) => [{ kind: 'translate', item } as const, { kind: 'translate', item } as const]),
    ...(card.gaps ?? []).map((item) => ({ kind: 'gap', item }) as const),
  ];
  if (!tasks.length) return { kind: 'explain' };
  // Nicht zweimal hintereinander denselben Satz
  const fresh = tasks.filter((t) => taskKey(t) !== avoid);
  return pickOne(fresh.length ? fresh : tasks, rng)!;
}

export const taskKey = (t: GrammarTask): string =>
  t.kind === 'translate' ? `t:${t.item.de}` : t.kind === 'gap' ? `g:${t.item.sentence}` : 'explain';

/** Für Vergleiche: ohne Groß/Klein, Satzzeichen und doppelte Leerzeichen */
export function looseSentence(s: string): string {
  return normalizeAnswer(s)
    .toLocaleLowerCase()
    .replace(/[.,!?;:"()¿¡]/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}

/** Stimmt die Antwort (fast wörtlich) mit einer hinterlegten Lösung überein? */
export const matchesReference = (answer: string, references: readonly string[]): boolean => {
  const a = looseSentence(answer);
  return !!a && references.some((r) => looseSentence(r) === a);
};

export type GapCheck = { correct: true; match: string } | { correct: false; expected: string };

/** Lücke prüfen: Groß/Klein und Satzzeichen am Ende sind egal, die Form muss stimmen. */
export function checkGap(input: string, gap: GrammarGap): GapCheck {
  const given = looseSentence(input);
  const match = gap.answer.find((a) => looseSentence(a) === given);
  return given && match ? { correct: true, match } : { correct: false, expected: gap.answer[0]! };
}

/** Referenztext für „explain“ (Bewertung wie eine Begriffserklärung) */
export const grammarReference = (card: GrammarCard): string =>
  [`Verwendung: ${card.use}`, `Bildung: ${card.form}`, card.signalWords?.length ? `Signalwörter: ${card.signalWords.join(', ')}` : '']
    .filter(Boolean)
    .join('\n');
