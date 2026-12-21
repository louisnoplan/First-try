import { describe, expect, it } from 'vitest';
import { entryQuestions, recognizeVariant, shortIntervals, writeTask } from './flow';
import { checkOrder, orderTokens } from './tasks';
import { buildGrammarMc, grammarMcVariants } from '../questions/grammarMc';
import { libraryTopicSchema } from '../library/chapter';
import { applyAnswer } from '../srs/answer';
import { initialProgress } from '../progress';
import type { CardProgress, GrammarCard } from '../types';
import { topic } from './testTopics';
import { seededRng } from '@/lib/random';

const NOW = new Date(2026, 11, 14, 18, 0);

const choices = [
  { sentence: 'Look! It ___.', options: ['rains', 'is raining'] as [string, string], answer: 'is raining', why: 'happening now', reasons: ['habit', 'fixed timetable'] },
  { sentence: 'It ___ a lot in April.', options: ['rains', 'is raining'] as [string, string], answer: 'rains', why: 'general fact' },
];
const order = [{ sentence: 'She has never been to London.', de: 'Sie war noch nie in London.' }];
const pairs = [
  { front: 'depend', back: 'on' },
  { front: 'interested', back: 'in' },
  { front: 'afraid', back: 'of' },
];

describe('Neue Felder im Bibliotheks-Thema', () => {
  const base = { id: 'x', learnType: 'compare', name: 'X', use: 'u', form: 'f' };
  it('liest choices, order, pairs, compare, exceptions, groups', () => {
    const r = libraryTopicSchema.safeParse({
      ...base,
      choices,
      order,
      pairs,
      compare: { a: { label: 'Simple', sentence: 'I work.' }, b: { label: 'Progressive', sentence: 'I am working.' }, difference: 'habit vs now' },
      exceptions: ['state verbs'],
      groups: [{ title: 'Verben', items: ['like', 'love'] }],
    });
    expect(r.success).toBe(true);
    expect(r.data!.choices).toHaveLength(2);
    expect(r.data!.compare?.a.label).toBe('Simple');
  });
  it('verwirft A-oder-B ohne passende Lösung und Satz-ordnen mit zu wenigen Wörtern', () => {
    const r = libraryTopicSchema.parse({
      ...base,
      choices: [{ sentence: 's ___', options: ['a', 'b'], answer: 'c', why: 'w' }, choices[0]],
      order: [{ sentence: 'Hi there' }, ...order],
    });
    expect(r.choices).toHaveLength(1);
    expect(r.order).toHaveLength(1);
  });
  it('alte Themen ohne neue Felder bleiben gültig', () => {
    expect(libraryTopicSchema.safeParse({ ...base, learnType: 'form' }).success).toBe(true);
  });
});

describe('Satz ordnen', () => {
  it('prüft die Reihenfolge genau, Alternativen gelten auch', () => {
    const item = { sentence: 'Yesterday I saw him.', alternatives: ['I saw him yesterday.'] };
    expect(orderTokens(item)).toEqual(['Yesterday', 'I', 'saw', 'him.']);
    expect(checkOrder(['Yesterday', 'I', 'saw', 'him.'], item)).toBe(true);
    expect(checkOrder(['I', 'saw', 'Yesterday', 'him.'], item)).toBe(false);
  });
});

describe('Neue MC-Varianten', () => {
  const rng = seededRng(3);
  it('A oder B mit Begründung: zwei Möglichkeiten, „Warum?“ als zweite Liste', () => {
    const card = topic('c', 'compare', { choices });
    const q = buildGrammarMc({ card, variant: 'grammar-choice', primary: [card], rng: seededRng(1) });
    expect(q.options).toHaveLength(2);
    expect(q.second?.options.length).toBeGreaterThanOrEqual(2);
    expect(q.second!.options[q.second!.correctIndex]!.text).toBe(q.explain);
    expect(q.options[q.correctIndex]!.text).toBe(choices.find((c) => c.sentence === q.prompt)!.answer);
  });
  it('Fehler finden: genau ein falscher Satz unter richtigen', () => {
    const card = topic('r', 'rule');
    const q = buildGrammarMc({ card, variant: 'grammar-find-error', primary: [card], rng });
    const wrongs = (card.fixes ?? []).map((f) => f.wrong);
    expect(q.options.filter((o) => wrongs.includes(o.text))).toHaveLength(1);
    expect(wrongs).toContain(q.options[q.correctIndex]!.text);
  });
  it('Karteikarte: Rückseite aus anderen Karten', () => {
    const card = topic('m', 'memo', { pairs });
    const q = buildGrammarMc({ card, variant: 'grammar-pair', primary: [card], rng });
    expect(q.options).toHaveLength(3);
    expect(q.options[q.correctIndex]!.text).toBe(pairs.find((p) => p.front === q.prompt)!.back);
  });
  it('Abschlusstest-Modus zeigt keinen Regelnamen', () => {
    const card = topic('r', 'rule');
    expect(buildGrammarMc({ card, variant: 'grammar-fix', primary: [card], rng }).promptHint).toBe(card.name);
    expect(buildGrammarMc({ card, variant: 'grammar-fix', primary: [card], rng, hideRule: true }).promptHint).toBeUndefined();
  });
});

