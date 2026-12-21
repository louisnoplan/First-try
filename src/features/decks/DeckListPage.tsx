import { useMemo, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router';
import { useLiveQuery } from 'dexie-react-hooks';
import { useDeckSummaries, type DeckSummary } from '@/data/hooks';
import { settings } from '@/data/repositories';
import { PageHeader } from '@/components/PageHeader';
import { EmptyState } from '@/components/EmptyState';
import { Skeleton } from '@/components/Skeleton';
import { SearchField } from '@/components/Field';
import { Button } from '@/components/Button';
import { Fab } from '@/components/Fab';
import { Icon } from '@/components/Icon';
import { matchesSearch } from '@/lib/search';
import { MODE_LABELS, type Mode } from '@/domain/types';
import { StageBar } from './StageBar';
import { TargetDateBadge } from './TargetDateBadge';
import { DeckFormSheet } from './DeckFormSheet';
import { ImportSheet } from '../io/ImportSheet';
import { studyPath } from '../study/paths';
import { languagePath, normalizeLanguageName, sameLanguage } from '@/domain/languages';
import { LIBRARY_LANGUAGE } from '@/domain/library/chapter';
import { VocabLibrarySection } from '../library/VocabLibrarySection';
import { useLanguages } from '@/data/languages';

type SortKey = 'created' | 'name' | 'target' | 'due';

const SORT_LABELS: Record<SortKey, string> = {
  created: 'Erstellt',
  name: 'Name',
  target: 'Zieldatum',
  due: 'Fällige Karten',
};

function sortDecks(list: DeckSummary[], key: SortKey): DeckSummary[] {
  const copy = [...list];
  switch (key) {
    case 'name':
      return copy.sort((a, b) => a.deck.name.localeCompare(b.deck.name, 'de'));
    case 'target':
      // Stapel ohne Zieldatum ans Ende
      return copy.sort((a, b) => (a.deck.targetDate ?? '9999').localeCompare(b.deck.targetDate ?? '9999'));
    case 'due':
      return copy.sort((a, b) => b.stats.due - a.stats.due);
    default:
      return copy; // bereits nach Erstellung sortiert
  }
}

function DeckRow({ deck, stats }: DeckSummary) {
  return (
    <li>
      <Link
        to={`/stapel/${deck.id}`}
        className="block rounded-2xl bg-white p-4 shadow-sm ring-1 ring-slate-200 transition hover:ring-primary-500 active:scale-[0.99] dark:bg-slate-900 dark:ring-slate-800"
      >
        <div className="flex items-start gap-3">
          <div className="min-w-0 flex-1">
            <h2 className="truncate font-semibold">{deck.name}</h2>
            <p className="mt-0.5 text-sm text-slate-500 dark:text-slate-400">
              {stats.total} {stats.total === 1 ? 'Karte' : 'Karten'}
              {stats.due > 0 && (
                <span className="font-medium text-primary-600 dark:text-primary-400"> · {stats.due} fällig</span>
              )}
              {stats.fresh > 0 && <span> · {stats.fresh} neu</span>}
            </p>
          </div>
          {deck.targetDate && <TargetDateBadge targetDate={deck.targetDate} />}
          <Icon name="chevronRight" className="mt-0.5 size-5 shrink-0 text-slate-500 dark:text-slate-400" />
        </div>
        <StageBar stats={stats} className="mt-3 h-1.5" />
      </Link>
    </li>
  );
}

/** Stapel einer Sprache (Route /sprachen/:sprache/vokabeln bzw. /grammatik) */
export function LanguageDeckListPage({ mode }: { mode: 'vocab' }) {
  const { sprache = '' } = useParams();
  const languages = useLanguages();
  // Schreibweise der gespeicherten Sprache übernehmen (z. B. „englisch“ in der Adresse)
  const name = languages?.find((l) => l.name.toLowerCase() === normalizeLanguageName(sprache).toLowerCase())?.name ?? normalizeLanguageName(sprache);
  return <DeckListPage key={`${mode}-${name}`} mode={mode} language={name} />;
}

const EMPTY_TEXT: Record<Mode, string> = {
  vocab: 'Lege einen Stapel an, z. B. „Business-Vokabeln“.',
  grammar: 'Die englische Grammatik lädst du unter Englisch → Grammatik.',
  terms: 'Lege einen Stapel an, z. B. „Modul Finance“ – optional mit Klausurtermin.',
};

export function DeckListPage({ mode, language }: { mode: Mode; language?: string }) {
  const summaries = useDeckSummaries(mode, language);
  const sortKey = useLiveQuery(() => settings.get<SortKey>(`deckSort.${mode}`, 'created'), [mode]) ?? 'created';
  const [query, setQuery] = useState('');
  const [formOpen, setFormOpen] = useState(false);
  const [importOpen, setImportOpen] = useState(false);

  const visible = useMemo(() => {
    if (!summaries) return undefined;
    const filtered = summaries.filter((s) => matchesSearch(query, [s.deck.name, s.deck.description]));
    return sortDecks(filtered, sortKey);
  }, [summaries, query, sortKey]);

  const hasDecks = (summaries?.length ?? 0) > 0;
  const navigate = useNavigate();
  const learnable = summaries?.reduce((n, s) => n + s.stats.due + s.stats.fresh, 0) ?? 0;
  const canStudyAll = learnable > 0 && (summaries?.length ?? 0) > 1;

  return (
    <>
      <PageHeader
        title={language ? `${language} · ${MODE_LABELS[mode]}` : MODE_LABELS[mode]}
        back={language ? languagePath(language) : '/'}
        actions={
          <button
            type="button"
            aria-label="Stapel importieren"
            title="Stapel importieren (JSON)"
            onClick={() => setImportOpen(true)}
            className="-mr-2 grid size-12 place-items-center rounded-xl hover:bg-slate-200/60 dark:hover:bg-slate-800"
          >
            <Icon name="upload" />
          </button>
        }
      />
      <div className="mx-auto max-w-xl px-4">
        {mode === 'vocab' && language && sameLanguage(language, LIBRARY_LANGUAGE) && <VocabLibrarySection />}
        {summaries === undefined ? (
          <div className="flex flex-col gap-3 pt-2">
            <Skeleton className="h-11" />
            <Skeleton className="h-20" />
            <Skeleton className="h-20" />
          </div>
        ) : !hasDecks ? (
          <EmptyState
            icon={mode === 'vocab' ? 'language' : mode === 'grammar' ? 'grammar' : 'book'}
            title="Noch keine Stapel"
            text={EMPTY_TEXT[mode]}
            action={
              <div className="flex flex-col gap-2">
                <Button onClick={() => setFormOpen(true)}>Ersten Stapel anlegen</Button>
                <Button variant="ghost" onClick={() => setImportOpen(true)}>
                  Stapel importieren (JSON)
                </Button>
              </div>
            }
          />
        ) : (
          <>
            <div className="flex flex-col gap-2 pt-2">
              {canStudyAll && (
                <Button block className="mb-2" onClick={() => navigate(studyPath({ kind: 'mode', mode, language }))}>
                  <Icon name="play" className="size-5" />
                  Alle Stapel lernen
                </Button>
              )}
              <SearchField value={query} onChange={setQuery} placeholder="Stapel durchsuchen" />
              <label className="flex items-center justify-end gap-2 text-sm text-slate-500 dark:text-slate-400">
                Sortieren:
                <select
                  value={sortKey}
                  onChange={(e) => void settings.set(`deckSort.${mode}`, e.target.value as SortKey)}
                  className="min-h-11 rounded-lg bg-transparent pr-1 font-medium text-slate-800 focus:outline-none dark:text-slate-200"
                >
                  {(Object.keys(SORT_LABELS) as SortKey[]).map((k) => (
                    <option key={k} value={k}>
                      {SORT_LABELS[k]}
                    </option>
                  ))}
                </select>
              </label>
            </div>
            {visible!.length === 0 ? (
              <EmptyState
                icon="search"
                title="Nichts gefunden"
                text={`Kein Stapel passt zu „${query}“.`}
                action={
                  <Button variant="secondary" onClick={() => setQuery('')}>
                    Suche zurücksetzen
                  </Button>
                }
              />
            ) : (
              <ul className="flex flex-col gap-3 pb-20">
                {visible!.map((s) => (
                  <DeckRow key={s.deck.id} {...s} />
                ))}
              </ul>
            )}
          </>
        )}
      </div>
      {hasDecks && <Fab label="Neuer Stapel" onClick={() => setFormOpen(true)} />}
      <ImportSheet open={importOpen} onClose={() => setImportOpen(false)} mode={mode} language={language} />
      <DeckFormSheet open={formOpen} onClose={() => setFormOpen(false)} mode={mode} language={language} />
    </>
  );
}
