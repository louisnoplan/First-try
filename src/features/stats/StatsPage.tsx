import { useMemo, useState } from 'react';
import { Link } from 'react-router';
import { PageHeader } from '@/components/PageHeader';
import { EmptyState } from '@/components/EmptyState';
import { Icon } from '@/components/Icon';
import { Skeleton } from '@/components/Skeleton';
import { Segmented } from '@/components/Segmented';
import { useDeckSummaries } from '@/data/hooks';
import { useRecentLogs, useStreak } from '@/data/stats';
import { accuracy, dailyCounts } from '@/domain/stats';
import { startOfDay } from '@/domain/dates';
import type { Mode } from '@/domain/types';
import { DailyChart } from './DailyChart';
import { DeckProgressItem, StageLegend } from './DeckProgress';

type Filter = 'all' | Mode;
type Range = 14 | 30;

function Card({ title, children, action }: { title?: string; children: React.ReactNode; action?: React.ReactNode }) {
  return (
    <section className="rounded-2xl bg-white p-4 ring-1 ring-slate-200 dark:bg-slate-900 dark:ring-slate-800">
      {title && (
        <div className="mb-3 flex items-center justify-between gap-3">
          <h2 className="font-semibold">{title}</h2>
          {action}
        </div>
      )}
      {children}
    </section>
  );
}

function Tile({ label, value, hint }: { label: string; value: string; hint?: string }) {
  return (
    <div className="rounded-2xl bg-white p-3 ring-1 ring-slate-200 dark:bg-slate-900 dark:ring-slate-800">
      <p className="text-xs text-slate-500 dark:text-slate-400">{label}</p>
      <p className="mt-0.5 text-2xl font-semibold">{value}</p>
      {hint && <p className="text-xs text-slate-500 dark:text-slate-400">{hint}</p>}
    </div>
  );
}

export function StatsPage() {
  const [filter, setFilter] = useState<Filter>('all');
  const [range, setRange] = useState<Range>(14);
  const streak = useStreak();
  const logs = useRecentLogs(30);
  const vocab = useDeckSummaries('vocab');
  const terms = useDeckSummaries('terms');
  const grammar = useDeckSummaries('grammar');
  const today = useMemo(() => new Date(), []);

  const filtered = useMemo(() => (logs ?? []).filter((l) => filter === 'all' || l.mode === filter), [logs, filter]);
  const week = useMemo(() => {
    const since = startOfDay(today, -6).toISOString();
    return filtered.filter((l) => l.at >= since);
  }, [filtered, today]);
  const todayCount = useMemo(() => {
    const since = startOfDay(today).toISOString();
    return filtered.filter((l) => l.at >= since).length;
  }, [filtered, today]);
  const chart = useMemo(() => dailyCounts(filtered, range, today), [filtered, range, today]);

  const loading = !streak || !logs || !vocab || !terms || !grammar;
  const byMode = { vocab: vocab ?? [], grammar: grammar ?? [], terms: terms ?? [] };
  const decks = filter === 'all' ? [...byMode.vocab, ...byMode.grammar, ...byMode.terms] : byMode[filter];
  const noData = !loading && streak.longest === 0 && vocab.length + terms.length + grammar.length === 0;
  const rate = accuracy(week);

  return (
    <>
      <PageHeader title="Statistik" />
      <div className="mx-auto flex max-w-xl flex-col gap-4 px-4 pb-8">
        {loading ? (
          <>
            <Skeleton className="h-32" />
            <Skeleton className="h-20" />
            <Skeleton className="h-64" />
          </>
        ) : noData ? (
          <EmptyState
            icon="chart"
            title="Noch keine Daten"
            text="Lege einen Stapel an und lerne ein paar Karten – dann siehst du hier Lernserie, Verlauf und Fortschritt."
            action={
              <Link to="/" className="font-medium text-primary-600 dark:text-primary-400">
                Zur Startseite
              </Link>
            }
          />
        ) : (
          <>
            <Card>
              <div className="flex items-center gap-4">
                <div
                  className={`grid size-16 shrink-0 place-items-center rounded-2xl ${
                    streak.studiedToday ? 'bg-orange-100 text-orange-600 dark:bg-orange-950 dark:text-orange-400' : 'bg-slate-100 text-slate-500 dark:bg-slate-800'
                  }`}
                >
                  <Icon name="flame" className="size-9" />
                </div>
                <div className="min-w-0">
                  <p className="text-sm text-slate-500 dark:text-slate-400">Lernserie</p>
                  <p className="text-5xl leading-none font-bold tracking-tight">
                    {streak.current}
                    <span className="ml-2 text-lg font-medium text-slate-500 dark:text-slate-400">{streak.current === 1 ? 'Tag' : 'Tage'}</span>
                  </p>
                </div>
              </div>
              <p className="mt-3 text-sm text-slate-600 dark:text-slate-300">
                {streak.studiedToday
                  ? 'Heute schon gelernt – weiter so!'
                  : streak.current > 0
                    ? 'Lerne heute noch, damit deine Serie weiterläuft.'
                    : 'Lerne heute, um eine neue Serie zu starten.'}
                {streak.longest > 1 && <span className="text-slate-500 dark:text-slate-400"> Rekord: {streak.longest} Tage.</span>}
              </p>
            </Card>

            <Segmented<Filter>
              label="Bereich"
              hideLabel
              value={filter}
              options={[
                { value: 'all', label: 'Alle' },
                { value: 'vocab', label: 'Vokabeln' },
                { value: 'grammar', label: 'Grammatik' },
                { value: 'terms', label: 'Begriffe' },
              ]}
              onChange={setFilter}
            />

            <div className="grid grid-cols-3 gap-3">
              <Tile label="Heute" value={String(todayCount)} hint={todayCount === 1 ? 'Antwort' : 'Antworten'} />
              <Tile label="7 Tage" value={String(week.length)} hint={week.length === 1 ? 'Antwort' : 'Antworten'} />
              <Tile label="Trefferquote" value={rate === null ? '–' : `${Math.round(rate * 100)} %`} hint="letzte 7 Tage" />
            </div>

            <Card
              title="Antworten pro Tag"
              action={
                <div className="w-40">
                  <Segmented<Range>
                    label="Zeitraum"
                    hideLabel
                    value={range}
                    options={[
                      { value: 14, label: '14 Tage' },
                      { value: 30, label: '30 Tage' },
                    ]}
                    onChange={setRange}
                  />
                </div>
              }
            >
              <DailyChart key={range} data={chart} />
            </Card>

            <Card title="Fortschritt pro Stapel">
              {decks.length ? (
                <>
                  <StageLegend />
                  <ul className="mt-2 divide-y divide-slate-100 dark:divide-slate-800">
                    {decks.map((s) => (
                      <DeckProgressItem key={s.deck.id} summary={s} today={today} />
                    ))}
                  </ul>
                </>
              ) : (
                <p className="text-sm text-slate-500 dark:text-slate-400">Hier gibt es noch keine Stapel.</p>
              )}
            </Card>
            <p className="px-1 text-xs text-slate-500 dark:text-slate-400">
              Gezählt werden Antworten in Lernrunden. Durchblättern und das Kennenlernen von Grammatikthemen zählen nicht zur Trefferquote; Antworten, die noch auf die KI-Bewertung warten, fließen erst danach in die Trefferquote ein.
            </p>
          </>
        )}
      </div>
    </>
  );
}
