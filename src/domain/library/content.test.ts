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
  const bi = (s: string) => ({ en: s, de: s });
  const tip = bi('Look at the time.');
  const lesson = {
    intro: bi('What it is for.'),
    build: { text: bi('How it is built.'), example: 'She works.' },
    steps: [{ title: bi('One'), text: bi('First idea.'), example: 'He works.' }, { title: bi('Two'), text: bi('Second idea.') }],
    contrast: {
      right: { sentence: 'She works here.', mark: ['works'], why: bi('third person -s') },
      wrong: { sentence: 'She work here.', mark: ['work'], why: bi('-s is missing') },
    },
    summary: [bi('one'), bi('two'), bi('three')],
  };
  const topic = (extra: Record<string, unknown> = {}) => ({
    id: 't',
    learnType: 'form',
    name: 'T',
    use: 'u',
    form: 'f',
    examples: [1, 2, 3, 4].map((i) => ({ sentence: `Example ${i}.` })),
    gaps: [1, 2, 3, 4, 5, 6].map((i) => ({ sentence: `Gap ${i} ___.`, answer: ['a'], options: ['b'], tip, step: 0 })),
    translate: [1, 2, 3, 4].map((i) => ({ de: `Satz ${i}.`, answer: ['x'], tip })),
    fixes: [1, 2, 3].map((i) => ({ wrong: `Wrong ${i}.`, correct: [`Right ${i}.`], why: 'w', whyDe: 'w', tip })),
    ...lesson,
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
  it('Lektion: Felder fehlen', () => {
    const { intro: _i, summary: _s, ...rest } = topic();
    void _i;
    void _s;
    const out = checkChapter(chapter([rest]), 'c').join('\n');
    expect(out).toMatch(/„intro“ fehlt/);
    expect(out).toMatch(/genau 3 Stichpunkte/);
  });
  it('Lektion: zu viel Text, falsche Markierung, zu viele Karten', () => {
    const t = topic({
      intro: bi('x'.repeat(300)),
      contrast: { ...lesson.contrast, right: { ...lesson.contrast.right, mark: ['nicht da'] } },
      steps: [1, 2, 3, 4, 5].map((i) => ({ title: bi(`T${i}`), text: bi('t') })),
    });
    const out = checkChapter(chapter([t]), 'c').join('\n');
    expect(out).toMatch(/intro.*zu lang/);
    expect(out).toMatch(/Markierung „nicht da“/);
    expect(out).toMatch(/2–4 Karten/);
  });
  it('Lektion: Tipp fehlt, verrät die Lösung, Regel-Karte gibt es nicht', () => {
    const t = topic();
    const gaps = t.gaps as { sentence: string; answer: string[]; options: string[]; tip?: unknown; step?: number }[];
    gaps[0] = { sentence: 'I ___ her last week.', answer: ['saw'], options: ['have seen'], tip: bi('Use saw here.'), step: 0 };
    gaps[1] = { sentence: 'I ___ her yesterday.', answer: ['saw'], options: ['have seen'], tip: bi('saw or have seen? Look at the time.'), step: 0 };
    delete gaps[2]!.tip;
    gaps[3]!.step = 7;
    const out = checkChapter(chapter([t]), 'c').join('\n');
    expect(out).toMatch(/I ___ her last week.*verrät die Lösung/);
    expect(out).not.toMatch(/I ___ her yesterday/);
    expect(out).toMatch(/Gap 3 ___.*Tipp fehlt/);
    expect(out).toMatch(/Regel-Karte 7 gibt es nicht/);
  });
  it('Lektion: deutsche Begründung fehlt', () => {
    const t = topic();
    delete (t.fixes as { whyDe?: string }[])[0]!.whyDe;
    expect(checkChapter(chapter([t]), 'c').join()).toMatch(/whyDe“ fehlt/);
  });
});
