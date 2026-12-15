import { effectiveNewPerDay } from './target';
import { SRS } from './config';
import type { Card, CardProgress, Deck } from '../types';
import { randomInt, shuffle, type Rng } from '@/lib/random';

export interface SessionCandidate {
  card: Card;
  progress: CardProgress;
}

export interface SessionInput {
  candidates: SessionCandidate[];
  decks: ReadonlyMap<string, Pick<Deck, 'id' | 'newPerDay' | 'targetDate'>>;
  /** Heute bereits eingeführte neue Karten je Stapel */
  introducedToday: ReadonlyMap<string, number>;
  now: Date;
  size: number;
  rng?: Rng;
}

/** Wie viele neue Karten heute je Stapel noch eingeführt werden dürfen. */
export function remainingNewToday(input: Omit<SessionInput, 'size' | 'rng'>): Map<string, number> {
  const fresh = new Map<string, number>();
  for (const { progress } of input.candidates) {
    if (progress.stage === 'new') fresh.set(progress.deckId, (fresh.get(progress.deckId) ?? 0) + 1);
  }
  const out = new Map<string, number>();
  for (const [id, deck] of input.decks) {
    const quota = effectiveNewPerDay(deck, fresh.get(id) ?? 0, input.now);
    out.set(id, Math.max(0, quota - (input.introducedToday.get(id) ?? 0)));
  }
  return out;
}

/**
 * Stellt eine Lernrunde zusammen (Plan 5.7):
 * 1. fällige Wiederholungen (zuletzt schlecht bewertete zuerst, dann überfällige)
 * 2. Karten in „Schreiben“
 * 3. Karten in „MC“
 * 4. neue Karten bis zum Tageskontingent je Stapel
 * Danach gemischt – Karten mit letztem Score < 5 bleiben vorn.
 */
export function buildSession(input: SessionInput): string[] {
  const rng = input.rng ?? Math.random;
  const nowIso = input.now.toISOString();
  const byStage = (stage: CardProgress['stage']) => input.candidates.filter((c) => c.progress.stage === stage);
  const oldestFirst = (a: SessionCandidate, b: SessionCandidate) => a.progress.updatedAt.localeCompare(b.progress.updatedAt);

  const due = byStage('review').filter((c) => c.progress.dueAt <= nowIso);
  const isWeak = (c: SessionCandidate) => (c.progress.lastScore ?? 10) < SRS.requeueBelow;
  const weak = due.filter(isWeak).sort((a, b) => (a.progress.lastScore ?? 0) - (b.progress.lastScore ?? 0));
  const reviews = due.filter((c) => !isWeak(c)).sort((a, b) => a.progress.dueAt.localeCompare(b.progress.dueAt));

  const writes = byStage('write').sort(oldestFirst);
  const mcs = byStage('mc').sort(oldestFirst);

  const remaining = remainingNewToday(input);
  const news = byStage('new')
    .sort((a, b) => a.card.createdAt.localeCompare(b.card.createdAt))
    .filter((c) => {
      const left = remaining.get(c.progress.deckId) ?? 0;
      if (left <= 0) return false;
      remaining.set(c.progress.deckId, left - 1);
      return true;
    });

  const ordered = [...weak, ...reviews, ...writes, ...mcs, ...news].slice(0, Math.max(0, input.size));
  const front = ordered.filter((c) => weak.includes(c));
  const rest = shuffle(
    ordered.filter((c) => !weak.includes(c)),
    rng,
  );
  return [...front, ...rest].map((c) => c.card.id);
}

// ---------- Ablauf einer Lernrunde ----------

/** Eine Karte erscheint höchstens so oft pro Runde */
export const MAX_APPEARANCES = 5;
/** Lernkarten (MC/Schreiben) werden nach richtiger Antwort so oft gezeigt, um sie in der Runde zu festigen */
export const LEARNING_APPEARANCES = 3;

export interface SessionState {
  queue: string[];
  index: number;
  seen: Record<string, number>;
  answered: number;
  correct: number;
}

export const startSession = (queue: string[]): SessionState => ({ queue, index: 0, seen: {}, answered: 0, correct: 0 });

export const currentCard = (s: SessionState): string | undefined => s.queue[s.index];

export const isFinished = (s: SessionState): boolean => s.index >= s.queue.length;

/**
 * Fortschritt für die Anzeige: Karten der Runde (steht von Anfang an fest) und
 * wie viele davon fertig sind, also in dieser Runde nicht mehr drankommen.
 * Wiederholungen einer Karte verlängern die Runde, ändern aber nicht die Gesamtzahl.
 */
export function sessionProgress(s: SessionState): { done: number; total: number } {
  const total = new Set(s.queue).size;
  const open = new Set(s.queue.slice(s.index)).size;
  return { done: total - open, total };
}

/**
 * Nächster Zustand nach einer Antwort. Falsche Antworten (requeue) kommen
 * nach 3–5 anderen Karten wieder; richtige Antworten auf Lernkarten nach 4–7,
 * bis die Karte genug gesehen wurde.
 */
export function afterAnswer(
  s: SessionState,
  outcome: { correct: boolean; requeue: boolean; stillLearning: boolean },
  rng: Rng = Math.random,
): SessionState {
  const id = s.queue[s.index];
  if (id === undefined) return s;
  const seen = { ...s.seen, [id]: (s.seen[id] ?? 0) + 1 };
  const queue = [...s.queue];

  let gap: number | null = null;
  if (outcome.requeue && seen[id]! < MAX_APPEARANCES) gap = randomInt(3, 5, rng);
  else if (outcome.correct && outcome.stillLearning && seen[id]! < LEARNING_APPEARANCES) gap = randomInt(4, 7, rng);

  if (gap !== null) queue.splice(Math.min(queue.length, s.index + 1 + gap), 0, id);

  return {
    queue,
    index: s.index + 1,
    seen,
    answered: s.answered + 1,
    correct: s.correct + (outcome.correct ? 1 : 0),
  };
}
