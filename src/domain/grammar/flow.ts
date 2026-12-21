import type { Card, GrammarCard, LearnType } from '../types';
import type { McQuestion, McVariant } from '../questions/mc';
import { buildGrammarMc, chooseGrammarVariant, grammarMcVariants } from '../questions/grammarMc';
import { chooseGrammarTask, taskKey, type GrammarTask } from './tasks';
import { pickOne, shuffle, type Rng } from '@/lib/random';

/**
 * Geführter Lernablauf je Thema (Bibliothek, Feld `learnType`):
 *
 *   Einstieg (2–3 Testfragen, nicht bewertet) → Verstehen → Üben (erkennen → schreiben) → Wiederholen
 *
 * Erkennen = Stufe „mc“, Schreiben = Stufe „write“ (Aufgabe je nach Zahl der richtigen
 * Schreib-Antworten), Wiederholen = Stufe „review“ (alles gemischt). Themen ohne
 * `learnType` (alte eigene Stapel) lernen wie bisher.
 */

/** Erkennen: bevorzugte MC-Varianten je Lerntyp (die erste verfügbare Gruppe gilt) */
const RECOGNIZE: Record<LearnType, McVariant[][]> = {
  form: [['grammar-gap', 'grammar-fix', 'grammar-example']],
  compare: [['grammar-choice'], ['grammar-gap', 'grammar-fix']],
  rule: [['grammar-find-error'], ['grammar-fix', 'grammar-gap']],
  memo: [['grammar-pair'], ['grammar-gap', 'grammar-fix']],
};

type WriteKind = 'gap' | 'transform' | 'fix' | 'order' | 'translate';

/** Schreiben: Aufgaben in fester Folge – Schritt 1, 2, 3 (danach Wiederholung) */
const WRITE_PLAN: Record<LearnType, WriteKind[][]> = {
  form: [['gap'], ['transform', 'gap'], ['translate']],
  compare: [['gap'], ['gap', 'fix'], ['translate']],
  rule: [['fix', 'order'], ['order', 'fix'], ['translate']],
  memo: [['gap'], ['gap'], ['translate']],
};

export const isGuided = (card: GrammarCard): card is GrammarCard & { learnType: LearnType } => !!card.learnType;

/** Erkennen: MC-Variante passend zum Lerntyp (sonst wie bisher gemischt). */
export function recognizeVariant(card: GrammarCard, available: McVariant[], rng: Rng): McVariant | undefined {
  if (isGuided(card)) {
    for (const group of RECOGNIZE[card.learnType]) {
      const v = pickOne(
        group.filter((x) => available.includes(x)),
        rng,
      );
      if (v) return v;
    }
  }
  return chooseGrammarVariant(available, rng);
}

function tasksOf(card: GrammarCard, kind: WriteKind): GrammarTask[] {
  switch (kind) {
    case 'gap':
      return (card.gaps ?? []).map((item) => ({ kind: 'gap', item }));
    case 'transform':
      return (card.fixes ?? []).filter((f) => f.task).map((item) => ({ kind: 'fix', item }));
    case 'fix':
      return (card.fixes ?? []).filter((f) => !f.task).map((item) => ({ kind: 'fix', item }));
    case 'order':
      return (card.order ?? []).map((item) => ({ kind: 'order', item }));
    case 'translate':
      return (card.translate ?? []).map((item) => ({ kind: 'translate', item }));
  }
}

/**
 * Schreiben: Aufgabe für Schritt `step` (0, 1, 2 = Zahl der bisher richtigen Schreib-Antworten).
 * Fehlt eine Aufgabenart, kommt die nächste im Plan; in der Wiederholung alles gemischt.
 */
export function writeTask(card: GrammarCard, step: number | 'review', rng: Rng, avoid?: string): GrammarTask {
  if (!isGuided(card) || step === 'review') return chooseGrammarTask(card, rng, avoid);
  const plan = WRITE_PLAN[card.learnType];
  const from = Math.min(Math.max(step, 0), plan.length - 1);
  for (const kinds of [...plan.slice(from), ...plan.slice(0, from).reverse()]) {
    const tasks = kinds.flatMap((k) => tasksOf(card, k));
    const fresh = tasks.filter((t) => taskKey(t) !== avoid);
    const t = pickOne(fresh.length ? fresh : tasks, rng);
    if (t) return t;
  }
  return chooseGrammarTask(card, rng, avoid);
}

/** Einstieg: Varianten, die ohne Vorwissen zur Regel funktionieren (keine Regel-Namen) */
const ENTRY_VARIANTS: McVariant[] = ['grammar-choice', 'grammar-gap', 'grammar-find-error', 'grammar-fix', 'grammar-pair'];

/** Einstieg: bis zu 3 kurze Testfragen vor der Erklärung – zählen nicht für den Lernstand. */
export function entryQuestions(card: GrammarCard, pool: readonly Card[], rng: Rng, max = 3): McQuestion[] {
  if (!isGuided(card)) return [];
  const available = grammarMcVariants(card, pool).filter((v) => ENTRY_VARIANTS.includes(v));
  const preferred = RECOGNIZE[card.learnType].flat().filter((v) => available.includes(v));
  const order = [...preferred, ...shuffle(available.filter((v) => !preferred.includes(v)), rng)];
  const out: McQuestion[] = [];
  const seen = new Set<string>();
  // Reihum durch die Varianten, bis genug verschiedene Fragen da sind
  for (let round = 0; round < 3 && out.length < max; round++) {
    for (const variant of order) {
      if (out.length >= max) break;
      const q = buildGrammarMc({ card, variant, primary: pool, rng, hideRule: true });
      const key = q.prompt + '|' + q.options.map((o) => o.text).join('|');
      if (seen.has(key) || q.options.length < 2) continue;
      seen.add(key);
      out.push(q);
    }
  }
  return out;
}

/** Lerntyp „memo“: kürzere Abstände in der Wiederholung */
export const shortIntervals = (card: Card): boolean => card.kind === 'grammar' && card.learnType === 'memo';
