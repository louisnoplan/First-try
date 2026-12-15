import { describe, expect, it } from 'vitest';
import { buildDeckFile, parseDeckFile } from '../io/deckFile';
import { buildGrammarMc, grammarMcVariants } from '../questions/grammarMc';
import { checkFix, checkGap, chooseGrammarTask, isNoArticle, matchesReference, sameAnswer, strictSentence, taskKey } from './tasks';
import { grammarFormFromCard, validateGrammarForm } from './form';
import { seededRng } from '@/lib/random';
import type { Deck, GrammarCard } from '../types';

const now = '2026-12-15T10:00:00.000Z';
const topic = (id: string, name: string, extra: Partial<GrammarCard> = {}): GrammarCard => ({
  id,
  kind: 'grammar',
  deckId: 'd1',
  name,
  use: `Use of ${name}`,
  form: `Form of ${name}`,
  createdAt: now,
  updatedAt: now,
  ...extra,
});

describe('Strenge Prüfung', () => {
  it('zählt Groß/Klein und Satzzeichen, nicht aber Apostroph-Varianten, Leerraum und den Schlusspunkt', () => {
    expect(strictSentence('  It’s   late, isn’t it? ')).toBe("It's late, isn't it?");
    expect(sameAnswer('We met on Monday.', 'We met on Monday', true)).toBe(true);
    expect(sameAnswer('We met on monday.', 'We met on Monday.', true)).toBe(false);
    expect(sameAnswer('We cut costs and sales rose.', 'We cut costs, and sales rose.', true)).toBe(false);
    expect(sameAnswer('Its late', "It's late", true)).toBe(false);
    expect(sameAnswer('She said, „I’ll call you.“', 'She said, "I\'ll call you."', true)).toBe(true);
    // normal bleibt tolerant
    expect(sameAnswer('we met on monday', 'We met on Monday.')).toBe(true);
    expect(matchesReference('€1,000,000', ['€1,000,000'], true)).toBe(true);
    expect(matchesReference('€1.000.000', ['€1,000,000'], true)).toBe(false);
  });

  it('Lücken im strengen Thema', () => {
    const gap = { sentence: 'We met on ___.', answer: ['Monday'], options: ['monday'] };
    expect(checkGap('monday', gap).correct).toBe(false); // Option unterscheidet sich nur in Groß/Klein ⇒ automatisch streng
    expect(checkGap('Monday', gap).correct).toBe(true);
    expect(checkGap('english', { sentence: 'I speak ___.', answer: ['English'] }, true).correct).toBe(false);
    expect(checkGap('english', { sentence: 'I speak ___.', answer: ['English'] }).correct).toBe(true);
  });
});

describe('Kein Artikel', () => {
  const gap = { sentence: '___ inflation is a problem.', answer: ['Ø'], options: ['The', 'An'] };
  it('akzeptiert Ø, 0, - und Text', () => {
    for (const s of ['Ø', 'ø', '0', '-', '–', 'no article', 'kein Artikel', '∅']) expect(checkGap(s, gap).correct, s).toBe(true);
    expect(checkGap('the', gap).correct).toBe(false);
    expect(checkGap('Ø', { sentence: 'She is ___ accountant.', answer: ['an'] }).correct).toBe(false);
    expect(isNoArticle('a')).toBe(false);
  });
});

