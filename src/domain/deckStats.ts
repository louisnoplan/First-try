import type { CardProgress, Stage } from './types';

export interface DeckStats {
  total: number;
  byStage: Record<Stage, number>;
  /** Heute zu lernen: fällige Wiederholungen + Karten in MC/Schreiben */
  due: number;
  /** Noch nie gelernte Karten */
  fresh: number;
}

export const emptyStats = (): DeckStats => ({
  total: 0,
  byStage: { new: 0, mc: 0, write: 0, review: 0 },
  due: 0,
  fresh: 0,
});

/**
 * Fasst den Lernstand zusammen. `activeCardIds` filtert Lernstände
 * gelöschter Karten heraus.
 */
export function computeDeckStats(
  progress: CardProgress[],
  activeCardIds: ReadonlySet<string>,
  now: Date = new Date(),
): DeckStats {
  const stats = emptyStats();
  const nowIso = now.toISOString();
  for (const p of progress) {
    if (!activeCardIds.has(p.cardId)) continue;
    stats.total++;
    stats.byStage[p.stage]++;
    if (p.stage === 'new') stats.fresh++;
    else if (p.stage === 'mc' || p.stage === 'write') stats.due++;
    else if (p.dueAt <= nowIso) stats.due++;
  }
  return stats;
}
