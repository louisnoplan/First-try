import type { GrammarCard, GrammarFix, GrammarGap, GrammarOrder } from '../types';
import type { McQuestion, McVariant } from '../questions/mc';
import { buildGrammarMc } from '../questions/grammarMc';
import { checkFix, checkGap, checkOrder, orderTokens, strictSentence } from '../grammar/tasks';
import { shuffle, type Rng } from '@/lib/random';

/**
 * Abschlusstest eines Kapitels: etwa 15 gemischte Aufgaben aus allen Themen, ohne
 * Hinweis auf die Regel. Alles wird lokal geprüft (offline, keine KI-Aufgaben) und
 * ändert den Lernstand nicht.
 */
export const FINAL_TEST_SIZE = 15;

export type FinalItem =
  | { kind: 'mc'; cardId: string; mc: McQuestion }
  | { kind: 'gap'; cardId: string; item: GrammarGap; strict?: boolean }
  | { kind: 'fix'; cardId: string; item: GrammarFix; strict?: boolean }
  | { kind: 'order'; cardId: string; item: GrammarOrder; tokens: string[] };

export type FinalAnswer = { kind: 'mc'; picked: number; picked2?: number } | { kind: 'text'; value: string } | { kind: 'order'; tokens: string[] };

export interface FinalGrade {
  correct: boolean;
  /** Richtige Antwort zum Anzeigen */
  expected: string;
  /** Eigene Antwort zum Anzeigen */
  given: string;
  why?: string;
}

/** Art der Aufgabe (für die Mischung) */
type Slot = 'gap-mc' | 'gap' | 'fix' | 'transform' | 'fix-mc' | 'find-error' | 'choice' | 'order' | 'pair';

interface Candidate {
  slot: Slot;
  /** Satz, aus dem die Aufgabe stammt – derselbe Satz kommt nur einmal vor */
  source: string;
  make: (rng: Rng) => FinalItem;
}

function candidates(card: GrammarCard, pool: readonly GrammarCard[], de = false): Candidate[] {
  const out: Candidate[] = [];
  const mc = (variant: McVariant, topic: GrammarCard) => (rng: Rng): FinalItem => ({
    kind: 'mc',
    cardId: card.id,
    mc: buildGrammarMc({ card: topic, variant, primary: pool, rng, hideRule: true, de }),
  });
  for (const gap of card.gaps ?? []) {
    if (gap.options?.length) out.push({ slot: 'gap-mc', source: gap.sentence, make: mc('grammar-gap', { ...card, gaps: [gap] }) });
    out.push({ slot: 'gap', source: gap.sentence, make: () => ({ kind: 'gap', cardId: card.id, item: gap, strict: card.strict }) });
  }
  const plainFixes = (card.fixes ?? []).filter((f) => !f.task);
  const rightOnes = [...plainFixes.map((f) => f.correct[0]!), ...(card.examples ?? []).map((e) => e.sentence)];
  for (const fix of card.fixes ?? []) {
    out.push({ slot: fix.task ? 'transform' : 'fix', source: fix.wrong, make: () => ({ kind: 'fix', cardId: card.id, item: de && fix.whyDe ? { ...fix, why: fix.whyDe } : fix, strict: card.strict }) });
    if (fix.task) continue;
    out.push({ slot: 'fix-mc', source: fix.wrong, make: mc('grammar-fix', { ...card, fixes: [fix] }) });
    const others = rightOnes.filter((s) => s !== fix.correct[0]);
    if (others.length) {
      out.push({
        slot: 'find-error',
        source: fix.wrong,
        make: mc('grammar-find-error', { ...card, fixes: [fix], examples: others.map((sentence) => ({ sentence })) }),
      });
    }
  }
  for (const choice of card.choices ?? []) out.push({ slot: 'choice', source: choice.sentence, make: mc('grammar-choice', { ...card, choices: [choice, ...(card.choices ?? []).filter((c) => c !== choice)] }) });
  for (const item of card.order ?? []) {
    out.push({
      slot: 'order',
      source: item.sentence,
      make: (rng) => {
        let tokens = shuffle(orderTokens(item), rng);
        if (checkOrder(tokens, item)) tokens = [...tokens].reverse();
        return { kind: 'order', cardId: card.id, item, tokens };
      },
    });
  }
  if ((card.pairs?.length ?? 0) >= 2) for (const pair of card.pairs ?? []) out.push({ slot: 'pair', source: pair.front, make: mc('grammar-pair', { ...card, pairs: [pair, ...(card.pairs ?? []).filter((p) => p !== pair)] }) });
  return out;
}

