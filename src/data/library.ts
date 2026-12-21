/**
 * Grammatik-Bibliothek in der App: Katalog und Kapitel vom Server laden und
 * als schreibgeschützte Grammatik-Stapel lokal speichern (offline nutzbar).
 *
 * - Jedes Kapitel ist ein Stapel mit `libraryId`/`libraryVersion`.
 * - Jedes Thema hat eine feste `libraryTopicId`; darüber bleibt der Lernstand bei Updates erhalten.
 * - Weggefallene Themen werden als `obsolete` markiert und behalten, bis man sie löscht.
 * - Vokabel-Pakete (Katalog-mode „vocab“, z. B. Irregular Verbs) werden genauso zu
 *   schreibgeschützten Vokabel-Stapeln; jede Karte hat eine feste `libraryCardId`.
 */
import { db as defaultDb, type AppDatabase } from './db';
import { getAppSetting } from './appSettings';
import { DEFAULT_NEW_PER_DAY } from './repositories/dexie';
import { AiRequestError, callAi } from '@/lib/aiClient';
import { newId } from '@/lib/ids';
import { initialProgress } from '@/domain/progress';
import type { Card, Deck, GrammarCard, Mode, VocabCard } from '@/domain/types';
import {
  LIBRARY_LANGUAGE,
  catalogResponseSchema,
  libraryChapterSchema,
  libraryVocabChapterSchema,
  type CatalogChapter,
  type LibraryChapter,
  type LibraryTopic,
  type LibraryVocabChapter,
} from '@/domain/library/chapter';

export class LibraryError extends Error {}

/** Mit Gast-Code (Server: 403) – freundlicher Hinweis statt Fehler */
export const GUEST_HINT = 'Neue Kapitel gibt es nur mit dem Hauptcode. Bereits geladene Kapitel kannst du weiter lernen.';
export const isLibraryForbidden = (e: unknown): boolean => e instanceof AiRequestError && e.kind === 'forbidden';

/** Fehlermeldung für die Oberfläche */
export function libraryErrorMessage(e: unknown): string {
  if (e instanceof AiRequestError) {
    if (e.kind === 'offline' || e.kind === 'timeout') return 'Keine Verbindung – bereits geladene Kapitel funktionieren weiter.';
    if (e.kind === 'no-code') return 'Für die Grammatik brauchst du einen Zugangscode (Einstellungen → KI).';
    if (e.kind === 'forbidden') return GUEST_HINT;
    return e.message;
  }
  return e instanceof Error ? e.message : 'Laden fehlgeschlagen.';
}

export async function fetchCatalog(accessCode?: string): Promise<CatalogChapter[]> {
  const code = accessCode ?? (await getAppSetting('accessCode'));
  const raw = await callAi<unknown>('/api/grammar/catalog', code, undefined, 15_000);
  const parsed = catalogResponseSchema.safeParse(raw);
  if (!parsed.success) throw new LibraryError('Der Katalog vom Server ist ungültig.');
  return parsed.data.chapters;
}

async function fetchRaw(id: string, accessCode?: string): Promise<unknown> {
  const code = accessCode ?? (await getAppSetting('accessCode'));
  return callAi<unknown>(`/api/grammar/chapter?id=${encodeURIComponent(id)}`, code, undefined, 30_000);
}

export async function fetchChapter(id: string, accessCode?: string): Promise<LibraryChapter> {
  const parsed = libraryChapterSchema.safeParse(await fetchRaw(id, accessCode));
  if (!parsed.success || parsed.data.id !== id) throw new LibraryError('Das Kapitel vom Server ist ungültig.');
  return parsed.data;
}

export async function fetchVocabChapter(id: string, accessCode?: string): Promise<LibraryVocabChapter> {
  const parsed = libraryVocabChapterSchema.safeParse(await fetchRaw(id, accessCode));
  if (!parsed.success || parsed.data.id !== id) throw new LibraryError('Das Vokabel-Paket vom Server ist ungültig.');
  return parsed.data;
}

/** Geladene Kapitel (aktive Stapel) nach Kapitel-id */
export async function libraryDecks(db: AppDatabase = defaultDb): Promise<Map<string, Deck>> {
  const decks = await db.decks.where('libraryId').above('').toArray();
  return new Map(decks.filter((d) => !d.deletedAt && d.libraryId).map((d) => [d.libraryId!, d]));
}

