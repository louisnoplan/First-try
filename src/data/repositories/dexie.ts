import type { AppDatabase } from '../db';
import type {
  CardRepository,
  DeckPatch,
  DeckRepository,
  NewCard,
  NewDeck,
  ProgressRepository,
  SettingsRepository,
} from './types';
import type { Card, CardProgress, Deck, Mode } from '@/domain/types';
import { initialProgress } from '@/domain/progress';
import { deckLanguage } from '@/domain/languages';
import { newId, nowIso } from '@/lib/ids';

const active = <T extends { deletedAt?: string }>(x: T | undefined): x is T => !!x && !x.deletedAt;

export const DEFAULT_NEW_PER_DAY = 15;

const READ_ONLY = 'Inhalte aus der Bibliothek sind schreibgeschützt.';
/** Thema/Karte aus der Bibliothek (Grammatik-Kapitel oder Vokabel-Paket) */
const fromLibrary = (c: Card): boolean => (c.kind === 'grammar' && !!c.libraryTopicId) || (c.kind === 'vocab' && !!c.libraryCardId);
/** Eigene Grammatik gibt es nicht mehr – sie kommt aus der Bibliothek (Englisch → Grammatik). */
export const OWN_GRAMMAR = 'Eigene Grammatik lässt sich nicht mehr anlegen. Die englische Grammatik lädst du unter Englisch → Grammatik.';

export function createDeckRepository(db: AppDatabase): DeckRepository {
  return {
    async list(mode?: Mode) {
      const all = mode ? await db.decks.where('mode').equals(mode).toArray() : await db.decks.toArray();
      return all.filter(active).sort((a, b) => a.sortIndex - b.sortIndex || a.name.localeCompare(b.name, 'de'));
    },

    async get(id) {
      const deck = await db.decks.get(id);
      return active(deck) ? deck : undefined;
    },

    async create(input: NewDeck) {
      const name = input.name.trim();
      if (!name) throw new Error('Der Stapel braucht einen Namen.');
      if (input.mode === 'grammar') throw new Error(OWN_GRAMMAR);
      const now = nowIso();
      const count = await db.decks.where('mode').equals(input.mode).count();
      const deck: Deck = {
        id: newId(),
        mode: input.mode,
        name,
        ...(input.mode !== 'terms' && { language: deckLanguage(input) }),
        description: input.description?.trim() || undefined,
        targetDate: input.targetDate || undefined,
        newPerDay: input.newPerDay ?? DEFAULT_NEW_PER_DAY,
        color: input.color,
        sortIndex: count,
        createdAt: now,
        updatedAt: now,
      };
      await db.decks.add(deck);
      return deck;
    },

    async update(id, patch: DeckPatch) {
      const deck = await db.decks.get(id);
      if (!active(deck)) throw new Error('Stapel nicht gefunden.');
      if (patch.name !== undefined && !patch.name.trim()) throw new Error('Der Stapel braucht einen Namen.');
      const updated: Deck = {
        ...deck,
        ...patch,
        name: patch.name?.trim() ?? deck.name,
        updatedAt: nowIso(),
      };
      await db.decks.put(updated);
      return updated;
    },

    async remove(id) {
      const now = nowIso();
      await db.transaction('rw', db.decks, db.cards, async () => {
        await db.decks.update(id, { deletedAt: now, updatedAt: now });
        // Karten mit demselben Zeitstempel markieren, damit „Rückgängig“ genau diese wiederherstellt
        await db.cards
          .where('deckId')
          .equals(id)
          .filter((c) => !c.deletedAt)
          .modify({ deletedAt: now, updatedAt: now });
      });
    },

    async restore(id) {
      await db.transaction('rw', db.decks, db.cards, async () => {
        const deck = await db.decks.get(id);
        if (!deck?.deletedAt) return;
        const deletedAt = deck.deletedAt;
        const now = nowIso();
        await db.decks.update(id, { deletedAt: undefined, updatedAt: now });
        await db.cards
          .where('deckId')
          .equals(id)
          .filter((c) => c.deletedAt === deletedAt)
          .modify({ deletedAt: undefined, updatedAt: now });
      });
    },
  };
}

