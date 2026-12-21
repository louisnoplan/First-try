import { beforeEach, describe, expect, it } from 'vitest';
import { AppDatabase } from './db';
import { chapterState, installChapter, installVocabChapter, isLibraryCard, libraryDecks } from './library';
import { createCardRepository, createDeckRepository } from './repositories/dexie';
import { libraryChapterSchema, libraryVocabChapterSchema, type LibraryChapter } from '@/domain/library/chapter';
import type { GrammarCard, VocabCard } from '@/domain/types';

let db: AppDatabase;
let n = 0;
beforeEach(async () => {
  db = new AppDatabase(`library-${n++}`);
  await db.open();
});

const topic = (id: string, name: string) => ({
  id,
  learnType: 'form',
  name,
  use: `use of ${name}`,
  form: 'form',
  gaps: [{ sentence: 'She ___ here.', answer: 'works', options: ['work'] }],
});
const chapter = (version: number, topics: ReturnType<typeof topic>[]): LibraryChapter =>
  libraryChapterSchema.parse({ format: 'explain-it-grammar-library', id: 'present-tenses', version, title: 'Present Tenses', language: 'Englisch', topics });
const place = { section: 'course' as const, order: 6 };
const cardsOf = async (deckId: string) => (await db.cards.where('deckId').equals(deckId).toArray()) as GrammarCard[];

describe('Grammatik-Bibliothek: Kapitel speichern', () => {
  it('legt einen schreibgeschützten Stapel mit festen Themen-ids an', async () => {
    const r = await installChapter(chapter(1, [topic('simple', 'Present Simple'), topic('progressive', 'Present Progressive')]), place, db);
    expect(r).toMatchObject({ added: 2, updated: 0, obsolete: 0 });
    const deck = (await libraryDecks(db)).get('present-tenses')!;
    expect(deck).toMatchObject({ mode: 'grammar', language: 'Englisch', libraryVersion: 1, librarySection: 'course', libraryOrder: 6 });
    const cards = await createCardRepository(db).listByDeck(deck.id);
    expect(cards.map((c) => (c as GrammarCard).libraryTopicId)).toEqual(['simple', 'progressive']);
    expect(await db.progress.where('deckId').equals(deck.id).count()).toBe(2);

    const repo = createCardRepository(db);
    await expect(repo.update(cards[0]!.id, { name: 'x' })).rejects.toThrow(/schreibgeschützt/);
    await expect(repo.remove(cards[0]!.id)).rejects.toThrow(/schreibgeschützt/);
    await expect(repo.createMany([{ kind: 'grammar', deckId: deck.id, name: 'Eigenes', use: 'u', form: 'f' }])).rejects.toThrow(/nicht mehr anlegen/);
    await expect(repo.createMany([{ kind: 'term', deckId: deck.id, term: 'x', explanation: 'y' }])).rejects.toThrow(/schreibgeschützt/);
  });

  it('Update behält Lernstand, markiert weggefallene Themen als veraltet und holt sie bei Rückkehr zurück', async () => {
    const { deckId } = await installChapter(chapter(1, [topic('simple', 'Present Simple'), topic('progressive', 'Present Progressive')]), place, db);
    const [simple] = await cardsOf(deckId);
    await db.progress.update(simple!.id, { stage: 'review', reps: 3 });

    const r = await installChapter(chapter(2, [topic('simple', 'Present Simple (neu)'), topic('state', 'State Verbs')]), place, db);
    expect(r).toMatchObject({ deckId, added: 1, updated: 1, obsolete: 1 });
    expect(chapterState({ id: 'present-tenses', version: 2 }, await libraryDecks(db))).toBe('loaded');
    expect(chapterState({ id: 'present-tenses', version: 3 }, await libraryDecks(db))).toBe('update');

    const after = await cardsOf(deckId);
    const s = after.find((c) => c.libraryTopicId === 'simple')!;
    expect(s.id).toBe(simple!.id);
    expect(s.name).toBe('Present Simple (neu)');
    expect((await db.progress.get(s.id))!).toMatchObject({ stage: 'review', reps: 3 });
    const old = after.find((c) => c.libraryTopicId === 'progressive')!;
    expect(old.obsolete).toBe(true);
    expect(await db.progress.get(old.id)).toBeDefined();

    // Veraltete Themen lassen sich löschen
    await createCardRepository(db).remove(old.id);
    expect((await db.cards.get(old.id))!.deletedAt).toBeDefined();

    // Kommt ein Thema zurück, ist es nicht mehr veraltet
    const { deckId: d2 } = await installChapter(chapter(3, [topic('simple', 'Present Simple'), topic('state', 'State Verbs')]), place, db);
    expect((await cardsOf(d2)).filter((c) => !c.deletedAt).every((c) => !c.obsolete)).toBe(true);
  });

  it('nach dem Entfernen wird das Kapitel neu angelegt', async () => {
    const { deckId } = await installChapter(chapter(1, [topic('simple', 'Present Simple')]), place, db);
    await createDeckRepository(db).remove(deckId);
    expect((await libraryDecks(db)).size).toBe(0);
    const again = await installChapter(chapter(1, [topic('simple', 'Present Simple')]), place, db);
    expect(again.deckId).not.toBe(deckId);
    expect(again.added).toBe(1);
  });
});

