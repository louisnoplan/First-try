import { db as defaultDb, type AppDatabase } from './db';
import { startOfDay } from '@/domain/dates';
import type { Card, CardProgress, Deck, Mode, ReviewLog } from '@/domain/types';
import type { SessionCandidate } from '@/domain/srs/session';
import { newId, nowIso } from '@/lib/ids';

export type StudyScope = { kind: 'deck'; deckId: string } | { kind: 'mode'; mode: Mode };

export interface StudyData {
  mode: Mode;
  decks: Map<string, Deck>;
  candidates: SessionCandidate[];
  /** Alle Karten des Modus (für MC-Optionen aus anderen Stapeln) */
  modeCards: Card[];
  introducedToday: Map<string, number>;
}

/** Wie viele neue Karten heute je Stapel schon eingeführt wurden (erste Antwort heute). */
export async function introducedToday(deckIds: string[], now: Date, db: AppDatabase = defaultDb): Promise<Map<string, number>> {
  const since = startOfDay(now).toISOString();
  const logs = await db.reviewLog.where('at').aboveOrEqual(since).toArray();
  const seen = new Map<string, Set<string>>();
  for (const l of logs) {
    if (l.stage !== 'new' || !deckIds.includes(l.deckId)) continue;
    if (!seen.has(l.deckId)) seen.set(l.deckId, new Set());
    seen.get(l.deckId)!.add(l.cardId);
  }
  return new Map([...seen].map(([k, v]) => [k, v.size]));
}

/** Lädt alles, was für eine Lernrunde gebraucht wird. `null` = Stapel nicht gefunden. */
export async function loadStudyData(scope: StudyScope, now: Date, db: AppDatabase = defaultDb): Promise<StudyData | null> {
  let decks: Deck[];
  let mode: Mode;
  if (scope.kind === 'deck') {
    const deck = await db.decks.get(scope.deckId);
    if (!deck || deck.deletedAt) return null;
    decks = [deck];
    mode = deck.mode;
  } else {
    mode = scope.mode;
    decks = (await db.decks.where('mode').equals(mode).toArray()).filter((d) => !d.deletedAt);
  }

  const allModeDecks = (await db.decks.where('mode').equals(mode).toArray()).filter((d) => !d.deletedAt);
  const modeCards = (await db.cards.where('deckId').anyOf(allModeDecks.map((d) => d.id)).toArray()).filter((c) => !c.deletedAt);
  const ids = new Set(decks.map((d) => d.id));
  const cards = modeCards.filter((c) => ids.has(c.deckId));
  const progress = new Map((await db.progress.where('deckId').anyOf([...ids]).toArray()).map((p) => [p.cardId, p]));

  // Karten mit offener KI-Bewertung (Outbox) bleiben bis dahin außen vor
  const pending = new Set((await db.pendingGradings.toArray()).map((p) => p.cardId));
  const candidates: SessionCandidate[] = [];
  for (const card of cards) {
    const p = progress.get(card.id);
    if (p && !pending.has(card.id)) candidates.push({ card, progress: p });
  }

  return {
    mode,
    decks: new Map(decks.map((d) => [d.id, d])),
    candidates,
    modeCards,
    introducedToday: await introducedToday([...ids], now, db),
  };
}

/** Speichert eine Antwort: neuer Lernstand + Protokolleintrag, in einer Transaktion. */
export async function recordAnswer(
  progress: CardProgress,
  log: Omit<ReviewLog, 'id' | 'at'>,
  db: AppDatabase = defaultDb,
): Promise<ReviewLog> {
  const entry: ReviewLog = { ...log, id: newId(), at: nowIso() };
  await db.transaction('rw', db.progress, db.reviewLog, async () => {
    await db.progress.put(progress);
    await db.reviewLog.add(entry);
  });
  return entry;
}

/** Ergänzt eine Übersetzung als akzeptierte Alternative („Meine Antwort stimmt auch“). */
export async function addAlternative(
  cardId: string,
  field: 'en' | 'de',
  value: string,
  db: AppDatabase = defaultDb,
): Promise<Card | undefined> {
  const card = await db.cards.get(cardId);
  if (!card || card.kind !== 'vocab') return undefined;
  const v = value.trim().replace(/\s+/g, ' ');
  if (!v || card[field].includes(v)) return card;
  const updated = { ...card, [field]: [...card[field], v], updatedAt: nowIso() };
  await db.cards.put(updated);
  return updated;
}
