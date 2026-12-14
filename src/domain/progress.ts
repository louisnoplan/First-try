import type { CardProgress } from './types';

export const INITIAL_EASE = 2.3;

/** Lernstand einer frisch angelegten Karte. */
export function initialProgress(cardId: string, deckId: string, now: string): CardProgress {
  return {
    cardId,
    deckId,
    stage: 'new',
    mcStreak: 0,
    writeCorrect: 0,
    writeWrongStreak: 0,
    askCount: 0,
    ease: INITIAL_EASE,
    intervalDays: 0,
    reps: 0,
    lapses: 0,
    reviewFailStreak: 0,
    dueAt: now,
    updatedAt: now,
  };
}
