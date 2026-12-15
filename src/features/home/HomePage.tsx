import { useState } from 'react';
import { Link } from 'react-router';
import { BulkImportSheet } from '@/features/io/BulkImportSheet';
import { useDeckSummaries } from '@/data/hooks';
import { useLanguages } from '@/data/languages';
import { useStreak } from '@/data/stats';
import { Icon, type IconName } from '@/components/Icon';
import { Skeleton } from '@/components/Skeleton';

interface TileStats {
  due: number;
  fresh: number;
  /** z. B. „2 Stapel“ oder „2 Sprachen“ */
  count: string;
}

function Tile({ to, icon, title, text, stats }: { to: string; icon: IconName; title: string; text: string; stats?: TileStats }) {
  return (
    <Link
      to={to}
      className="group flex items-center gap-4 rounded-2xl bg-white p-5 shadow-sm ring-1 ring-slate-200 transition hover:ring-primary-500 active:scale-[0.99] dark:bg-slate-900 dark:ring-slate-800"
    >
      <div className="grid size-14 shrink-0 place-items-center rounded-2xl bg-primary-600 text-white dark:bg-primary-600">
        <Icon name={icon} className="size-7" />
      </div>
      <div className="min-w-0 flex-1">
        <h2 className="text-lg font-semibold">{title}</h2>
        <p className="truncate text-sm text-slate-500 dark:text-slate-400">{text}</p>
        {stats ? (
          <p className="mt-1 text-sm">
            <span className="font-medium text-primary-600 dark:text-primary-400">{stats.due} fällig</span>
            {stats.fresh > 0 && <span className="text-slate-500 dark:text-slate-400"> · {stats.fresh} neu</span>}
            <span className="text-slate-500 dark:text-slate-400"> · {stats.count}</span>
          </p>
        ) : (
          <Skeleton className="mt-2 h-4 w-28" />
        )}
      </div>
      <Icon name="chevronRight" className="size-5 text-slate-500 group-hover:text-primary-500 dark:text-slate-400" />
    </Link>
  );
}

function LanguagesTile() {
  const languages = useLanguages();
  const stats: TileStats | undefined = languages && {
    due: languages.reduce((n, l) => n + l.stats.vocab.due + l.stats.grammar.due, 0),
    fresh: languages.reduce((n, l) => n + l.stats.vocab.fresh + l.stats.grammar.fresh, 0),
    count: `${languages.length} ${languages.length === 1 ? 'Sprache' : 'Sprachen'}`,
  };
  const names = languages?.map((l) => l.name).join(', ');
  return <Tile to="/sprachen" icon="globe" title="Sprachen" text={names ? `Vokabeln & Grammatik · ${names}` : 'Vokabeln & Grammatik'} stats={stats} />;
}

function TermsTile() {
  const summaries = useDeckSummaries('terms');
  const stats: TileStats | undefined = summaries && {
    due: summaries.reduce((n, s) => n + s.stats.due, 0),
    fresh: summaries.reduce((n, s) => n + s.stats.fresh, 0),
    count: `${summaries.length} Stapel`,
  };
  return <Tile to="/begriffe" icon="book" title="Begriffe" text="Fachbegriffe mit Erklärung" stats={stats} />;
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

function ImportButton() {
  const [open, setOpen] = useState(false);
  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="flex min-h-12 items-center justify-center gap-2 rounded-2xl px-4 text-sm font-medium text-primary-600 ring-1 ring-slate-200 hover:bg-primary-50 dark:text-primary-400 dark:ring-slate-800 dark:hover:bg-slate-900"
      >
        <Icon name="upload" className="size-5" />
        Dateien importieren
      </button>
      <BulkImportSheet open={open} onClose={() => setOpen(false)} />
    </>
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
          <h1 className="text-3xl font-bold tracking-tight">Explain It</h1>
        </div>
        <StreakBadge />
      </header>
      <div className="flex flex-col gap-4">
        <LanguagesTile />
        <TermsTile />
        <ImportButton />
      </div>
    </div>
  );
}