describe('Fehler korrigieren', () => {
  const card = topic('g1', 'Present Simple', {
    fixes: [
      { wrong: 'She work here.', correct: ['She works here.'], why: 'he / she / it + -s' },
      { wrong: 'We are owning 40%.', correct: ['We own 40%.'], why: 'state verb' },
      { wrong: 'Usually these disputes are taking a few days.', correct: ['Usually these disputes take a few days.', 'These disputes usually take a few days.'] },
      { wrong: 'the policy of the company', correct: ["the company's policy"], task: 'Rewrite with a possessive' },
    ],
  });

  it('prüft mehrere richtige Fassungen und erkennt den unveränderten Satz', () => {
    const f = card.fixes![2]!;
    expect(checkFix('these disputes usually take a few days', f)).toEqual({ correct: true, match: f.correct[1] });
    expect(checkFix(f.wrong, f)).toMatchObject({ correct: false, unchanged: true });
    expect(checkFix('Usually disputes take days.', f)).toMatchObject({ correct: false, unchanged: false, expected: f.correct[0] });
    expect(checkFix('the company’s policy', card.fixes![3]!).correct).toBe(true);
  });

  it('wird automatisch streng, wenn sich Fehler und Lösung nur in Zeichen unterscheiden', () => {
    const comma = { wrong: "We'll close the deal, if they agree.", correct: ["We'll close the deal if they agree."], why: 'no comma' };
    expect(checkFix(comma.wrong, comma).correct).toBe(false);
    expect(checkFix("We'll close the deal if they agree", comma).correct).toBe(true);
    const caps = { wrong: 'I speak english.', correct: ['I speak English.'] };
    expect(checkFix('i speak english', caps).correct).toBe(false);
  });

  it('kommt als Schreibaufgabe vor', () => {
    const rng = seededRng(5);
    const kinds = new Set(Array.from({ length: 50 }, () => chooseGrammarTask(card, rng).kind));
    expect(kinds).toEqual(new Set(['fix']));
    expect(taskKey({ kind: 'fix', item: card.fixes![0]! })).toBe('f:She work here.');
  });

  it('Zuordnen: „Welcher Satz ist richtig?“ mit genau einer richtigen Antwort', () => {
    expect(grammarMcVariants(card, [card])).toEqual(['grammar-fix']);
    const rng = seededRng(9);
    for (let i = 0; i < 30; i++) {
      const q = buildGrammarMc({ card, variant: 'grammar-fix', primary: [card], rng });
      expect(q.options.filter((o) => o.correct)).toHaveLength(1);
      expect(q.options).toHaveLength(4);
      // Umform-Aufgaben kommen hier nicht vor
      expect(q.options.map((o) => o.text)).not.toContain('the policy of the company');
      const fix = card.fixes!.find((f) => f.correct.includes(q.options[q.correctIndex]!.text))!;
      expect(q.options.map((o) => o.text)).toContain(fix.wrong);
      expect(q.explain).toBe(fix.why);
    }
    const onlyTask = topic('t', 'T', { fixes: [card.fixes![3]!] });
    expect(grammarMcVariants(onlyTask, [])).toEqual([]);
  });

  it('nur ein Fehler ⇒ zwei Optionen', () => {
    const one = topic('o', 'O', { fixes: [card.fixes![0]!] });
    const q = buildGrammarMc({ card: one, variant: 'grammar-fix', primary: [one], rng: seededRng(1) });
    expect(q.options.map((o) => o.text).sort()).toEqual(['She work here.', 'She works here.']);
  });
});

describe('Datei: fixes und strict', () => {
  it('liest, prüft und schreibt sie wieder', () => {
    const r = parseDeckFile(
      JSON.stringify({
        format: 'explain-it-grammar',
        version: 1,
        deck: { name: 'Commas', language: 'Englisch' },
        topics: [
          {
            name: 'No comma before a following if-clause',
            use: 'No comma when the dependent clause comes second.',
            form: 'main clause + if-clause (no comma)',
            strict: true,
            note: 'Comma only when the if-clause comes first.',
            fixes: [
              { wrong: "We'll close the deal, if they agree.", correct: "We'll close the deal if they agree.", why: 'dependent clause second' },
              { wrong: 'Same', correct: 'Same' },
              { wrong: 'the offices of the managers', correct: ["the managers' offices"], task: 'Rewrite with a possessive' },
              { correct: 'kaputt' },
            ],
            gaps: [{ sentence: 'We met on ___.', answer: 'Monday', options: ['monday', 'Monday'] }],
          },
        ],
      }),
    );
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    const t = r.file.cards[0]!;
    if (t.kind !== 'grammar') throw new Error();
    expect(t.strict).toBe(true);
    expect(t.fixes).toEqual([
      { wrong: "We'll close the deal, if they agree.", correct: ["We'll close the deal if they agree."], why: 'dependent clause second' },
      { wrong: 'the offices of the managers', correct: ["the managers' offices"], task: 'Rewrite with a possessive' },
    ]);
    expect(t.gaps?.[0]?.options).toEqual(['monday']);
    expect(r.file.warnings).toEqual([]);

    const deck: Deck = { id: 'd', name: 'Commas', mode: 'grammar', newPerDay: 10, createdAt: now, updatedAt: now } as Deck;
    const out = buildDeckFile(deck, [{ ...t, id: 'x', deckId: 'd', createdAt: now, updatedAt: now } as GrammarCard], null, '1') as { topics: object[] };
    expect(out.topics[0]).toMatchObject({ strict: true, fixes: [{ correct: "We'll close the deal if they agree." }, { task: 'Rewrite with a possessive' }] });
    const again = parseDeckFile(JSON.stringify(out));
    expect(again.ok && again.file.cards[0]).toMatchObject({ strict: true, fixes: t.fixes });
  });

  it('nicht strenge Themen bekommen kein strict-Feld', () => {
    const r = parseDeckFile(JSON.stringify({ deck: { name: 'X' }, topics: [{ name: 'A', use: 'u', form: 'f', strict: false }] }));
    expect(r.ok && r.file.cards[0]).not.toHaveProperty('strict', true);
  });
});

describe('Formular', () => {
  it('behält unveränderte Fehlersätze mit Semikolon bei', () => {
    const card = topic('c', 'Commas', { strict: true, fixes: [{ wrong: 'We cut costs, sales rose.', correct: ['We cut costs, and sales rose.', 'We cut costs; sales rose.'], why: 'comma splice' }] });
    const values = grammarFormFromCard(card);
    expect(values.strict).toBe(true);
    const r = validateGrammarForm({ ...values, name: 'Commas (new)' }, 'd1', card);
    expect(r.ok && r.card.fixes).toEqual(card.fixes);
    expect(r.ok && r.card.strict).toBe(true);
  });
});