/** Wählt die Aufgaben: reihum über die Themen, je Thema die bisher seltenste Aufgabenart. */
/** `de`: Begründungen auf Deutsch (Einstellung „Erklärungen auf Deutsch“) */
export function buildFinalTest(topics: readonly GrammarCard[], rng: Rng, size = FINAL_TEST_SIZE, de = false): FinalItem[] {
  const active = topics.filter((t) => !t.obsolete && !t.deletedAt);
  const perTopic = new Map(active.map((t) => [t.id, shuffle(candidates(t, active, de), rng)]));
  const used = new Set<string>();
  const slotCount = new Map<Slot, number>();
  const items: FinalItem[] = [];
  let progress = true;
  while (items.length < size && progress) {
    progress = false;
    for (const topic of shuffle(active, rng)) {
      if (items.length >= size) break;
      const list = (perTopic.get(topic.id) ?? []).filter((c) => !used.has(strictSentence(c.source)));
      if (!list.length) continue;
      const best = list.reduce((a, b) => ((slotCount.get(b.slot) ?? 0) < (slotCount.get(a.slot) ?? 0) ? b : a));
      used.add(strictSentence(best.source));
      slotCount.set(best.slot, (slotCount.get(best.slot) ?? 0) + 1);
      const item = best.make(rng);
      if (item.kind === 'mc' && item.mc.options.length < 2) continue;
      items.push(item);
      progress = true;
    }
  }
  return shuffle(items, rng);
}

/** Eine Antwort prüfen. */
export function gradeFinalItem(item: FinalItem, answer: FinalAnswer | undefined): FinalGrade {
  switch (item.kind) {
    case 'mc': {
      const { mc } = item;
      const a = answer?.kind === 'mc' ? answer : undefined;
      const correct = !!a && a.picked === mc.correctIndex && (!mc.second || a.picked2 === mc.second.correctIndex);
      const expected = [mc.options[mc.correctIndex]?.text, mc.second?.options[mc.second.correctIndex]?.text].filter(Boolean).join(' – ');
      const given = a ? [mc.options[a.picked]?.text, a.picked2 !== undefined ? mc.second?.options[a.picked2]?.text : undefined].filter(Boolean).join(' – ') : '';
      // „Welcher Satz ist falsch?“: die richtige Wahl ist der falsche Satz – so auch benennen
      if (mc.variant === 'grammar-find-error') return { correct, expected: `Falsch ist: ${expected}`, given: given && `Gewählt: ${given}`, why: mc.explain };
      return { correct, expected, given, why: mc.explain };
    }
    case 'gap': {
      const value = answer?.kind === 'text' ? answer.value : '';
      const r = checkGap(value, item.item, item.strict);
      return { correct: r.correct, expected: item.item.sentence.replace(/_{2,}/, item.item.answer[0]!), given: value.trim() };
    }
    case 'fix': {
      const value = answer?.kind === 'text' ? answer.value : '';
      const r = checkFix(value, item.item, item.strict);
      return { correct: r.correct, expected: item.item.correct[0]!, given: value.trim(), why: item.item.why };
    }
    case 'order': {
      const tokens = answer?.kind === 'order' ? answer.tokens : [];
      return { correct: tokens.length > 0 && checkOrder(tokens, item.item), expected: item.item.sentence, given: tokens.join(' ') };
    }
  }
}

export interface FinalResult {
  correct: number;
  total: number;
  errors: (FinalGrade & { index: number; cardId: string })[];
  /** Themen mit den meisten Fehlern (Anteil), höchstens drei */
  weakest: { cardId: string; wrong: number; total: number }[];
}

export function finalResult(items: readonly FinalItem[], answers: readonly (FinalAnswer | undefined)[]): FinalResult {
  const grades = items.map((item, i) => ({ ...gradeFinalItem(item, answers[i]), index: i, cardId: item.cardId }));
  const byTopic = new Map<string, { wrong: number; total: number }>();
  for (const g of grades) {
    const t = byTopic.get(g.cardId) ?? { wrong: 0, total: 0 };
    t.total += 1;
    if (!g.correct) t.wrong += 1;
    byTopic.set(g.cardId, t);
  }
  const weakest = [...byTopic.entries()]
    .filter(([, t]) => t.wrong > 0)
    .map(([cardId, t]) => ({ cardId, ...t }))
    .sort((a, b) => b.wrong / b.total - a.wrong / a.total || b.wrong - a.wrong)
    .slice(0, 3);
  return { correct: grades.filter((g) => g.correct).length, total: items.length, errors: grades.filter((g) => !g.correct), weakest };
}

/** Text der Aufgabe für die Fehlerliste */
export function finalPrompt(item: FinalItem): string {
  switch (item.kind) {
    case 'mc':
      return item.mc.prompt || (item.mc.variant === 'grammar-find-error' ? 'Welcher Satz ist falsch?' : 'Welcher Satz ist richtig?');
    case 'gap':
      return item.item.sentence;
    case 'fix':
      return item.item.task ? `${item.item.task}: ${item.item.wrong}` : item.item.wrong;
    case 'order':
      return item.item.de ?? item.tokens.join(' / ');
  }
}
