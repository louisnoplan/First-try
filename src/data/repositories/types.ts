import type { Card, CardProgress, Deck, Mode } from '@/domain/types';

/**
 * Repository-Interfaces: Die UI spricht nur mit diesen Schnittstellen,
 * nie direkt mit der Datenbank. Für Login + Sync kann später eine
 * Implementierung ergänzt werden, ohne die UI anzufassen.
 */

export type NewDeck = Pick<Deck, 'mode' | 'name'> &
  Partial<Pick<Deck, 'description' | 'targetDate' | 'newPerDay' | 'color' | 'language'>>;

export type DeckPatch = Partial<
  Pick<Deck, 'name' | 'description' | 'targetDate' | 'newPerDay' | 'color' | 'sortIndex' | 'language'>
>;

export interface DeckRepository {
  list(mode?: Mode): Promise<Deck[]>;
  get(id: string): Promise<Deck | undefined>;
  create(input: NewDeck): Promise<Deck>;
  update(id: string, patch: DeckPatch): Promise<Deck>;
  /** Weiches Löschen des Stapels samt Karten. */
  remove(id: string): Promise<void>;
  /** Macht ein weiches Löschen rückgängig (für „Rückgängig“-Snackbar). */
  restore(id: string): Promise<void>;
}

type CardContent<C extends Card> = Omit<C, 'id' | 'createdAt' | 'updatedAt' | 'deletedAt' | 'ownerId'>;
export type NewCard =
  | CardContent<Extract<Card, { kind: 'vocab' }>>
  | CardContent<Extract<Card, { kind: 'term' }>>
  | CardContent<Extract<Card, { kind: 'grammar' }>>;

export interface CardRepository {
  listByDeck(deckId: string): Promise<Card[]>;
  get(id: string): Promise<Card | undefined>;
  /** Legt Karten an (inkl. Lernstand „neu“). */
  createMany(inputs: NewCard[]): Promise<Card[]>;
  update(id: string, patch: Partial<NewCard>): Promise<Card>;
  remove(id: string): Promise<void>;
  restore(id: string): Promise<void>;
  countByDeck(deckId: string): Promise<number>;
}

export interface ProgressRepository {
  get(cardId: string): Promise<CardProgress | undefined>;
  listByDeck(deckId: string): Promise<CardProgress[]>;
  put(progress: CardProgress): Promise<void>;
}

export interface SettingsRepository {
  get<T>(key: string, fallback: T): Promise<T>;
  set<T>(key: string, value: T): Promise<void>;
}
