import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { Ajv2020 } from 'ajv/dist/2020.js';
import { buildDeckFile, GRAMMAR_FORMAT, parseDeckFile } from '../io/deckFile';
import { duplicateKey } from '../io/importPlan';
import { initialProgress } from '../progress';
import { applyAnswer, questionTypeFor } from '../srs/answer';
import { buildGrammarMc, chooseGrammarVariant, grammarMcVariants } from '../questions/grammarMc';
import { deckLanguage, languageInfo, languagePath, sameLanguage } from '../languages';
import { accuracy } from '../stats';
import { checkGap, chooseGrammarTask, grammarReference, matchesReference, taskKey } from './tasks';
import { grammarFormFromCard, validateGrammarForm } from './form';
import { seededRng } from '@/lib/random';
import type { Card, Deck, GrammarCard } from '../types';

const read = (p: string) => readFileSync(new URL(`../../../${p}`, import.meta.url), 'utf8');
const ajv = new Ajv2020({ allErrors: true, strict: false });
const validateGrammarSchema = ajv.compile(JSON.parse(read('docs/grammar.schema.json')));

const now = '2026-12-15T10:00:00.000Z';
const topic = (id: string, name: string, extra: Partial<GrammarCard> = {}): GrammarCard => ({
  id,
  kind: 'grammar',
  deckId: 'd1',
  name,
  use: `Verwendung von ${name}`,
  form: `Bildung von ${name}`,
  createdAt: now,
  updatedAt: now,
  ...extra,
});

describe('Grammatik-Datei', () => {
  it('liest die Beispieldatei und sie passt zum Schema', () => {
    const text = read('docs/examples/grammatik-beispiel.json');
    expect(validateGrammarSchema(JSON.parse(text)), JSON.stringify(validateGrammarSchema.errors)).toBe(true);
    const r = parseDeckFile(text);
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(r.file.deck).toMatchObject({ mode: 'grammar', language: 'Englisch' });
    expect(r.file.cards).toHaveLength(2);
    const first = r.file.cards[0]!;
    expect(first.kind).toBe('grammar');
    if (first.kind !== 'grammar') return;
    expect(first.name).toBe('Present Simple');
    expect(first.fixes).toHaveLength(3);
    expect(first.gaps?.[0]).toMatchObject({ answer: ['plays'], hint: '(play)' });
    expect(first.translate?.[1]?.answer).toHaveLength(2);
    expect(r.file.warnings).toEqual([]);
  });

  it('liest die strenge Beispieldatei (Kommas, kein Artikel)', () => {
    const text = read('docs/examples/grammatik-streng-beispiel.json');
    expect(validateGrammarSchema(JSON.parse(text)), JSON.stringify(validateGrammarSchema.errors)).toBe(true);
    const r = parseDeckFile(text);
    expect(r.ok && r.file.warnings).toEqual([]);
    expect(r.ok && r.file.cards[0]).toMatchObject({ strict: true });
  });

  it('akzeptiert Kurzformen und überspringt kaputte Übungen', () => {
    const r = parseDeckFile(
      JSON.stringify({
        deck: { name: 'Kurz' },
        topics: [
          {
            name: 'Passiv',
            use: 'Handlung wichtiger als Täter',
            form: 'be + Partizip',
            examples: ['The car was repaired. | Das Auto wurde repariert.'],
            gaps: [
              { sentence: 'Ohne Lücke', answer: 'x' },
              { sentence: 'The house ___ in 1900.', answer: 'was built; got built', options: ['was built', 'built'] },
            ],
          },
        ],
      }),
    );
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(r.file.deck.mode).toBe('grammar');
    const c = r.file.cards[0]!;
    if (c.kind !== 'grammar') throw new Error('kein Thema');
    expect(c.examples).toEqual([{ sentence: 'The car was repaired.', translation: 'Das Auto wurde repariert.' }]);
    expect(c.gaps).toHaveLength(1);
    // richtige Lösungen tauchen nicht als falsche Auswahl auf
    expect(c.gaps![0]).toMatchObject({ answer: ['was built', 'got built'], options: ['built'] });
    expect(r.file.warnings.some((w) => w.includes('format'))).toBe(true);
  });

  it('meldet fehlende Pflichtfelder pro Thema', () => {
    const r = parseDeckFile(JSON.stringify({ format: GRAMMAR_FORMAT, version: 1, deck: { name: 'X' }, topics: [{ name: 'Nur Name' }] }));
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(r.file.cards).toEqual([]);
    expect(r.file.errors[0]).toMatch(/^Thema 1|„Nur Name“/);
    expect(r.file.errors[0]).toContain('use');
  });

  it('exportiert schema-konform und liest identisch zurück', () => {
    const deck: Deck = { id: 'd1', mode: 'grammar', language: 'Französisch', name: 'Temps', newPerDay: 5, sortIndex: 0, createdAt: now, updatedAt: now };
    const cards: Card[] = [
      topic('g1', 'Passé composé', {
        signalWords: ['hier'],
        examples: [{ sentence: "J'ai mangé.", translation: 'Ich habe gegessen.' }],
        gaps: [{ sentence: 'Hier, nous ___ au cinéma.', answer: ['sommes allés'], options: ['allons'], hint: '(aller)' }],
        translate: [{ de: 'Ich habe gegessen.', answer: ["J'ai mangé."] }],
      }),
    ];
    const progress = new Map([['g1', { ...initialProgress('g1', 'd1', now), stage: 'mc' as const }]]);
    const out = buildDeckFile(deck, cards, progress, '0.1.0', new Date(now));
    expect((out as { format?: string }).format).toBe(GRAMMAR_FORMAT);
    expect(validateGrammarSchema(out), JSON.stringify(validateGrammarSchema.errors)).toBe(true);
    const r = parseDeckFile(JSON.stringify(out));
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(r.file.deck).toMatchObject({ mode: 'grammar', language: 'Französisch', name: 'Temps' });
    expect(r.file.cards[0]).toMatchObject({ id: 'g1', name: 'Passé composé', signalWords: ['hier'] });
    expect(r.file.cards[0]!.progress).toMatchObject({ stage: 'mc' });
  });

  it('erkennt doppelte Themen am Namen', () => {
    expect(duplicateKey({ kind: 'grammar', name: ' Simple  Past ', use: 'a', form: 'b' } as never)).toBe(
      duplicateKey({ kind: 'grammar', name: 'simple past', use: 'c', form: 'd' } as never),
    );
  });
});