function validateCard(input: Partial<NewCard> & { kind: Card['kind'] }): void {
  if (input.kind === 'vocab') {
    const v = input as Partial<Extract<NewCard, { kind: 'vocab' }>>;
    if (v.en !== undefined && !v.en.some((s) => s.trim())) throw new Error('Wort in der Fremdsprache fehlt.');
    // Ohne deutsche Übersetzung nur mit Umschreibung (dann wird „Wort → Umschreibung“ abgefragt)
    if (v.de !== undefined && !v.de.some((s) => s.trim()) && !v.enParaphrase?.trim()) throw new Error('Deutsche Übersetzung oder Umschreibung fehlt.');
  } else if (input.kind === 'grammar') {
    const g = input as Partial<Extract<NewCard, { kind: 'grammar' }>>;
    if (g.name !== undefined && !g.name.trim()) throw new Error('Name des Themas fehlt.');
    if (g.use !== undefined && !g.use.trim()) throw new Error('„Wofür“ fehlt.');
    if (g.form !== undefined && !g.form.trim()) throw new Error('„Bildung“ fehlt.');
  } else {
    const t = input as Partial<Extract<NewCard, { kind: 'term' }>>;
    if (t.term !== undefined && !t.term.trim()) throw new Error('Begriff fehlt.');
    if (t.explanation !== undefined && !t.explanation.trim()) throw new Error('Erklärung fehlt.');
  }
}

export function createCardRepository(db: AppDatabase): CardRepository {
  return {
    async listByDeck(deckId) {
      const cards = await db.cards.where('deckId').equals(deckId).toArray();
      return cards.filter(active).sort((a, b) => a.createdAt.localeCompare(b.createdAt));
    },

    async get(id) {
      const card = await db.cards.get(id);
      return active(card) ? card : undefined;
    },

    async createMany(inputs) {
      const now = nowIso();
      if (inputs.some((i) => i.kind === 'grammar')) throw new Error(OWN_GRAMMAR);
      for (const deckId of new Set(inputs.map((i) => i.deckId))) {
        if ((await db.decks.get(deckId))?.libraryId) throw new Error(READ_ONLY);
      }
      const cards = inputs.map((input) => {
        validateCard(input);
        return { ...input, id: newId(), createdAt: now, updatedAt: now } as Card;
      });
      await db.transaction('rw', db.cards, db.progress, async () => {
        await db.cards.bulkAdd(cards);
        await db.progress.bulkAdd(cards.map((c) => initialProgress(c.id, c.deckId, now)));
      });
      return cards;
    },

    async update(id, patch) {
      const card = await db.cards.get(id);
      if (!active(card)) throw new Error('Karte nicht gefunden.');
      if (fromLibrary(card)) throw new Error(READ_ONLY);
      validateCard({ ...card, ...patch, kind: card.kind } as Partial<NewCard> & { kind: Card['kind'] });
      const updated = { ...card, ...patch, kind: card.kind, id, updatedAt: nowIso() } as Card;
      await db.cards.put(updated);
      return updated;
    },

    async remove(id) {
      const now = nowIso();
      const card = await db.cards.get(id);
      // Bibliotheks-Inhalte nur löschen, wenn sie veraltet sind (sonst das ganze Kapitel entfernen)
      if (card && fromLibrary(card) && !(card.kind !== 'term' && card.obsolete)) throw new Error(READ_ONLY);
      await db.cards.update(id, { deletedAt: now, updatedAt: now });
    },

    async restore(id) {
      await db.cards.update(id, { deletedAt: undefined, updatedAt: nowIso() });
    },

    async countByDeck(deckId) {
      return db.cards
        .where('deckId')
        .equals(deckId)
        .filter((c) => !c.deletedAt)
        .count();
    },
  };
}

export function createProgressRepository(db: AppDatabase): ProgressRepository {
  return {
    get: (cardId) => db.progress.get(cardId),
    listByDeck: (deckId) => db.progress.where('deckId').equals(deckId).toArray(),
    async put(progress: CardProgress) {
      await db.progress.put(progress);
    },
  };
}

export function createSettingsRepository(db: AppDatabase): SettingsRepository {
  return {
    async get<T>(key: string, fallback: T) {
      const entry = await db.settings.get(key);
      return entry === undefined ? fallback : (entry.value as T);
    },
    async set<T>(key: string, value: T) {
      await db.settings.put({ key, value });
    },
  };
}
