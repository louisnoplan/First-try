import { Link } from 'react-router';
import { useDeckSummaries } from '@/data/hooks';
import { useStreak } from '@/data/stats';
import { Icon, type IconName } from '@/components/Icon';
import { Skeleton } from '@/components/Skeleton';
import { MODE_LABELS, type Mode } from '@/domain/types';

const modes: { mode: Mode; icon: IconName; text: string }[] = [
  { mode: 'vocab', icon: 'language', text: 'Englisch – Deutsch' },
  { mode: 'terms', icon: 'book', text: 'Fachbegriffe mit Erklärung' },
];

function useModeStats(mode: Mode) {
  const summaries = useDeckSummaries(mode);
  if (!summaries) return undefined;
  return {
    decks: summaries.length,
    due: summaries.reduce((n, s) => n + s.stats.due, 0),
    fresh: summaries.reduce((n, s) => n + s.stats.fresh, 0),
  };
}

function ModeTile({ mode, icon, text }: (typeof modes)[number]) {
  const stats = useModeStats(mode);
  return (
    <Link
      to={`/${mode === 'vocab' ? 'vokabeln' : 'begriffe'}`}
      className="group flex items-center gap-4 rounded-2xl bg-white p-5 shadow-sm ring-1 ring-slate-200 transition hover:ring-primary-500 active:scale-[0.99] dark:bg-slate-900 dark:ring-slate-800"
    >
      <div className="grid size-14 shrink-0 place-items-center rounded-2xl bg-primary-600 text-white dark:bg-primary-600">
        <Icon name={icon} className="size-7" />
      </div>
      <div className="min-w-0 flex-1">
        <h2 className="text-lg font-semibold">{MODE_LABELS[mode]}</h2>
        <p className="text-sm text-slate-500 dark:text-slate-400">{text}</p>
        {stats ? (
          <p className="mt-1 text-sm">
            <span className="font-medium text-primary-600 dark:text-primary-400">{stats.due} fällig</span>
            {stats.fresh > 0 && <span className="text-slate-500 dark:text-slate-400"> · {stats.fresh} neu</span>}
            <span className="text-slate-500 dark:text-slate-400"> · {stats.decks} Stapel</span>
          </p>
        ) : (
          <Skeleton className="mt-2 h-4 w-28" />
        )}
      </div>
      <Icon name="chevronRight" className="size-5 text-slate-500 dark:text-slate-400 group-hover:text-primary-500" />
    </Link>
  );
}

function StreakBadge() {
  const streak = useStreak();
  const n = streak?.current ?? 0;
  return (
    <Link
      to="/statistik"
      className="flex items-center gap-1 rounded-full bg-white px-3 py-1.5 text-sm font-medium ring-1 ring-slate-200 dark:bg-slate-900 dark:ring-slate-800"
      aria-label={`Lernserie: ${n} ${n === 1 ? 'Tag' : 'Tage'} in Folge${streak && !streak.studiedToday && n > 0 ? ', heute noch nicht gelernt' : ''}`}
    >
      <Icon name="flame" className={`size-4 ${streak?.studiedToday ? 'text-orange-500' : 'text-slate-500 dark:text-slate-400'}`} />
      {n}
    </Link>
  );
}

export function HomePage() {
  return (
    <div className="pt-safe mx-auto max-w-xl px-4">
      <header className="flex items-end justify-between pt-8 pb-6">
        <div>
          <p className="text-sm text-slate-500 dark:text-slate-400">
            {new Date().toLocaleDateString('de-DE', { weekday: 'long', day: 'numeric', month: 'long' })}
          </p>
          <h1 className="text-3xl font-bold tracking-tight">Karteikarten</h1>
        </div>
        <StreakBadge />
      </header>
      <div className="flex flex-col gap-4">
        {modes.map((m) => (
          <ModeTile key={m.mode} {...m} />
        ))}
      </div>
    </div>
  );
}