describe('Grammatik-Formular', () => {
  it('liest Zeilen und Spalten und schreibt sie wieder zurück', () => {
    const values = {
      name: 'Simple Past',
      use: 'abgeschlossene Handlungen',
      form: 'Verb + -ed',
      signalWords: 'yesterday, ago',
      examples: 'I played. | Ich spielte.\nShe went.',
      gaps: 'He ___ yesterday. | worked; did work | works; working | (work)',
      translate: 'Ich ging. | I went.',
      fixes: 'He go home. | He went home. | past form | \nShe work here. | She works here.; She does work here.',
      strict: false,
    };
    const r = validateGrammarForm(values, 'd1');
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(r.card).toMatchObject({
      kind: 'grammar',
      signalWords: ['yesterday', 'ago'],
      examples: [{ sentence: 'I played.', translation: 'Ich spielte.' }, { sentence: 'She went.' }],
      gaps: [{ sentence: 'He ___ yesterday.', answer: ['worked', 'did work'], options: ['works', 'working'], hint: '(work)' }],
      translate: [{ de: 'Ich ging.', answer: ['I went.'] }],
      fixes: [
        { wrong: 'He go home.', correct: ['He went home.'], why: 'past form' },
        { wrong: 'She work here.', correct: ['She works here.', 'She does work here.'] },
      ],
    });
    expect(r.card.strict).toBeUndefined();
    const back = grammarFormFromCard({ ...r.card, id: 'x', createdAt: now, updatedAt: now } as GrammarCard);
    expect(back).toEqual({ ...values, fixes: 'He go home. | He went home. | past form\nShe work here. | She works here.; She does work here.' });
  });

  it('meldet fehlende Lücken und Pflichtfelder', () => {
    const r = validateGrammarForm({ name: '', use: 'x', form: 'y', signalWords: '', examples: '', gaps: 'Kein Platzhalter | a', translate: 'Nur Deutsch', fixes: 'Nur falsch', strict: false }, 'd1');
    expect(r.ok).toBe(false);
    if (r.ok) return;
    expect(r.errors.name).toBeDefined();
    expect(r.errors.gaps).toContain('___');
    expect(r.errors.translate).toContain('Zeile 1');
    expect(r.errors.fixes).toContain('Zeile 1');
  });
});

