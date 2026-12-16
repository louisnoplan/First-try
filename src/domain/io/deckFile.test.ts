import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { Ajv2020 } from 'ajv/dist/2020.js';
import { buildDeckFile, exportFileName, parseDeckFile, type ParsedCard } from './deckFile';
import { duplicateKey, planImport } from './importPlan';
import { initialProgress } from '../progress';
import type { Card, Deck } from '../types';

const read = (p: string) => readFileSync(new URL(`../../../${p}`, import.meta.url), 'utf8');
const schema = JSON.parse(read('docs/deck.schema.json'));
const ajv = new Ajv2020({ allErrors: true, strict: false });
const validateSchema = ajv.compile(schema);

const file = (deck: object, cards: unknown[], extra: object = {}) =>
  JSON.stringify({ format: 'karteikarten-deck', version: 1, deck, cards, ...extra });

describe('Beispieldateien', () => {
  for (const name of ['vokabeln-beispiel', 'begriffe-beispiel']) {
    it(`${name}.json passt zum JSON-Schema und wird fehlerfrei gelesen`, () => {
      const text = read(`docs/examples/${name}.json`);
      expect(validateSchema(JSON.parse(text)), JSON.stringify(validateSchema.errors)).toBe(true);
      const r = parseDeckFile(text);
      expect(r.ok && r.file.errors).toEqual([]);
      expect(r.ok && r.file.cards.length).toBeGreaterThan(2);
    });
  }
});

describe('Begriffe: distractors', () => {
  it('werden gelesen (Liste oder „;“), exportiert und wieder gelesen', () => {
    const r = parseDeckFile(
      file({ name: 'F', mode: 'terms' }, [
        { term: 'NPV', explanation: 'abgezinst', distractors: ['nicht abgezinst', ' aufgezinst '] },
        { term: 'IRR', explanation: 'Zinssatz', distractors: 'Kalkulationszins; Marktzins' },
        { term: 'ROI', explanation: 'Rendite' },
      ]),
    );
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(r.file.cards.map((c) => (c.kind === 'term' ? c.distractors : null))).toEqual([
      ['nicht abgezinst', 'aufgezinst'],
      ['Kalkulationszins', 'Marktzins'],
      undefined,
    ]);
    const now = '2026-12-16T00:00:00.000Z';
    const cards = r.file.cards.map((c, i) => ({ ...c, id: `t${i}`, deckId: 'd', createdAt: now, updatedAt: now }) as Card);
    const out = buildDeckFile({ id: 'd', name: 'F', mode: 'terms', createdAt: now, updatedAt: now } as Deck, cards, null, '0.1.0', new Date(now));
    expect(validateSchema(out), JSON.stringify(validateSchema.errors)).toBe(true);
    const back = parseDeckFile(JSON.stringify(out));
    expect(back.ok && back.file.cards[0]).toMatchObject({ distractors: ['nicht abgezinst', 'aufgezinst'] });
    expect(back.ok && 'distractors' in back.file.cards[2]!).toBe(false);
  });
});

describe('parseDeckFile – Vokabeln', () => {
  it('normalisiert Strings, Listen, „;“-Alternativen und leere optionale Felder', () => {
    const r = parseDeckFile(
      file({ name: ' Business ', mode: 'vocab' }, [
        { en: 'contract', de: ['Vertrag', ' Kontrakt ', 'Vertrag', ''], enParaphrase: '  a binding agreement ' },
        { en: 'deadline', de: 'Frist;  Abgabetermin', enParaphrase: '', deParaphrase: null },
      ]),
    );
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(r.file.deck.name).toBe('Business');
    const [a, b] = r.file.cards as Extract<ParsedCard, { kind: 'vocab' }>[];
    expect(a).toMatchObject({ kind: 'vocab', en: ['contract'], de: ['Vertrag', 'Kontrakt'], enParaphrase: 'a binding agreement' });
    expect(b!.de).toEqual(['Frist', 'Abgabetermin']);
    expect(b!.enParaphrase).toBeUndefined();
    expect(b!.deParaphrase).toBeUndefined();
  });

  it('überspringt fehlerhafte Karten mit verständlicher Meldung', () => {
    const r = parseDeckFile(
      file({ name: 'B', mode: 'vocab' }, [
        { en: 'contract', de: 'Vertrag' },
        { en: 'invoice' },
        { en: '   ', de: 'x' },
        'kaputt',
      ]),
    );
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(r.file.cards).toHaveLength(1);
    expect(r.file.errors).toEqual([
      'Karte 2 („invoice“): Feld „de (Deutsch)“ fehlt (ohne Deutsch braucht die Karte eine Umschreibung „enParaphrase“)',
      'Karte 3: Feld „en (Englisch)“ ist leer',
      'Karte 4: ist kein Objekt',
    ]);
  });

  it('liest gültigen Lernfortschritt und ignoriert ungültigen mit Hinweis', () => {
    const r = parseDeckFile(
      file({ name: 'B', mode: 'vocab' }, [
        { en: 'a', de: 'b', progress: { stage: 'review', dueAt: '2027-01-01T00:00:00.000Z', reps: 2 } },
        { en: 'c', de: 'd', progress: { stage: 'unbekannt' } },
      ]),
    );
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(r.file.hasProgress).toBe(true);
    expect(r.file.cards[0]!.progress).toMatchObject({ stage: 'review', reps: 2, ease: 2.3 });
    expect(r.file.cards[1]!.progress).toBeUndefined();
    expect(r.file.warnings[0]).toContain('1 Karte(n)');
  });
});

