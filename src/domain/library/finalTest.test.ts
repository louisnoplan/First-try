import { describe, expect, it } from 'vitest';
import { buildFinalTest, finalResult, gradeFinalItem, type FinalAnswer, type FinalItem } from './finalTest';
import { topic } from '../grammar/testTopics';
import { strictSentence } from '../grammar/tasks';
import { seededRng } from '@/lib/random';

const choices = [{ sentence: 'Look! It ___.', options: ['rains', 'is raining'] as [string, string], answer: 'is raining', why: 'now', reasons: ['habit'] }];
const topics = [
  topic('a', 'form'),
  topic('b', 'compare', { choices }),
  topic('c', 'rule', { order: [{ sentence: 'She has never been to London.' }], strict: true }),
  topic('old', 'form', { obsolete: true }),
];

/** Richtige Antwort auf eine Aufgabe */
function rightAnswer(item: FinalItem): FinalAnswer {
  switch (item.kind) {
    case 'mc':
      return { kind: 'mc', picked: item.mc.correctIndex, picked2: item.mc.second?.correctIndex };
    case 'gap':
      return { kind: 'text', value: item.item.answer[0]! };
    case 'fix':
      return { kind: 'text', value: item.item.correct[0]! };
    case 'order':
      return { kind: 'order', tokens: item.item.sentence.split(' ') };
  }
}

describe('Abschlusstest', () => {
  it('stellt bis zu 15 gemischte Aufgaben ohne Übersetzung und ohne veraltete Themen zusammen', () => {
    const items = buildFinalTest(topics, seededRng(7));
    expect(items.length).toBe(15);
    expect(new Set(items.map((i) => i.kind)).size).toBeGreaterThanOrEqual(3);
    expect(items.some((i) => i.cardId === 'old')).toBe(false);
    // jedes Thema kommt vor
    for (const id of ['a', 'b', 'c']) expect(items.some((i) => i.cardId === id)).toBe(true);
    // kein Regelname als Hinweis
    for (const i of items) if (i.kind === 'mc') expect(i.mc.promptHint ?? '').not.toMatch(/^Thema /);
  });

  it('nimmt jeden Satz höchstens einmal', () => {
    const items = buildFinalTest(topics, seededRng(3));
    const sources = items.map((i) =>
      i.kind === 'gap' ? i.item.sentence : i.kind === 'fix' ? i.item.wrong : i.kind === 'order' ? i.item.sentence : i.mc.prompt || i.mc.options.map((o) => o.text).sort().join('|'),
    );
    expect(new Set(sources.map(strictSentence)).size).toBe(sources.length);
  });

  it('wenig Material ⇒ weniger Aufgaben', () => {
    const items = buildFinalTest([topic('x', 'form', { fixes: undefined, examples: undefined })], seededRng(1));
    expect(items.length).toBeGreaterThan(0);
    expect(items.length).toBeLessThan(15);
  });

  it('alles richtig ⇒ volle Punktzahl, keine schwachen Themen', () => {
    const items = buildFinalTest(topics, seededRng(11));
    const r = finalResult(items, items.map(rightAnswer));
    expect(r.correct).toBe(items.length);
    expect(r.errors).toEqual([]);
    expect(r.weakest).toEqual([]);
  });

  it('Fehler mit richtiger Lösung und Begründung, schwächstes Thema zuerst', () => {
    const items = buildFinalTest(topics, seededRng(11));
    // alle Aufgaben zu Thema „c“ falsch, Rest richtig
    const answers = items.map((i) => (i.cardId === 'c' ? ({ kind: 'text', value: 'nonsense' } as FinalAnswer) : rightAnswer(i)));
    const r = finalResult(items, answers);
    expect(r.errors.length).toBe(items.filter((i) => i.cardId === 'c').length);
    expect(r.weakest[0]).toMatchObject({ cardId: 'c' });
    expect(r.errors.every((e) => e.expected.length > 0)).toBe(true);
  });

  it('strenge Themen: Komma zählt beim Korrigieren', () => {
    const item: FinalItem = { kind: 'fix', cardId: 'c', item: { wrong: 'However I agree.', correct: ['However, I agree.'] }, strict: true };
    expect(gradeFinalItem(item, { kind: 'text', value: 'However I agree.' }).correct).toBe(false);
    expect(gradeFinalItem(item, { kind: 'text', value: 'However, I agree' }).correct).toBe(true);
  });
});

describe('Abschlusstest: Fehler finden in der Auswertung', () => {
  it('benennt den falschen Satz als falsch', () => {
    const items = Array.from({ length: 30 }, (_, seed) => buildFinalTest([topic('r', 'rule')], seededRng(seed))).flat().filter((i) => i.kind === 'mc' && i.mc.variant === 'grammar-find-error');
    expect(items.length).toBeGreaterThan(0);
    const g = gradeFinalItem(items[0]!, { kind: 'mc', picked: (items[0] as Extract<FinalItem, { kind: 'mc' }>).mc.correctIndex === 0 ? 1 : 0 });
    expect(g.correct).toBe(false);
    expect(g.expected).toMatch(/^Falsch ist: /);
  });
});