describe('Geführter Ablauf je learnType', () => {
  const variantsOf = (card: GrammarCard) => grammarMcVariants(card, [card, topic('other', 'form')]);
  it('Erkennen: compare → A oder B, rule → Fehler finden, memo → Karteikarten', () => {
    for (let i = 0; i < 10; i++) {
      const rng = seededRng(i);
      const c = topic('c', 'compare', { choices });
      expect(recognizeVariant(c, variantsOf(c), rng)).toBe('grammar-choice');
      const r = topic('r', 'rule');
      expect(recognizeVariant(r, variantsOf(r), rng)).toBe('grammar-find-error');
      const m = topic('m', 'memo', { pairs });
      expect(recognizeVariant(m, variantsOf(m), rng)).toBe('grammar-pair');
      const f = topic('f', 'form');
      expect(['grammar-gap', 'grammar-fix', 'grammar-example']).toContain(recognizeVariant(f, variantsOf(f), rng));
    }
  });
  it('Schreiben form: Lücke → Umformen → Übersetzen', () => {
    const card = topic('f', 'form');
    const rng = seededRng(2);
    expect(writeTask(card, 0, rng).kind).toBe('gap');
    const t1 = writeTask(card, 1, rng);
    expect(t1.kind === 'fix' && t1.item.task).toBeTruthy();
    expect(writeTask(card, 2, rng).kind).toBe('translate');
  });
  it('Schreiben rule: Korrigieren oder Satz ordnen → Übersetzen', () => {
    const card = topic('r', 'rule', { order });
    const rng = seededRng(5);
    for (let i = 0; i < 10; i++) expect(['fix', 'order']).toContain(writeTask(card, 0, rng).kind);
    expect(writeTask(card, 2, rng).kind).toBe('translate');
  });
  it('fehlt eine Aufgabenart, kommt die nächste aus dem Plan', () => {
    const card = topic('f', 'form', { translate: undefined });
    expect(writeTask(card, 2, seededRng(1)).kind).not.toBe('explain');
  });
  it('Themen ohne learnType lernen wie bisher (gemischt)', () => {
    const card = topic('old', undefined);
    const kinds = new Set(Array.from({ length: 30 }, (_, i) => writeTask(card, 0, seededRng(i)).kind));
    expect(kinds.size).toBeGreaterThan(1);
    expect(entryQuestions(card, [card], seededRng(1))).toEqual([]);
  });
  it('Einstieg: 2–3 Fragen ohne Regelnamen', () => {
    const card = topic('c', 'compare', { choices });
    const qs = entryQuestions(card, [card], seededRng(4));
    expect(qs.length).toBeGreaterThanOrEqual(2);
    expect(qs.length).toBeLessThanOrEqual(3);
    expect(qs[0]!.variant).toBe('grammar-choice');
    for (const q of qs) expect(q.promptHint ?? '').not.toContain(card.name);
  });
});

describe('memo: kürzere Abstände', () => {
  const toReview = (short: boolean): CardProgress => {
    const ctx = { now: NOW, rng: () => 0.5, shortIntervals: short };
    let p = initialProgress('c', 'd', NOW.toISOString());
    p = applyAnswer(p, { questionType: 'mc', score: 10 }, ctx).progress;
    p = applyAnswer(p, { questionType: 'mc', score: 10 }, ctx).progress;
    for (let i = 0; i < 3; i++) p = applyAnswer(p, { questionType: 'write', score: 9 }, ctx).progress;
    return p;
  };
  it('erste Wiederholung nach 2 statt 3 Tagen', () => {
    expect(toReview(false).intervalDays).toBe(3);
    expect(toReview(true).intervalDays).toBe(2);
  });
  it('nur für Grammatik-Themen mit learnType memo', () => {
    expect(shortIntervals(topic('m', 'memo'))).toBe(true);
    expect(shortIntervals(topic('f', 'form'))).toBe(false);
  });
});
