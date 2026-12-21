import { describe, expect, it } from 'vitest';
import { GRAMMAR_FORMAT, GRAMMAR_IMPORT_REMOVED, parseDeckFile } from '../io/deckFile';
import { libraryTopicSchema } from '../library/chapter';
import { duplicateKey } from '../io/importPlan';
import { initialProgress } from '../progress';
import { applyAnswer, questionTypeFor } from '../srs/answer';
import { buildGrammarMc, chooseGrammarVariant, grammarMcVariants } from '../questions/grammarMc';
import { deckLanguage, languageInfo, languagePath, sameLanguage } from '../languages';
import { accuracy } from '../stats';
import { checkGap, chooseGrammarTask, grammarReference, matchesReference, taskKey } from './tasks';
import { seededRng } from '@/lib/random';
import type { GrammarCard } from '../types';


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

const libTopic = (raw: object) => libraryTopicSchema.safeParse({ id: 'thema', learnType: 'form', ...raw });

describe('Bibliotheks-Thema (Format)', () => {
  it('akzeptiert Kurzformen und überspringt kaputte Übungen', () => {
    const r = libTopic({
      name: 'Passiv',
      use: 'Handlung wichtiger als Täter',
      form: 'be + Partizip',
      examples: ['The car was repaired. | Das Auto wurde repariert.'],
      gaps: [
        { sentence: 'Ohne Lücke', answer: 'x' },
        { sentence: 'The house ___ in 1900.', answer: 'was built; got built', options: ['was built', 'built'] },
      ],
    });
    expect(r.success).toBe(true);
    if (!r.success) return;
    expect(r.data.examples).toEqual([{ sentence: 'The car was repaired.', translation: 'Das Auto wurde repariert.' }]);
    expect(r.data.gaps).toHaveLength(1);
    // richtige Lösungen tauchen nicht als falsche Auswahl auf
    expect(r.data.gaps![0]).toMatchObject({ answer: ['was built', 'got built'], options: ['built'] });
  });

  it('verlangt Pflichtfelder, feste id und Lernart', () => {
    expect(libTopic({ name: 'Nur Name' }).success).toBe(false);
    expect(libraryTopicSchema.safeParse({ id: 'Mit Leerzeichen', learnType: 'form', name: 'A', use: 'u', form: 'f' }).success).toBe(false);
    expect(libraryTopicSchema.safeParse({ id: 'a', learnType: 'anders', name: 'A', use: 'u', form: 'f' }).success).toBe(false);
  });

  it('Grammatik-Dateien lassen sich nicht mehr importieren', () => {
    for (const file of [
      { format: GRAMMAR_FORMAT, version: 1, deck: { name: 'X' }, topics: [{ name: 'A', use: 'u', form: 'f' }] },
      { deck: { name: 'X', mode: 'grammar' }, cards: [] },
      { format: 'explain-it-grammar-library', id: 'x' },
    ]) {
      const r = parseDeckFile(JSON.stringify(file));
      expect(r.ok === false && r.error).toBe(GRAMMAR_IMPORT_REMOVED);
    }
  });

  it('erkennt doppelte Themen am Namen', () => {
    expect(duplicateKey({ kind: 'grammar', name: ' Simple  Past ', use: 'a', form: 'b' } as never)).toBe(
      duplicateKey({ kind: 'grammar', name: 'simple past', use: 'c', form: 'd' } as never),
    );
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