describe('parseDeckFile – Fehler auf Dateiebene', () => {
  it.each([
    ['{kaputt', 'kein gültiges JSON'],
    ['[]', 'JSON-Objekt'],
    [JSON.stringify({ format: 'anki', deck: {}, cards: [] }), 'Unbekanntes Format'],
    [JSON.stringify({ format: 'karteikarten-deck', version: 2, deck: {}, cards: [] }), 'Version 2'],
    [JSON.stringify({ format: 'karteikarten-deck', version: 1, cards: [] }), 'Feld „deck“ fehlt'],
    [file({ name: 'X', mode: 'quiz' }, []), 'muss "vocab", "terms" oder "grammar" sein'],
    [file({ name: 'X', mode: 'terms', targetDate: '10.02.2027' }, []), 'JJJJ-MM-TT'],
    [JSON.stringify({ format: 'karteikarten-deck', version: 1, deck: { name: 'X', mode: 'terms' } }), '„cards“ fehlt'],
  ])('%s → %s', (text, msg) => {
    const r = parseDeckFile(text);
    expect(r.ok).toBe(false);
    expect(!r.ok && r.error).toContain(msg);
  });

  it('akzeptiert fehlendes „format“ mit Hinweis und BOM am Anfang', () => {
    const r = parseDeckFile('﻿' + JSON.stringify({ deck: { name: 'X', mode: 'terms' }, cards: [{ term: 'a', explanation: 'b' }] }));
    expect(r.ok && r.file.warnings[0]).toContain('„format“ fehlt');
  });
});

describe('Export → Import (Rundreise)', () => {
  const now = '2026-12-14T10:00:00.000Z';
  const deck: Deck = { id: 'd1', mode: 'vocab', name: 'Modul Ä/Ö: Test!', newPerDay: 20, targetDate: '2027-02-10', sortIndex: 0, createdAt: now, updatedAt: now };
  const cards: Card[] = [
    { id: 'c1', kind: 'vocab', deckId: 'd1', en: ['contract'], de: ['Vertrag', 'Kontrakt'], enParaphrase: 'agreement', createdAt: now, updatedAt: now },
    { id: 'c2', kind: 'vocab', deckId: 'd1', en: ['invoice'], de: ['Rechnung'], createdAt: now, updatedAt: now },
  ];
  const progress = new Map([['c1', { ...initialProgress('c1', 'd1', now), stage: 'review' as const, reps: 3 }]]);

  it('erzeugt schema-konforme Dateien und liest sie identisch zurück', () => {
    for (const withProgress of [true, false]) {
      const out = buildDeckFile(deck, cards, withProgress ? progress : null, '0.1.0', new Date(now));
      expect(validateSchema(out), JSON.stringify(validateSchema.errors)).toBe(true);
      const r = parseDeckFile(JSON.stringify(out));
      expect(r.ok).toBe(true);
      if (!r.ok) return;
      expect(r.file.deck).toMatchObject({ name: deck.name, mode: 'vocab', targetDate: '2027-02-10', newPerDay: 20 });
      expect(r.file.cards.map((c) => c.id)).toEqual(['c1', 'c2']);
      expect(r.file.cards[0]).toMatchObject({ en: ['contract'], de: ['Vertrag', 'Kontrakt'], enParaphrase: 'agreement' });
      expect(r.file.hasProgress).toBe(withProgress);
      if (withProgress) expect(r.file.cards[0]!.progress).toMatchObject({ stage: 'review', reps: 3 });
    }
  });

  it('bildet lesbare Dateinamen', () => {
    expect(exportFileName(deck)).toBe('modul-ae-oe-test.json');
    expect(exportFileName({ name: '???' })).toBe('stapel.json');
  });
});

describe('planImport', () => {
  const now = '2026-12-14T10:00:00.000Z';
  const existing: Card[] = [
    { id: 'c1', kind: 'vocab', deckId: 'd', en: ['contract'], de: ['Vertrag'], createdAt: now, updatedAt: now },
    { id: 'c2', kind: 'vocab', deckId: 'd', en: ['invoice'], de: ['Rechnung'], createdAt: now, updatedAt: now },
  ];
  const v = (en: string, de: string, id?: string): ParsedCard => ({ kind: 'vocab', en: [en], de: [de], id });

  it('erkennt Duplikate per ID und Hauptform (ohne Groß/Klein), auch in der Datei', () => {
    const incoming = [v('Contract', 'vertrag'), v('bill', 'Rechnung', 'c2'), v('new', 'neu'), v('new', 'Neu')];
    const skip = planImport(incoming, existing, 'skip');
    expect(skip.create.map((c) => c.kind === 'vocab' && c.en[0])).toEqual(['new']);
    expect(skip.skippedExisting).toBe(2);
    expect(skip.skippedInFile).toBe(1);

    const upd = planImport(incoming, existing, 'update');
    expect(upd.update.map((u) => u.existing.id)).toEqual(['c1', 'c2']);
    expect(upd.create).toHaveLength(1);
  });

  it('Schlüssel unterscheidet Vokabeln und Begriffe', () => {
    expect(duplicateKey(v('A  b', 'C'))).toBe('v:a b|c');
    expect(duplicateKey({ kind: 'term', term: 'NPV ', explanation: 'x' })).toBe('t:npv');
  });
});
