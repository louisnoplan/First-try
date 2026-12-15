import { Link } from 'react-router';
import type { DeckSummary } from '@/data/hooks';
import { formatDateDe, formatRemaining } from '@/domain/dates';
import { forecastTarget, type ForecastStatus } from '@/domain/srs/target';
import type { Stage } from '@/domain/types';

/**
 * Lernphasen als geordnete Stufen eines Blautons (hell → dunkel = weiter
 * fortgeschritten). Im Dunkelmodus eigene Stufen, geprüft gegen die Kartenfläche.
 */
export const STAGES: { stage: Stage; label: string; short: string; color: string }[] = [
  { stage: 'new', label: 'Neu', short: 'neu', color: 'bg-[#84b9f3] dark:bg-[#1757ac]' },
  { stage: 'mc', label: 'Multiple Choice', short: 'MC', color: 'bg-[#338ced] dark:bg-[#2370cd]' },
  { stage: 'write', label: 'Schreiben', short: 'Schreiben', color: 'bg-[#1b64be] dark:bg-[#519ced]' },
  { stage: 'review', label: 'Wiederholung', short: 'Wiederholung', color: 'bg-[#0e3d7e] dark:bg-[#9dc8f7]' },
];

export function StageLegend() {
  return (
    <ul className="flex flex-wrap gap-x-4 gap-y-1 text-sm text-slate-600 dark:text-slate-300" aria-label="Legende Lernphasen">
      {STAGES.map((s) => (
        <li key={s.stage} className="flex items-center gap-1.5">
          <span className={`size-2.5 rounded-full ${s.color}`} aria-hidden />
          {s.label}
        </li>
      ))}
    </ul>
  );
}

/** Dünner Segmentbalken: ein Ganzes (alle Karten), aufgeteilt nach Phase. */
function StageBar({ byStage, total }: { byStage: Record<Stage, number>; total: number }) {
  const parts = STAGES.filter((s) => byStage[s.stage] > 0);
  const label = STAGES.map((s) => `${s.label}: ${byStage[s.stage]}`).join(', ');
  return (
    <div role="img" aria-label={`Lernphasen – ${label}`} className="flex h-2 gap-0.5 overflow-hidden rounded-full bg-slate-100 dark:bg-slate-800">
      {total > 0 &&
        parts.map((s) => (
          <span
            key={s.stage}
            title={`${s.label}: ${byStage[s.stage]}`}
            className={`h-full first:rounded-l-full last:rounded-r-full ${s.color}`}
            style={{ width: `${(byStage[s.stage] / total) * 100}%` }}
          />
        ))}
    </div>
  );
}

const FORECAST: Record<Exclude<ForecastStatus, 'none'>, { text: string; tone: string; icon: string }> = {
  'on-track': { text: 'im Plan', tone: 'text-emerald-700 dark:text-emerald-400', icon: '✓' },
  tight: { text: 'knapp', tone: 'text-amber-700 dark:text-amber-400', icon: '!' },
  'not-feasible': { text: 'kaum zu schaffen', tone: 'text-red-700 dark:text-red-400', icon: '✕' },
};

export function DeckProgressItem({ summary, today }: { summary: DeckSummary; today: Date }) {
  const { deck, stats } = summary;
  const reviewShare = stats.total ? Math.round((stats.byStage.review / stats.total) * 100) : 0;
  const forecast = deck.targetDate
    ? forecastTarget(deck, { total: stats.total, fresh: stats.fresh, review: stats.byStage.review }, today)
    : undefined;
  const status = forecast && forecast.status !== 'none' ? FORECAST[forecast.status] : undefined;

  return (
    <li>
      <Link to={`/stapel/${deck.id}`} className="block rounded-xl px-1 py-3 hover:bg-slate-50 dark:hover:bg-slate-800/50">
        <div className="flex items-baseline justify-between gap-3">
          <span className="truncate font-medium">
            {deck.name}
            {deck.mode !== 'terms' && deck.language && (
              <span className="font-normal text-slate-500 dark:text-slate-400">
                {' '}
                · {deck.language} {deck.mode === 'grammar' ? 'Grammatik' : 'Vokabeln'}
              </span>
            )}
          </span>
          <span className="shrink-0 text-sm text-slate-500 dark:text-slate-400">
            {stats.total} {deck.mode === 'grammar' ? (stats.total === 1 ? 'Thema' : 'Themen') : stats.total === 1 ? 'Karte' : 'Karten'}
          </span>
        </div>
        <div className="mt-2">
          <StageBar byStage={stats.byStage} total={stats.total} />
        </div>
        <p className="mt-1.5 text-sm text-slate-500 tabular-nums dark:text-slate-400">
          {STAGES.map((s) => `${stats.byStage[s.stage]} ${s.short}`).join(' · ')}
        </p>
        <p className="mt-0.5 text-sm">
          <span className="text-slate-700 dark:text-slate-300">{reviewShare} % gelernt</span>
          {stats.due > 0 && <span className="text-primary-600 dark:text-primary-400"> · {stats.due} fällig</span>}
        </p>
        {deck.targetDate && forecast && (
          <p className="mt-0.5 text-sm text-slate-500 dark:text-slate-400">
            Ziel {formatDateDe(deck.targetDate)} · {formatRemaining(forecast.daysLeft ?? 0)}
            {status && (
              <span className={`font-medium ${status.tone}`}>
                {' '}
                · <span aria-hidden>{status.icon} </span>
                {status.text}
                {forecast.status === 'tight' && ` – ${forecast.newPerDay} neue pro Tag`}
              </span>
            )}
          </p>
        )}
      </Link>
    </li>
  );
}