export const isLibraryDeck = (d: Pick<Deck, 'libraryId'> | undefined): boolean => !!d?.libraryId;
export const isLibraryCard = (c: Card | undefined): boolean =>
  (c?.kind === 'grammar' && !!c.libraryTopicId) || (c?.kind === 'vocab' && !!c.libraryCardId);

/** Inhalt eines Themas als Kartenfelder (ohne Bibliotheks-Hilfsfelder) */
function topicContent(t: LibraryTopic): Omit<GrammarCard, 'id' | 'deckId' | 'createdAt' | 'updatedAt' | 'kind'> {
  const { id, minimumExceptions, progress, ...content } = t;
  void minimumExceptions;
  void progress;
  return { ...content, libraryTopicId: id };
}

export interface InstallResult {
  deckId: string;
  added: number;
  updated: number;
  /** Neu als veraltet markierte Themen */
  obsolete: number;
}

/**
 * Speichert ein Kapitel (neu oder als Update) in einer Transaktion.
 * Bestehende Themen behalten id und Lernstand; weggefallene werden „veraltet“.
 */
export async function installChapter(
  chapter: LibraryChapter,
  place: Pick<CatalogChapter, 'section' | 'order'>,
  db: AppDatabase = defaultDb,
  now = new Date(),
): Promise<InstallResult> {
  const at = (i: number) => new Date(now.getTime() + i).toISOString(); // stabile Reihenfolge nach createdAt
  const iso = now.toISOString();
  return db.transaction('rw', db.decks, db.cards, db.progress, async () => {
    const { deck, existing } = await putLibraryDeck(db, 'grammar', chapter, place, iso);

    const old = existing ? (await db.cards.where('deckId').equals(deck.id).toArray()).filter((c) => !c.deletedAt) : [];
    const byTopic = new Map(old.filter((c): c is GrammarCard => c.kind === 'grammar' && !!c.libraryTopicId).map((c) => [c.libraryTopicId!, c]));
    const result: InstallResult = { deckId: deck.id, added: 0, updated: 0, obsolete: 0 };
    const seen = new Set<string>();

    for (const [i, topic] of chapter.topics.entries()) {
      seen.add(topic.id);
      const prev = byTopic.get(topic.id);
      const card: GrammarCard = {
        kind: 'grammar',
        id: prev?.id ?? newId(),
        deckId: deck.id,
        createdAt: prev?.createdAt ?? at(i),
        updatedAt: iso,
        ...topicContent(topic),
        libraryOrder: i,
      };
      await db.cards.put(card);
      if (prev) result.updated++;
      else {
        await db.progress.put(initialProgress(card.id, deck.id, iso));
        result.added++;
      }
    }
    for (const c of byTopic.values()) {
      if (seen.has(c.libraryTopicId!) || c.obsolete) continue;
      const marked: GrammarCard = { ...c, obsolete: true, updatedAt: iso };
      await db.cards.put(marked);
      result.obsolete++;
    }
    return result;
  });
}

/** Stapel eines Kapitels/Pakets anlegen oder (bei Update) Name, Version und Platz aktualisieren */
async function putLibraryDeck(
  db: AppDatabase,
  mode: Mode,
  chapter: Pick<LibraryChapter, 'id' | 'title' | 'version'>,
  place: Pick<CatalogChapter, 'section' | 'order'>,
  iso: string,
): Promise<{ deck: Deck; existing?: Deck }> {
  const existing = (await db.decks.where('libraryId').equals(chapter.id).toArray()).find((d) => !d.deletedAt);
  if (existing && existing.mode !== mode) throw new LibraryError('Dieses Paket passt nicht zum gespeicherten Stapel.');
  const deck: Deck = existing
    ? { ...existing, name: chapter.title, libraryVersion: chapter.version, librarySection: place.section, libraryOrder: place.order, updatedAt: iso }
    : {
        id: newId(),
        mode,
        name: chapter.title,
        language: LIBRARY_LANGUAGE,
        newPerDay: DEFAULT_NEW_PER_DAY,
        sortIndex: place.order,
        libraryId: chapter.id,
        libraryVersion: chapter.version,
        librarySection: place.section,
        libraryOrder: place.order,
        createdAt: iso,
        updatedAt: iso,
      };
  await db.decks.put(deck);
  return { deck, existing };
}

/**
 * Speichert ein Vokabel-Paket (neu oder als Update) in einer Transaktion.
 * Bestehende Karten behalten id und Lernstand; weggefallene werden „veraltet“.
 */
