import type { Card, CardProgress, GrammarCard } from '../types';

/**
 * Status eines Themas in der Grammatik-Bibliothek:
 * - neu: noch nicht begonnen
 * - in Arbeit: Stufe mc/write oder review mit weniger als 2 erfolgreichen Wiederholungen
 * - sicher: review mit mindestens 2 erfolgreichen Wiederholungen
 */
export type TopicStatus = 'new' | 'learning' | 'secure';

export const SECURE_REPS = 2;

export function topicStatus(p: CardProgress | undefined): TopicStatus {
  if (!p || p.stage === 'new') return 'new';
  if (p.stage === 'review' && p.reps >= SECURE_REPS) return 'secure';
  return 'learning';
}

export const TOPIC_STATUS_LABEL: Record<TopicStatus, string> = { new: 'neu', learning: 'in Arbeit', secure: 'sicher' };

export interface ChapterProgress {
  total: number;
  fresh: number;
  learning: number;
  secure: number;
}

/** Fortschritt eines Kapitels (veraltete Themen zählen nicht mit) */
export function chapterProgress(cards: readonly Card[], progress: ReadonlyMap<string, CardProgress>): ChapterProgress {
  const out: ChapterProgress = { total: 0, fresh: 0, learning: 0, secure: 0 };
  for (const c of cards) {
    if (c.deletedAt || (c as GrammarCard).obsolete) continue;
    out.total++;
    const s = topicStatus(progress.get(c.id));
    if (s === 'new') out.fresh++;
    else if (s === 'learning') out.learning++;
    else out.secure++;
  }
  return out;
}

/** Themen in Kapitel-Reihenfolge */
export const byLibraryOrder = (a: Card, b: Card) =>
  ((a as GrammarCard).libraryOrder ?? 0) - ((b as GrammarCard).libraryOrder ?? 0) || a.createdAt.localeCompare(b.createdAt);
