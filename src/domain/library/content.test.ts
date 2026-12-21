import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { checkChapter, checkContent, checkVocabChapter } from './checkContent';

/** Echte Inhalte aus api/_content/grammar – auch über `npm run check:content` */
const DIR = join(process.cwd(), 'api', '_content', 'grammar');
const read = (f: string) => JSON.parse(readFileSync(join(DIR, f), 'utf8')) as unknown;

describe('check:content – Inhalte der Grammatik-Bibliothek', () => {
  it('Katalog und alle Kapitel sind fehlerfrei', () => {
    const files = Object.fromEntries(
      readdirSync(DIR)
        .filter((f) => f.endsWith('.json') && f !== 'catalog.json')
        .map((f) => [f.replace(/\.json$/, ''), read(f)]),
    );
    expect(checkContent(read('catalog.json'), files)).toEqual([]);
  });
});

describe('check:content – Regeln', () => {
  const topic = (extra: Record<string, unknown> = {}) => ({
    id: 't',
    learnType: 'form',
    name: 'T',
    use: 'u',
    form: 'f',
    examples: [1, 2, 3, 4].map((i) => ({ sentence: `Example ${i}.` })),
    gaps: [1, 2, 3, 4, 5, 6].map((i) => ({ sentence: `Gap ${i} ___.`, answer: ['a'], options: ['b'] })),
    translate: [1, 2, 3, 4].map((i) => ({ de: `Satz ${i}.`, answer: ['x'] })),
    fixes: [1, 2, 3].map((i) => ({ wrong: `Wrong ${i}.`, correct: [`Right ${i}.`], why: 'w' })),
    ...extra,
  });
  const chapter = (topics: unknown[]) => ({ format: 'explain-it-grammar-library', id: 'c', version: 1, title: 'C', language: 'Englisch', topics });

  it('gültiges Kapitel ohne Fehler', () => expect(checkChapter(chapter([topic()]), 'c')).toEqual([]));
  it('Dateiname und id müssen passen', () => expect(checkChapter(chapter([topic()]), 'x').join()).toMatch(/Dateinamen/));
  it('doppelte Themen-ids', () => expect(checkChapter(chapter([topic(), { ...topic(), examples: [] , minimumExceptions: 'examples: weil'}]), 'c').join()).toMatch(/Themen-id doppelt/));
  it('zwei Lücken in einem Satz', () => {
    const t = topic();
    (t.gaps as { sentence: string }[])[0]!.sentence = 'A ___ and ___.';
    expect(checkChapter(chapter([t]), 'c').join()).toMatch(/genau ein/);
  });
  it('richtige Antwort unter den Optionen', () => {
    const t = topic();
    (t.gaps as { options: string[] }[])[0]!.options = ['a', 'b'];
    expect(checkChapter(chapter([t]), 'c').join()).toMatch(/unter den Optionen/);
  });
  it('Fehlersatz gleich der Lösung', () => {
    const t = topic();
    (t.fixes as { correct: string[] }[])[0]!.correct = ['Wrong 1.', 'Right 1.'];
    expect(checkChapter(chapter([t]), 'c').join()).toMatch(/gleich der Lösung/);
  });
  it('doppelte Sätze', () => {
    const t = topic();
    (t.translate as { de: string }[])[1]!.de = 'Satz 1.';
    expect(checkChapter(chapter([t]), 'c').join()).toMatch(/doppelt/);
  });
  it('typografischer Apostroph', () => {
    const t = topic();
    (t.examples as { sentence: string }[])[0]!.sentence = 'It’s fine.';
    expect(checkChapter(chapter([t]), 'c').join()).toMatch(/typografischer/);
  });
  it('Mindestmengen – Ausnahme nur mit Begründung', () => {
    const few = topic({ gaps: [] });
    expect(checkChapter(chapter([few]), 'c').join()).toMatch(/nur 0 „gaps“/);
    expect(checkChapter(chapter([{ ...few, minimumExceptions: 'gaps: Kommas übt man am ganzen Satz.' }]), 'c')).toEqual([]);
  });
  it('compare braucht Vergleich und A-oder-B-Aufgaben', () => {
    expect(checkChapter(chapter([topic({ learnType: 'compare' })]), 'c').join()).toMatch(/compare braucht/);
  });
  it('Katalog und Dateien müssen zusammenpassen', () => {
    const cat = { chapters: [{ id: 'c', title: 'C', order: 1, section: 'course', mode: 'grammar' }] };
    expect(checkContent(cat, { c: chapter([topic()]) })).toEqual([]);
    expect(checkContent(cat, {}).join()).toMatch(/fehlt/);
    expect(checkContent(cat, { c: chapter([topic()]), d: chapter([topic()]) }).join()).toMatch(/nicht im Katalog/);
  });
  it('Vokabel-Pakete: Schema, Dateiname, doppelte ids und Formen', () => {
    const pack = (cards: unknown[]) => ({ format: 'explain-it-vocab-library', id: 'v', version: 1, title: 'V', language: 'Englisch', cards });
    const go = { id: 'go', en: ['go - went - gone'], de: ['gehen'] };
    expect(checkVocabChapter(pack([go]), 'v')).toEqual([]);
    expect(checkVocabChapter(pack([go]), 'x').join()).toMatch(/Dateinamen/);
    expect(checkVocabChapter(pack([go, { ...go }]), 'v').join()).toMatch(/Karten-id doppelt/);
    expect(checkVocabChapter(pack([go, { ...go, id: 'go2' }]), 'v').join()).toMatch(/Hauptform doppelt/);
    expect(checkVocabChapter(pack([{ ...go, de: [] }]), 'v').join()).toMatch(/Schema/);
    const cat = { chapters: [{ id: 'v', title: 'V', order: 18, section: 'course', mode: 'vocab' }] };
    expect(checkContent(cat, { v: pack([go]) })).toEqual([]);
    expect(checkContent(cat, { v: { ...pack([go]), title: 'W' } }).join()).toMatch(/Titel/);
  });
});
