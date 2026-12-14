import type { DeckStats } from '@/domain/deckStats';
import type { Stage } from '@/domain/types';

export const STAGE_META: Record<Stage, { label: string; color: string }> = {
  new: { label: 'Neu', color: 'bg-slate-200 dark:bg-slate-700' },
  mc: { label: 'Auswahl', color: 'bg-primary-100 dark:bg-blue-900' },
  write: { label: 'Schreiben', color: 'bg-primary-400 dark:bg-blue-600' },
  review: { label: 'Wiederholung', color: 'bg-primary-600 dark:bg-primary-400' },
};

const ORDER: Stage[] = ['review', 'write', 'mc', 'new'];

/** Gestapelter Balken: Verteilung der Karten auf die Lernstufen. */
export function StageBar({ stats, className = 'h-2' }: { stats: DeckStats; className?: string }) {
  if (stats.total === 0) return <div className={`rounded-full bg-slate-100 dark:bg-slate-800 ${className}`} />;
  return (
    <div
      className={`flex overflow-hidden rounded-full bg-slate-100 dark:bg-slate-800 ${className}`}
      role="img"
      aria-label={ORDER.map((s) => `${STAGE_META[s].label}: ${stats.byStage[s]}`).join(', ')}
    >
      {ORDER.map((s) =>
        stats.byStage[s] > 0 ? (
          <div key={s} className={STAGE_META[s].color} style={{ width: `${(stats.byStage[s] / stats.total) * 100}%` }} />
        ) : null,
      )}
    </div>
  );
}

export function StageLegend({ stats }: { stats: DeckStats }) {
  return (
    <ul className="mt-3 grid grid-cols-2 gap-x-4 gap-y-1.5 text-sm">
      {ORDER.map((s) => (
        <li key={s} className="flex items-center gap-2">
          <span className={`size-3 rounded-sm ${STAGE_META[s].color}`} />
          <span className="flex-1 text-slate-600 dark:text-slate-300">{STAGE_META[s].label}</span>
          <span className="font-medium tabular-nums">{stats.byStage[s]}</span>
        </li>
      ))}
    </ul>
  );
}