describe('Grammatik-Bibliothek: Export, Import, Sicherung', () => {
  it('Kapitel lassen sich nicht exportieren und nicht beschreiben; Sicherung enthält sie', async () => {
    const { exportDeck, runImport } = await import('./importExport');
    const { createBackup, restoreBackup } = await import('./backup');
    const { deckId } = await installChapter(chapter(1, [topic('simple', 'Present Simple')]), place, db);
    await expect(exportDeck(deckId, false, '0', db)).rejects.toThrow(/nicht exportieren/);
    const file = { deck: { name: 'x', mode: 'grammar' as const }, cards: [], errors: [], hasProgress: false } as never;
    await expect(runImport(file, { target: { kind: 'existing', deckId }, duplicates: 'skip', takeProgress: false } as never, db)).rejects.toThrow(/nichts importieren/);

    const backup = await createBackup(db);
    const other = new AppDatabase(`library-restore-${n++}`);
    await other.open();
    await restoreBackup(backup, other);
    const restored = (await libraryDecks(other)).get('present-tenses')!;
    expect(restored.libraryVersion).toBe(1);
    expect(((await other.cards.where('deckId').equals(restored.id).toArray()) as GrammarCard[])[0]!.libraryTopicId).toBe('simple');
  });
});

describe('Gast-Code ohne Freigabe (403)', () => {
  it('freundlicher Hinweis statt Fehler, „Alle laden“ bricht ab', async () => {
    const { AiRequestError } = await import('@/lib/aiClient');
    const { libraryErrorMessage, isLibraryForbidden, GUEST_HINT } = await import('./library');
    const e = new AiRequestError('forbidden', 'Die Grammatik-Bibliothek ist nur mit dem Hauptcode verfügbar.');
    expect(isLibraryForbidden(e)).toBe(true);
    expect(libraryErrorMessage(e)).toBe(GUEST_HINT);
    expect(GUEST_HINT).toMatch(/Bereits geladene Kapitel/);
  });
});

describe('Vokabel-Pakete der Bibliothek (Irregular Verbs)', () => {
  const vocabPack = (version: number, cards: { id: string; en: string[]; de: string[]; note?: string }[]) =>
    libraryVocabChapterSchema.parse({ format: 'explain-it-vocab-library', id: 'irregular-verbs', version, title: 'Irregular Verbs', language: 'Englisch', cards });
  const go = { id: 'go', en: ['go - went - gone'], de: ['gehen'] };
  const get = { id: 'get', en: ['get - got - got', 'get - got - gotten'], de: ['bekommen', 'werden'], note: 'AmE: gotten' };
  const vplace = { section: 'course' as const, order: 18 };
  const vocabOf = async (deckId: string) => (await db.cards.where('deckId').equals(deckId).toArray()) as VocabCard[];

  it('legt einen schreibgeschützten Vokabel-Stapel unter Englisch an', async () => {
    const r = await installVocabChapter(vocabPack(1, [go, get]), vplace, db);
    expect(r).toMatchObject({ added: 2, updated: 0, obsolete: 0 });
    const deck = (await libraryDecks(db)).get('irregular-verbs')!;
    expect(deck).toMatchObject({ mode: 'vocab', language: 'Englisch', libraryVersion: 1 });
    const cards = await vocabOf(deck.id);
    expect(cards.map((c) => c.libraryCardId)).toEqual(['go', 'get']);
    expect(cards[1]).toMatchObject({ en: ['get - got - got', 'get - got - gotten'], de: ['bekommen', 'werden'], note: 'AmE: gotten' });
    expect(isLibraryCard(cards[0])).toBe(true);

    const repo = createCardRepository(db);
    await expect(repo.update(cards[0]!.id, { de: ['laufen'] })).rejects.toThrow(/schreibgeschützt/);
    await expect(repo.remove(cards[0]!.id)).rejects.toThrow(/schreibgeschützt/);
    await expect(repo.createMany([{ kind: 'vocab', deckId: deck.id, en: ['x'], de: ['y'] }])).rejects.toThrow(/schreibgeschützt/);

    const { exportDeck } = await import('./importExport');
    await expect(exportDeck(deck.id, false, '0', db)).rejects.toThrow(/nicht exportieren/);
  });

  it('Update behält Lernstand; weggefallene Karten werden veraltet und nicht neu eingeführt', async () => {
    const { deckId } = await installVocabChapter(vocabPack(1, [go, get]), vplace, db);
    const [goCard] = await vocabOf(deckId);
    await db.progress.update(goCard!.id, { stage: 'review', reps: 4 });

    const r = await installVocabChapter(vocabPack(2, [{ ...go, de: ['gehen', 'fahren'] }, { id: 'see', en: ['see - saw - seen'], de: ['sehen'] }]), vplace, db);
    expect(r).toMatchObject({ deckId, added: 1, updated: 1, obsolete: 1 });
    const after = await vocabOf(deckId);
    const g = after.find((c) => c.libraryCardId === 'go')!;
    expect(g.id).toBe(goCard!.id);
    expect(g.de).toEqual(['gehen', 'fahren']);
    expect(await db.progress.get(g.id)).toMatchObject({ stage: 'review', reps: 4 });
    const old = after.find((c) => c.libraryCardId === 'get')!;
    expect(old.obsolete).toBe(true);
    await createCardRepository(db).remove(old.id);
    expect((await db.cards.get(old.id))!.deletedAt).toBeDefined();
  });

  it('Grammatik- und Vokabel-Paket mit derselben id passen nicht zusammen', async () => {
    await installVocabChapter(vocabPack(1, [go]), vplace, db);
    const clash = libraryChapterSchema.parse({ format: 'explain-it-grammar-library', id: 'irregular-verbs', version: 1, title: 'X', language: 'Englisch', topics: [topic('t', 'T')] });
    await expect(installChapter(clash, vplace, db)).rejects.toThrow(/passt nicht/);
  });
});