describe('Grammatik-Aufgaben', () => {
  const card = topic('g1', 'Simple Past', {
    gaps: [{ sentence: 'He ___ home.', answer: ['went'] }],
    translate: [{ de: 'Er ging nach Hause.', answer: ['He went home.', 'He walked home.'] }],
  });

  it('bevorzugt Übersetzungen und wiederholt nicht denselben Satz', () => {
    const rng = seededRng(7);
    const kinds = Array.from({ length: 300 }, () => chooseGrammarTask(card, rng).kind);
    const translate = kinds.filter((k) => k === 'translate').length;
    expect(translate / kinds.length).toBeGreaterThan(0.55);
    expect(kinds).toContain('gap');
    const last = taskKey({ kind: 'translate', item: card.translate![0]! });
    for (let i = 0; i < 20; i++) expect(taskKey(chooseGrammarTask(card, rng, last))).not.toBe(last);
  });

  it('fällt ohne Sätze auf „Regel erklären“ zurück', () => {
    expect(chooseGrammarTask(topic('g2', 'Leer'), seededRng(1))).toEqual({ kind: 'explain' });
    expect(grammarReference(topic('g3', 'X', { signalWords: ['now'] }))).toContain('Signalwörter: now');
  });

  it('prüft Lücken und Musterlösungen tolerant bei Groß/Klein und Satzzeichen', () => {
    expect(checkGap(' Went ', card.gaps![0]!)).toEqual({ correct: true, match: 'went' });
    expect(checkGap('goes', card.gaps![0]!)).toEqual({ correct: false, expected: 'went' });
    expect(checkGap('', card.gaps![0]!).correct).toBe(false);
    expect(matchesReference('he walked home', card.translate![0]!.answer)).toBe(true);
    expect(matchesReference('He goes home.', card.translate![0]!.answer)).toBe(false);
  });
});

describe('Grammatik-Zuordnen (MC)', () => {
  const a = topic('a', 'Simple Present', {
    examples: [{ sentence: 'She works.' }],
    gaps: [{ sentence: 'He ___ every day.', answer: ['works'], options: ['worked', 'is working', 'works'] }],
  });
  const pool = [a, topic('b', 'Simple Past'), topic('c', 'Present Perfect'), topic('d', 'Future')];

  it('bietet je nach Inhalt passende Varianten an', () => {
    expect(grammarMcVariants(a, pool)).toEqual(['grammar-use', 'grammar-name-for-use', 'grammar-example', 'grammar-gap']);
    expect(grammarMcVariants(topic('x', 'Allein'), [])).toEqual([]);
    expect(chooseGrammarVariant([], seededRng(1))).toBeUndefined();
  });

  it('baut Fragen mit genau einer richtigen Antwort', () => {
    const rng = seededRng(3);
    for (const variant of grammarMcVariants(a, pool)) {
      const q = buildGrammarMc({ card: a, variant, primary: pool, rng });
      expect(q.options.filter((o) => o.correct)).toHaveLength(1);
      expect(q.options[q.correctIndex]!.correct).toBe(true);
      expect(new Set(q.options.map((o) => o.text.toLowerCase())).size).toBe(q.options.length);
    }
    const gap = buildGrammarMc({ card: a, variant: 'grammar-gap', primary: pool, rng });
    expect(gap.options[gap.correctIndex]!.text).toBe('works');
    expect(gap.options).toHaveLength(3);
  });
});

describe('Kennenlernen', () => {
  it('neue Themen starten mit „Kennenlernen“ und gehen dann ins Zuordnen', () => {
    expect(questionTypeFor('new', 'grammar')).toBe('intro');
    expect(questionTypeFor('new', 'vocab')).toBe('mc');
    const p = initialProgress('g1', 'd1', now);
    const out = applyAnswer(p, { questionType: 'intro', score: 10 }, { now: new Date(now) });
    expect(out.progress.stage).toBe('mc');
    expect(out.events).toEqual(['started']);
    // ein zweites Kennenlernen ändert nichts
    const again = applyAnswer(out.progress, { questionType: 'intro', score: 10 }, { now: new Date(now) });
    expect(again.progress).toBe(out.progress);
  });

  it('zählt nicht zur Trefferquote', () => {
    expect(
      accuracy([
        { at: now, correct: true, graded: 'local', questionType: 'intro' },
        { at: now, correct: false, graded: 'local', questionType: 'mc' },
      ]),
    ).toBe(0);
  });
});

describe('Sprachen', () => {
  it('kennt gängige Sprachen und kommt mit eigenen zurecht', () => {
    expect(languageInfo('Französisch')).toMatchObject({ code: 'fr', english: 'French' });
    expect(languageInfo(undefined).name).toBe('Englisch');
    const own = languageInfo('Klingonisch');
    expect(own.name).toBe('Klingonisch');
    expect(deckLanguage({})).toBe('Englisch');
    expect(deckLanguage({ language: '  Spanisch ' })).toBe('Spanisch');
    expect(sameLanguage('englisch', 'Englisch')).toBe(true);
    expect(languagePath('Schwedisch / Svenska')).toBe('/sprachen/Schwedisch%20%2F%20Svenska');
  });
});
