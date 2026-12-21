import { beforeEach, describe, expect, it } from 'vitest';
import { AppDatabase } from './db';
import { addLanguage, listLanguages, removeLanguage, renameLanguage } from './languages';
import { createDeckRepository } from './repositories/dexie';

let n = 0;
let db: AppDatabase;
beforeEach(async () => {
  db = new AppDatabase(`lang-${n++}`);
  await db.open();
});

describe('Sprachen', () => {
  it('startet mit Englisch, nimmt neue Sprachen ohne Dubletten auf', async () => {
    expect((await listLanguages(db)).map((l) => l.name)).toEqual(['Englisch']);
    await addLanguage(' Französisch ', db);
    expect(await addLanguage('französisch', db)).toBe('Französisch');
    expect((await listLanguages(db)).map((l) => l.name)).toEqual(['Englisch', 'Französisch']);
    await expect(addLanguage('  ', db)).rejects.toThrow(/Namen/);
  });

  it('zählt Stapel pro Sprache, benennt samt Stapeln um und schützt Sprachen mit Stapeln', async () => {
    const decks = createDeckRepository(db);
    await addLanguage('Spanisch', db);
    const vocab = await decks.create({ name: 'Basis', mode: 'vocab', language: 'Spanisch' });
    // Alter, selbst angelegter Grammatik-Stapel (heute nicht mehr anlegbar)
    await db.decks.add({ id: 'alt', name: 'Zeiten', mode: 'grammar', language: 'spanisch', newPerDay: 10, sortIndex: 0, createdAt: '2026-01-01', updatedAt: '2026-01-01' });
    await decks.create({ name: 'Finance', mode: 'terms' });

    const es = (await listLanguages(db)).find((l) => l.name === 'Spanisch')!;
    expect(es).toMatchObject({ vocabDecks: 1, grammarDecks: 1 });

    await expect(removeLanguage('Spanisch', db)).rejects.toThrow(/Stapel/);
    await renameLanguage('Spanisch', 'Español', db);
    expect((await db.decks.get(vocab.id))!.language).toBe('Español');
    const names = (await listLanguages(db)).map((l) => l.name);
    expect(names).toContain('Español');
    expect(names).not.toContain('Spanisch');

    await addLanguage('Latein', db);
    await removeLanguage('Latein', db);
    expect((await listLanguages(db)).map((l) => l.name)).not.toContain('Latein');
  });
});
