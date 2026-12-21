import Dexie, { type EntityTable } from 'dexie';
import type {
  Card,
  CardProgress,
  ChatMessage,
  ChatThread,
  Deck,
  PendingGrading,
  ReviewLog,
  SettingEntry,
} from '@/domain/types';

/**
 * Lokale Datenbank (IndexedDB).
 *
 * Schema-Änderungen immer als neue `version(n)` mit Upgrade-Funktion anhängen,
 * niemals bestehende Versionen verändern.
 */
export class AppDatabase extends Dexie {
  decks!: EntityTable<Deck, 'id'>;
  cards!: EntityTable<Card, 'id'>;
  progress!: EntityTable<CardProgress, 'cardId'>;
  reviewLog!: EntityTable<ReviewLog, 'id'>;
  pendingGradings!: EntityTable<PendingGrading, 'id'>;
  settings!: EntityTable<SettingEntry, 'key'>;
  chatThreads!: EntityTable<ChatThread, 'id'>;
  chatMessages!: EntityTable<ChatMessage, 'id'>;

  constructor(name = 'karteikarten') {
    super(name);
    this.version(1).stores({
      decks: 'id, mode, updatedAt, deletedAt',
      cards: 'id, deckId, kind, updatedAt, deletedAt',
      progress: 'cardId, deckId, [deckId+stage], dueAt, updatedAt',
      reviewLog: 'id, cardId, deckId, at, [deckId+at]',
      pendingGradings: 'id, cardId, createdAt',
      settings: 'key',
      chatThreads: 'id, updatedAt',
      chatMessages: 'id, threadId, [threadId+createdAt]',
    });
    // Sprachen: bestehende Vokabel-Stapel gehören zu Englisch
    this.version(2)
      .stores({})
      .upgrade((tx) =>
        tx
          .table('decks')
          .toCollection()
          .modify((d: Deck) => {
            if (d.mode === 'vocab' && !d.language) d.language = 'Englisch';
          }),
      );
    // Grammatik-Bibliothek: Stapel per Kapitel-id finden (neue Felder an Stapel/Themen sind optional)
    this.version(3).stores({ decks: 'id, mode, updatedAt, deletedAt, libraryId' });
  }
}

export const db = new AppDatabase();

/** Bittet den Browser, die Daten nicht automatisch zu löschen. */
export async function requestPersistentStorage(): Promise<boolean> {
  if (!navigator.storage?.persist) return false;
  if (await navigator.storage.persisted()) return true;
  return navigator.storage.persist();
}
