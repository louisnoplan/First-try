import { beforeEach, describe, expect, it } from 'vitest';
import { AppDatabase } from './db';
import { createCardRepository, createDeckRepository, createSettingsRepository } from './repositories/dexie';
import { BackupError, createBackup, parseBackup, restoreBackup } from './backup';

let n = 0;
const fresh = async () => {
  const db = new AppDatabase(`backup-${n++}`);
  await db.open();
  return db;
};

let source: AppDatabase;
beforeEach(async () => {
  source = await fresh();
  const deck = await createDeckRepository(source).create({ mode: 'vocab', name: 'Business' });
  await createCardRepository(source).createMany([
    { kind: 'vocab', deckId: deck.id, en: ['contract'], de: ['Vertrag'] },
    { kind: 'vocab', deckId: deck.id, en: ['invoice'], de: ['Rechnung'] },
  ]);
  const settings = createSettingsRepository(source);
  await settings.set('sessionSize', 30);
  await settings.set('accessCode', 'geheim');
  await source.reviewLog.add({ id: 'l1', cardId: 'x', deckId: deck.id, mode: 'vocab', at: '2026-12-15T10:00:00Z', stage: 'mc', questionType: 'mc', score: 10, correct: true, durationMs: 1, graded: 'local' });
});

describe('Sicherung', () => {
  it('enthält alles außer gerätegebundenen Einstellungen', async () => {
    const b = await createBackup(source);
    expect(b.data.cards).toHaveLength(2);
    expect(b.data.progress).toHaveLength(2);
    expect(b.data.settings.map((s) => (s as { key: string }).key)).toEqual(['sessionSize']);
    const { summary } = parseBackup(JSON.stringify(b));
    expect(summary).toMatchObject({ decks: 1, cards: 2, answers: 1 });
  });

  it('stellt auf einem anderen Gerät wieder her und behält dessen Zugangscode', async () => {
    const target = await fresh();
    await createDeckRepository(target).create({ mode: 'terms', name: 'Alt' });
    await createSettingsRepository(target).set('accessCode', 'anderer-code');
    const { backup } = parseBackup(JSON.stringify(await createBackup(source)));
    await restoreBackup(backup, target);
    expect((await target.decks.toArray()).map((d) => d.name)).toEqual(['Business']);
    expect(await target.cards.count()).toBe(2);
    expect(await target.reviewLog.count()).toBe(1);
    const settings = createSettingsRepository(target);
    expect(await settings.get('accessCode', '')).toBe('anderer-code');
    expect(await settings.get('sessionSize', 20)).toBe(30);
  });

  it('erkennt falsche Dateien', () => {
    expect(() => parseBackup('kein json')).toThrow(BackupError);
    expect(() => parseBackup(JSON.stringify({ format: 'karteikarten-deck' }))).toThrow(/einzelner Stapel/);
    expect(() => parseBackup(JSON.stringify({ format: 'karteikarten-backup', version: 1, data: { decks: [] } }))).toThrow(/unvollständig/);
    expect(() => parseBackup(JSON.stringify({ format: 'karteikarten-backup', version: 99, data: {} }))).toThrow(/neueren/);
  });
});