export async function installVocabChapter(
  chapter: LibraryVocabChapter,
  place: Pick<CatalogChapter, 'section' | 'order'>,
  db: AppDatabase = defaultDb,
  now = new Date(),
): Promise<InstallResult> {
  const at = (i: number) => new Date(now.getTime() + i).toISOString();
  const iso = now.toISOString();
  return db.transaction('rw', db.decks, db.cards, db.progress, async () => {
    const { deck, existing } = await putLibraryDeck(db, 'vocab', chapter, place, iso);
    const old = existing ? (await db.cards.where('deckId').equals(deck.id).toArray()).filter((c) => !c.deletedAt) : [];
    const byId = new Map(old.filter((c): c is VocabCard => c.kind === 'vocab' && !!c.libraryCardId).map((c) => [c.libraryCardId!, c]));
    const result: InstallResult = { deckId: deck.id, added: 0, updated: 0, obsolete: 0 };
    const seen = new Set<string>();

    for (const [i, item] of chapter.cards.entries()) {
      seen.add(item.id);
      const prev = byId.get(item.id);
      const card: VocabCard = {
        kind: 'vocab',
        id: prev?.id ?? newId(),
        deckId: deck.id,
        createdAt: prev?.createdAt ?? at(i),
        updatedAt: iso,
        en: item.en,
        de: item.de,
        ...(item.note ? { note: item.note } : {}),
        ...(item.tags ? { tags: item.tags } : {}),
        libraryCardId: item.id,
        libraryOrder: i,
      };
      await db.cards.put(card);
      if (prev) result.updated++;
      else {
        await db.progress.put(initialProgress(card.id, deck.id, iso));
        result.added++;
      }
    }
    for (const c of byId.values()) {
      if (seen.has(c.libraryCardId!) || c.obsolete) continue;
      const marked: VocabCard = { ...c, obsolete: true, updatedAt: iso };
      await db.cards.put(marked);
      result.obsolete++;
    }
    return result;
  });
}

/** Kapitel, das gerade geladen wird (verhindert doppeltes Laden) */
const inFlight = new Map<string, Promise<InstallResult>>();

/** Lädt ein Kapitel vom Server und speichert es. Läuft es schon, wird auf denselben Vorgang gewartet. */
export function downloadChapter(entry: CatalogChapter, db: AppDatabase = defaultDb): Promise<InstallResult> {
  const running = inFlight.get(entry.id);
  if (running) return running;
  const task = (async () => {
    if (entry.mode === 'vocab') return installVocabChapter(await fetchVocabChapter(entry.id), entry, db);
    return installChapter(await fetchChapter(entry.id), entry, db);
  })().finally(() => inFlight.delete(entry.id));
  inFlight.set(entry.id, task);
  return task;
}

export type ChapterState = 'missing' | 'loaded' | 'update';

export function chapterState(entry: Pick<CatalogChapter, 'id' | 'version'>, loaded: Map<string, Deck>): ChapterState {
  const deck = loaded.get(entry.id);
  if (!deck) return 'missing';
  return (deck.libraryVersion ?? 0) < entry.version ? 'update' : 'loaded';
}

/**
 * Lädt alle fehlenden bzw. veralteten Kapitel nacheinander. Fertige Kapitel bleiben
 * gespeichert, auch wenn später eines fehlschlägt oder abgebrochen wird.
 */
export async function downloadAll(
  entries: CatalogChapter[],
  onProgress: (done: number, total: number) => void,
  signal?: AbortSignal,
  db: AppDatabase = defaultDb,
): Promise<{ done: number; failed: string[] }> {
  const loaded = await libraryDecks(db);
  const todo = entries.filter((e) => e.mode === 'grammar' && chapterState(e, loaded) !== 'loaded');
  const failed: string[] = [];
  let done = 0;
  onProgress(0, todo.length);
  for (const entry of todo) {
    if (signal?.aborted) break;
    try {
      await downloadChapter(entry, db);
      done++;
    } catch (e) {
      failed.push(entry.title);
      // Ohne Verbindung oder Code bringt es nichts, weiterzumachen
      if (e instanceof AiRequestError && ['offline', 'timeout', 'no-code', 'unauthorized', 'forbidden'].includes(e.kind)) break;
    }
    onProgress(done + failed.length, todo.length);
  }
  return { done, failed };
}
