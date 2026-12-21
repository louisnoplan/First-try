import { normalizeAnswer } from '../grading/local';
import type { GrammarCard, GrammarFix, GrammarGap, GrammarOrder, GrammarTranslation } from '../types';
import { pickOne, type Rng } from '@/lib/random';

/**
 * Schreibaufgaben zu einem Grammatik-Thema (Stufen „Übersetzen“ und „Wiederholen“):
 * - translate: deutschen Satz übersetzen (KI bewertet, ob Regel und Satz stimmen)
 * - gap: Lücke selbst ausfüllen (lokal geprüft)
 * - fix: falschen Satz korrigieren bzw. Satz umformen (lokal geprüft)
 * - order: Satz aus gemischten Wörtern ordnen (lokal geprüft)
 * - explain: hat das Thema keine Sätze, wird die Regel selbst erklärt (KI wie bei Begriffen)
 */
export type GrammarTask =
  | { kind: 'translate'; item: GrammarTranslation }
  | { kind: 'gap'; item: GrammarGap }
  | { kind: 'fix'; item: GrammarFix }
  | { kind: 'order'; item: GrammarOrder }
  | { kind: 'explain' };

/** Übersetzungen kommen doppelt so oft wie Lückensätze. */
export function chooseGrammarTask(card: GrammarCard, rng: Rng, avoid?: string): GrammarTask {
  const tasks: GrammarTask[] = [
    ...(card.translate ?? []).flatMap((item) => [{ kind: 'translate', item } as const, { kind: 'translate', item } as const]),
    ...(card.gaps ?? []).map((item) => ({ kind: 'gap', item }) as const),
    ...(card.fixes ?? []).map((item) => ({ kind: 'fix', item }) as const),
    ...(card.order ?? []).map((item) => ({ kind: 'order', item }) as const),
  ];
  if (!tasks.length) return { kind: 'explain' };
  // Nicht zweimal hintereinander denselben Satz
  const fresh = tasks.filter((t) => taskKey(t) !== avoid);
  return pickOne(fresh.length ? fresh : tasks, rng)!;
}

export const taskKey = (t: GrammarTask): string =>
  t.kind === 'translate' ? `t:${t.item.de}` : t.kind === 'gap' ? `g:${t.item.sentence}` : t.kind === 'fix' ? `f:${t.item.wrong}` : t.kind === 'order' ? `o:${t.item.sentence}` : 'explain';

/** Für Vergleiche: ohne Groß/Klein, Satzzeichen und doppelte Leerzeichen */
export function looseSentence(s: string): string {
  return normalizeAnswer(s)
    .toLocaleLowerCase()
    .replace(/[.,!?;:"()¿¡]/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}

/**
 * Strenger Vergleich (Kommas, Großschreibung, Zahlen): Groß/Klein und Satzzeichen zählen.
 * Gleich behandelt werden nur: typografische und gerade Apostrophe/Anführungszeichen,
 * Leerraum und ein fehlender Punkt am Satzende.
 */
export function strictSentence(s: string): string {
  return s
    .normalize('NFC')
    .replace(/[‘’‚′`´]/g, "'")
    .replace(/[“”„«»]/g, '"')
    .replace(/\s+/g, ' ')
    .trim()
    .replace(/\.$/, '')
    .trim();
}

/** Antworten für „kein Artikel“ (Nullartikel) */
const NO_ARTICLE = new Set(['ø', '∅', '0', '-', '–', '—', 'no article', 'kein artikel', 'none', '(none)']);
export const isNoArticle = (s: string): boolean => NO_ARTICLE.has(normalizeAnswer(s).toLocaleLowerCase());

/** Vergleich je nach Modus; „kein Artikel“ wird in allen Schreibweisen gleich behandelt. */
export function sameAnswer(a: string, b: string, strict = false): boolean {
  if (isNoArticle(a) || isNoArticle(b)) return isNoArticle(a) && isNoArticle(b);
  const norm = strict ? strictSentence : looseSentence;
  const x = norm(a);
  return !!x && x === norm(b);
}

/**
 * Muss streng verglichen werden? Ja, wenn das Thema es verlangt – oder wenn sich
 * Lösung und Fehler nur in Groß/Klein oder Satzzeichen unterscheiden (sonst wäre
 * der falsche Satz als Antwort „richtig“).
 */
export function needsStrict(strictTopic: boolean | undefined, solutions: readonly string[], wrongs: readonly string[]): boolean {
  if (strictTopic) return true;
  return wrongs.some((w) => solutions.some((s) => looseSentence(s) === looseSentence(w)));
}

/** Stimmt die Antwort (fast wörtlich) mit einer hinterlegten Lösung überein? */
export const matchesReference = (answer: string, references: readonly string[], strict = false): boolean =>
  references.some((r) => sameAnswer(answer, r, strict));

export type GapCheck = { correct: true; match: string } | { correct: false; expected: string };

/** Lücke prüfen: normal sind Groß/Klein und Satzzeichen egal, im strengen Modus nicht. */
export function checkGap(input: string, gap: GrammarGap, strictTopic?: boolean): GapCheck {
  const strict = needsStrict(strictTopic, gap.answer, gap.options ?? []);
  const match = input.trim() ? gap.answer.find((a) => sameAnswer(input, a, strict)) : undefined;
  return match ? { correct: true, match } : { correct: false, expected: gap.answer[0]! };
}

export type FixCheck = { correct: true; match: string } | { correct: false; expected: string; unchanged: boolean };

/** Korrigierten bzw. umgeformten Satz prüfen (mehrere richtige Fassungen möglich). */
export function checkFix(input: string, fix: GrammarFix, strictTopic?: boolean): FixCheck {
  const strict = needsStrict(strictTopic, fix.correct, [fix.wrong]);
  const match = input.trim() ? fix.correct.find((c) => sameAnswer(input, c, strict)) : undefined;
  if (match) return { correct: true, match };
  return { correct: false, expected: fix.correct[0]!, unchanged: strictSentence(input) === strictSentence(fix.wrong) };
}

/** Referenztext für „explain“ (Bewertung wie eine Begriffserklärung) */
export const grammarReference = (card: GrammarCard): string =>
  [`Verwendung: ${card.use}`, `Bildung: ${card.form}`, card.signalWords?.length ? `Signalwörter: ${card.signalWords.join(', ')}` : '']
    .filter(Boolean)
    .join('\n');

/** Wörter eines Satzes zum Ordnen (an Leerzeichen getrennt, Satzzeichen bleiben am Wort) */
export const orderTokens = (item: GrammarOrder): string[] => item.sentence.trim().split(/\s+/);

/** Geordneten Satz prüfen: Reihenfolge muss genau stimmen (Wörter sind vorgegeben). */
export function checkOrder(tokens: readonly string[], item: GrammarOrder): boolean {
  const given = tokens.join(' ');
  return [item.sentence, ...(item.alternatives ?? [])].some((s) => strictSentence(s) === strictSentence(given));
}
