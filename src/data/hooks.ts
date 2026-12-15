import { useLiveQuery } from 'dexie-react-hooks';
import { db } from './db';
import { computeDeckStats, type DeckStats } from '@/domain/deckStats';
import type { Card, CardProgress, Deck, Mode } from '@/domain/types';
import { deckLanguage, sameLanguage } from '@/domain/languages';

export interface DeckSummary {
  deck: Deck;
  stats: DeckStats;
}

async function summarize(decks: Deck[]): Promise<DeckSummary[]> {
  const ids = decks.map((d) => d.id);
  const [cards, progress] = await Promise.all([
    db.cards.where('deckId').anyOf(ids).filter((c) => !c.deletedAt).primaryKeys(),
    db.progress.where('deckId').anyOf(ids).toArray(),
  ]);
  const active = new Set(cards as string[]);
  const now = new Date();
  return decks.map((deck) => ({
    deck,
    stats: computeDeckStats(
      progress.filter((p) => p.deckId === deck.id),
      active,
      now,
    ),
  }));
}

const activeDecks = (list: Deck[]) =>
  list
    .filter((d) => !d.deletedAt)
    .sort((a, b) => a.sortIndex - b.sortIndex || a.name.localeCompare(b.name, 'de'));

/** Stapel eines Modus – bei Vokabeln/Grammatik optional nur einer Sprache */
export async function decksOf(mode: Mode, language?: string): Promise<Deck[]> {
  const list = activeDecks(await db.decks.where('mode').equals(mode).toArray());
  return language === undefined || mode === 'terms' ? list : list.filter((d) => sameLanguage(deckLanguage(d), language));
}

/** Alle Stapel eines Modus inkl. Lernstand – aktualisiert sich automatisch. */
export function useDeckSummaries(mode: Mode, language?: string): DeckSummary[] | undefined {
  return useLiveQuery(async () => summarize(await decksOf(mode, language)), [mode, language]);
}

/** Ein Stapel inkl. Lernstand. `null` = nicht (mehr) vorhanden. */
export function useDeckSummary(id: string | undefined): DeckSummary | null | undefined {
  return useLiveQuery(async () => {
    const deck = id ? await db.decks.get(id) : undefined;
    if (!deck || deck.deletedAt) return null;
    return (await summarize([deck]))[0]!;
  }, [id]);
}

export interface DeckCards {
  cards: Card[];
  progress: Map<string, CardProgress>;
}

/** Aktive Karten eines Stapels (nach Erstellung sortiert) inkl. Lernstand. */
export function useDeckCards(deckId: string | undefined): DeckCards | undefined {
  return useLiveQuery(async () => {
    if (!deckId) return { cards: [], progress: new Map() };
    const [cards, progress] = await Promise.all([
      db.cards.where('deckId').equals(deckId).toArray(),
      db.progress.where('deckId').equals(deckId).toArray(),
    ]);
    return {
      cards: cards.filter((c) => !c.deletedAt).sort((a, b) => a.createdAt.localeCompare(b.createdAt)),
      progress: new Map(progress.map((p) => [p.cardId, p])),
    };
  }, [deckId]);
}

/** Alle Stapel eines Modus (ohne Statistik), z. B. für Auswahllisten. */
export function useDecks(mode: Mode | undefined, language?: string): Deck[] | undefined {
  return useLiveQuery(async () => (mode ? decksOf(mode, language) : []), [mode, language]);
}
