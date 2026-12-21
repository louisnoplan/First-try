import { beforeEach, describe, expect, it } from 'vitest';
import { AppDatabase } from './db';
import { createBackup } from './backup';
import { defaultTarget, previewTarget, readImportFile, runBulkImport } from './bulkImport';
import { listLanguages } from './languages';
import { promptExamples } from '@/domain/io/claudePrompt';
import type { ParsedDeckFile } from '@/domain/io/deckFile';

let n = 0;
let db: AppDatabase;
beforeEach(async () => {
  db = new AppDatabase(`bulk-${n++}`);
  await db.open();
});

const deckOf = (text: string): ParsedDeckFile => {
  const s = readImportFile('x.json', text);
  if (s.kind !== 'deck') throw new Error(s.kind === 'error' ? s.error : 'keine Stapeldatei');
  return s.parsed;
};

describe('Zentraler Import', () => {
  it('erkennt Art der Datei, Sicherung und Fehler', async () => {
    const ex = promptExamples('Spanisch');
    // Grammatik-Dateien: verständliche Ablehnung, der Rest läuft normal
    const grammarFile = { format: 'explain-it-grammar', version: 1, deck: { name: 'Zeiten', language: 'Englisch' }, topics: [{ name: 'A', use: 'u', form: 'f' }] };
    expect(readImportFile('g.json', JSON.stringify(grammarFile))).toMatchObject({ kind: 'error', error: expect.stringContaining('Englisch → Grammatik') });
    expect(readImportFile('t.json', JSON.stringify(ex.terms))).toMatchObject({ kind: 'deck', languageMissing: false });
    const noLang = { ...ex.vocab, deck: { name: 'Ohne', mode: 'vocab' } };
    expect(readImportFile('v.json', JSON.stringify(noLang))).toMatchObject({ kind: 'deck', languageMissing: true });
    expect(readImportFile('b.json', JSON.stringify(await createBackup(db)))).toMatchObject({ kind: 'backup', summary: { decks: 0 } });
    expect(readImportFile('k.json', '{kaputt')).toMatchObject({ kind: 'error', error: expect.stringContaining('JSON') });
    expect(readImportFile('l.json', '{"format":"karteikarten-backup"}')).toMatchObject({ kind: 'error' });
  });

  it('legt Sprache und Stapel an, ergänzt gleichnamige Stapel und überspringt Duplikate', async () => {
    const ex = promptExamples('Spanisch');
    const vocab = deckOf(JSON.stringify(ex.vocab));
    const terms = deckOf(JSON.stringify(ex.terms));
    const noLang = deckOf(JSON.stringify({ ...ex.vocab, deck: { name: 'Ohne Sprache', mode: 'vocab' } }));

    const decks = await db.decks.toArray();
    const entries = [vocab, terms, noLang].map((parsed, i) => ({ fileName: `f${i}.json`, parsed, target: defaultTarget(parsed, decks) }));
    expect(entries.map((e) => e.target)).toEqual([
      { language: 'Spanisch', deckId: undefined, name: 'Business Vocabulary' },
      { language: undefined, deckId: undefined, name: 'Investition und Finanzierung' },
      { language: 'Englisch', deckId: undefined, name: 'Ohne Sprache' },
    ]);

    const res = await runBulkImport(entries, db);
    expect(res.map((r) => [r.mode, r.language, r.isNew, r.created])).toEqual([
      ['vocab', 'Spanisch', true, 3],
      ['terms', undefined, true, 1],
      ['vocab', 'Englisch', true, 3],
    ]);
    expect((await listLanguages(db)).map((l) => l.name)).toEqual(['Englisch', 'Spanisch']);

    // Lernfortschritt simulieren, dann dieselbe Vokabel-Datei plus eine neue Karte erneut importieren
    const vDeck = res[0]!.deckId;
    await db.progress.where('deckId').equals(vDeck).modify({ stage: 'review', reps: 3 });
    const more = { ...ex.vocab, deck: { ...ex.vocab.deck, name: 'business vocabulary', language: 'spanisch' }, cards: [...ex.vocab.cards, { en: 'invoice', de: ['Rechnung'] }] };
    const again = deckOf(JSON.stringify(more));
    const target = defaultTarget(again, await db.decks.toArray());
    expect(target).toEqual({ language: 'Spanisch', deckId: vDeck, name: 'Business Vocabulary' });
    expect(await previewTarget(again, target, db)).toMatchObject({ create: [{ en: ['invoice'] }], skippedExisting: 3 });
    const [r2] = await runBulkImport([{ fileName: 'v2.json', parsed: again, target }], db);
    expect(r2).toMatchObject({ deckId: vDeck, isNew: false, created: 1, skipped: 3 });
    const progress = await db.progress.where('deckId').equals(vDeck).toArray();
    expect(progress.filter((p) => p.stage === 'review')).toHaveLength(3);
    expect(progress).toHaveLength(4);
  });

  it('Teile mit gleichem neuen Stapelnamen landen im selben Stapel', async () => {
    const ex = promptExamples();
    const part = (cards: object[]) => deckOf(JSON.stringify({ ...ex.vocab, cards }));
    const a = part(ex.vocab.cards.slice(0, 2));
    const b = part(ex.vocab.cards.slice(1));
    const decks = await db.decks.toArray();
    const res = await runBulkImport(
      [
        { fileName: 'teil1.json', parsed: a, target: defaultTarget(a, decks) },
        { fileName: 'teil2.json', parsed: b, target: defaultTarget(b, decks) },
      ],
      db,
    );
    expect(res[0]!.deckId).toBe(res[1]!.deckId);
    expect(res.map((r) => [r.isNew, r.created, r.skipped])).toEqual([
      [true, 2, 0],
      [false, 1, 1],
    ]);
  });

  it('anderes Ziel: bestehender Stapel einer anderen Sprache bzw. neuer Name', async () => {
    const ex = promptExamples();
    const vocab = deckOf(JSON.stringify(ex.vocab));
    const [first] = await runBulkImport([{ fileName: 'a.json', parsed: vocab, target: { language: 'Französisch', name: 'Mein Stapel' } }], db);
    expect(await db.decks.get(first!.deckId)).toMatchObject({ name: 'Mein Stapel', language: 'Französisch', mode: 'vocab' });
    const [second] = await runBulkImport([{ fileName: 'b.json', parsed: vocab, target: { language: 'Französisch', deckId: first!.deckId, name: 'Mein Stapel' } }], db);
    expect(second).toMatchObject({ deckId: first!.deckId, created: 0, skipped: 3 });
  });
});
