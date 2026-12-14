import { beforeEach, describe, expect, it } from 'vitest';
import { AppDatabase } from './db';
import { parseDeckFile } from '@/domain/io/deckFile';

import { exportDeck, runImport } from './importExport';

let n = 0;
const holder = { db: new AppDatabase('unused') };

beforeEach(async () => {
  holder.db = new AppDatabase(`ie-${n++}`);
  await holder.db.open();
});

const text = JSON.stringify({
  format: 'karteikarten-deck',
  version: 1,
  deck: { name: 'Finance', mode: 'terms', targetDate: '2027-02-10' },
  cards: [
    { term: 'NPV', explanation: 'Kapitalwert', progress: { stage: 'write', dueAt: '2026-12-01T00:00:00.000Z', writeCorrect: 2 } },
    { term: 'Liquidität', explanation: 'Zahlungsfähigkeit' },
  ],
});

describe('runImport / exportDeck', () => {
  it('legt neuen Stapel an, übernimmt optional Fortschritt, exportiert wieder', async () => {
    const r = parseDeckFile(text);
    if (!r.ok) throw new Error(r.error);
    const res = await runImport(r.file, { target: { kind: 'new', name: 'Finance WS26' }, duplicates: 'skip', takeProgress: true }, holder.db);
    expect(res).toMatchObject({ created: 2, updated: 0, skipped: 0 });

    const db = holder.db;
    const deck = await db.decks.get(res.deckId);
    expect(deck).toMatchObject({ name: 'Finance WS26', mode: 'terms', targetDate: '2027-02-10' });
    const progress = await db.progress.where('deckId').equals(res.deckId).toArray();
    expect(progress.map((p) => p.stage).sort()).toEqual(['new', 'write']);

    // Gleiche Datei nochmal in denselben Stapel: alles Duplikate
    const again = await runImport(r.file, { target: { kind: 'existing', deckId: res.deckId }, duplicates: 'skip', takeProgress: false }, holder.db);
    expect(again).toMatchObject({ created: 0, skipped: 2 });

    // Export und Re-Import mit „aktualisieren“ ändert Inhalt per ID
    const file = await exportDeck(res.deckId, true, '0.1.0', holder.db);
    expect(file.name).toBe('finance-ws26.json');
    const exported = JSON.parse(await file.text());
    exported.cards[0].explanation = 'Kapitalwert (neu)';
    const r2 = parseDeckFile(JSON.stringify(exported));
    if (!r2.ok) throw new Error(r2.error);
    const upd = await runImport(r2.file, { target: { kind: 'existing', deckId: res.deckId }, duplicates: 'update', takeProgress: false }, holder.db);
    expect(upd).toMatchObject({ created: 0, updated: 2 });
    const cards = await db.cards.where('deckId').equals(res.deckId).toArray();
    expect(cards.find((c) => c.kind === 'term' && c.term === 'NPV')).toMatchObject({ explanation: 'Kapitalwert (neu)' });
    expect(await db.cards.count()).toBe(2);
  });

  it('lehnt Import in einen Stapel des anderen Modus ab (und schreibt nichts)', async () => {
    const db = holder.db;
    await db.decks.add({ id: 'v', mode: 'vocab', name: 'Vok', newPerDay: 15, sortIndex: 0, createdAt: '', updatedAt: '' });
    const r = parseDeckFile(text);
    if (!r.ok) throw new Error(r.error);
    await expect(
      runImport(r.file, { target: { kind: 'existing', deckId: 'v' }, duplicates: 'skip', takeProgress: false }, db),
    ).rejects.toThrow('Modus');
    expect(await db.cards.count()).toBe(0);
  });
});
