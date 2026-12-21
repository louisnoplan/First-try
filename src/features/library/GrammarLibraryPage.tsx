import { Link, useParams } from 'react-router';
import { PageHeader } from '@/components/PageHeader';
import { EmptyState } from '@/components/EmptyState';
import { Button } from '@/components/Button';
import { Icon } from '@/components/Icon';
import { Skeleton } from '@/components/Skeleton';
import { useDeckSummaries } from '@/data/hooks';
import { useLanguages } from '@/data/languages';
import { GUEST_HINT, chapterState } from '@/data/library';
import { languagePath, normalizeLanguageName, sameLanguage } from '@/domain/languages';
import { LIBRARY_LANGUAGE, type CatalogChapter } from '@/domain/library/chapter';
import { useOnline } from '@/lib/useOnline';
import { StageBar } from '../decks/StageBar';
import { chapterPath } from './paths';
import { ProgressBar } from './ProgressBar';
import { useCatalog, useChapterDownload, useDownloadAll, useLoadedChapters, type LoadedChapter } from './useLibrary';

/** Route /sprachen/:sprache/grammatik */
export function GrammarPage() {
  const { sprache = '' } = useParams();
  const languages = useLanguages();
  const name = languages?.find((l) => l.name.toLowerCase() === normalizeLanguageName(sprache).toLowerCase())?.name ?? normalizeLanguageName(sprache);
  const isLibrary = sameLanguage(name, LIBRARY_LANGUAGE);
  return (
    <>
      <PageHeader title={`${name} · Grammatik`} back={languagePath(name)} />
      <div className="mx-auto max-w-xl px-4 pb-24">
        {isLibrary ? (
          <LibraryList />
        ) : (
          <EmptyState icon="grammar" title="Noch keine Grammatik" text="Für diese Sprache gibt es noch keine Grammatik." />
        )}
        <OwnDecks language={name} />
      </div>
    </>
  );
}

interface Row {
  id: string;
  title: string;
  order: number;
  section: 'course' | 'extra';
  entry?: CatalogChapter;
  loaded?: LoadedChapter;
}

function LibraryList() {
  const { state, hasCode } = useCatalog();
  const loaded = useLoadedChapters();
  const online = useOnline();
  const download = useChapterDownload();
  const all = useDownloadAll();

  if (state.status === 'loading' || loaded === undefined) {
    return (
      <div className="flex flex-col gap-3 pt-2">
        <Skeleton className="h-20" />
        <Skeleton className="h-20" />
      </div>
    );
  }

  const entries = state.status === 'ready' ? state.chapters.filter((c) => c.mode === 'grammar') : [];
  // Katalog und geladene Kapitel zusammenführen (offline ohne Katalog: nur geladene)
  const rows = new Map<string, Row>();
  for (const e of entries) rows.set(e.id, { id: e.id, title: e.title, order: e.order, section: e.section, entry: e });
  for (const [id, l] of loaded) {
    if (l.deck.mode !== 'grammar') continue; // Vokabel-Pakete stehen unter Vokabeln
    const r = rows.get(id);
    if (r) r.loaded = l;
    else rows.set(id, { id, title: l.deck.name, order: l.deck.libraryOrder ?? 999, section: l.deck.librarySection ?? 'course', loaded: l });
  }
  const sorted = [...rows.values()].sort((a, b) => a.order - b.order);
  const course = sorted.filter((r) => r.section === 'course');
  const extra = sorted.filter((r) => r.section === 'extra');
  const loadedMap = new Map([...loaded].map(([id, l]) => [id, l.deck]));
  const todo = entries.filter((e) => chapterState(e, loadedMap) !== 'loaded');

  // Gast-Code: wie ohne Code ein freundlicher Hinweis; geladene Kapitel bleiben nutzbar
  const guest = !!state.guest;
  const canLoad = hasCode && !guest;

  if (rows.size === 0) {
    if (guest) {
      return (
        <EmptyState
          icon="grammar"
          title="Grammatik nur mit dem Hauptcode"
          text="Mit deinem Gast-Code kannst du Vokabeln und Begriffe lernen. Die Grammatik-Kapitel gibt es nur mit dem Hauptcode – frag die Person, die dir die App gegeben hat."
          action={
            <Link to="/einstellungen" className="font-medium text-primary-600 dark:text-primary-400">
              Code in den Einstellungen ändern
            </Link>
          }
        />
      );
    }
    if (!hasCode) {
      return (
        <EmptyState
          icon="grammar"
          title="Grammatik freischalten"
          text="Die englische Grammatik lädst du kapitelweise herunter. Dafür brauchst du einen Zugangscode – den bekommst du von der Person, die dir die App gegeben hat."
          action={
            <Link to="/einstellungen" className="font-medium text-primary-600 dark:text-primary-400">
              Code in den Einstellungen eintragen
            </Link>
          }
        />
      );
    }
    return (
      <EmptyState
        icon={online ? 'grammar' : 'cloudOff'}
        title={online ? 'Kapitel nicht erreichbar' : 'Keine Verbindung'}
        text={state.status === 'unavailable' && state.error ? state.error : 'Mit Internet kannst du die Kapitel laden. Danach funktionieren sie auch offline.'}
      />
    );
  }

  return (
    <div className="flex flex-col gap-3 pt-2">
      {!online && (
        <p className="flex items-center gap-2 rounded-xl bg-amber-50 px-3 py-2 text-sm text-amber-800 dark:bg-amber-950 dark:text-amber-300">
          <Icon name="cloudOff" className="size-5 shrink-0" />
          Offline: geladene Kapitel kannst du normal lernen. Neue Kapitel lädst du mit Internet.
        </p>
      )}
      {online && !hasCode && (
        <p className="rounded-xl bg-amber-50 px-3 py-2 text-sm text-amber-800 dark:bg-amber-950 dark:text-amber-300">
          Für neue Kapitel brauchst du einen Zugangscode.{' '}
          <Link to="/einstellungen" className="font-medium underline">
            Zu den Einstellungen
          </Link>
        </p>
      )}
      {online && guest && (
        <p className="rounded-xl bg-amber-50 px-3 py-2 text-sm text-amber-800 dark:bg-amber-950 dark:text-amber-300">{GUEST_HINT}</p>
      )}
      {state.status === 'ready' && state.error && online && canLoad && (
        <p className="rounded-xl bg-amber-50 px-3 py-2 text-sm text-amber-800 dark:bg-amber-950 dark:text-amber-300">{state.error}</p>
      )}
      {todo.length > 0 && online && canLoad && (
        <div className="rounded-2xl bg-white p-4 shadow-sm ring-1 ring-slate-200 dark:bg-slate-900 dark:ring-slate-800">
          {all.progress ? (
            <>
              <p className="text-sm font-medium" role="status">
                Lade Kapitel {Math.min(all.progress.done + 1, all.progress.total)} von {all.progress.total} …
              </p>
              <ProgressBar value={all.progress.done} total={all.progress.total} className="mt-2 h-2" label={`${all.progress.done} von ${all.progress.total} Kapiteln geladen`} />
              <Button variant="ghost" className="mt-2" onClick={all.cancel}>
                Abbrechen
              </Button>
            </>
          ) : (
            <Button block onClick={() => void all.start(entries)}>
              <Icon name="download" className="size-5" />
              Alle Kapitel laden ({todo.length})
            </Button>
          )}
        </div>
      )}
      <ChapterList rows={course} busy={download.busy} disabled={!online || !canLoad || !!all.progress} onLoad={download.run} />
      {extra.length > 0 && (
        <>
          <h2 className="mt-4 text-sm font-semibold tracking-wide text-slate-500 uppercase dark:text-slate-400">Zusatz (nicht im Kurs)</h2>
          <ChapterList rows={extra} busy={download.busy} disabled={!online || !canLoad || !!all.progress} onLoad={download.run} />
        </>
      )}
    </div>
  );
}

function ChapterList({
  rows,
  busy,
  disabled,
  onLoad,
}: {
  rows: Row[];
  busy: Set<string>;
  disabled: boolean;
  onLoad: (entry: CatalogChapter, update: boolean) => Promise<void>;
}) {
  return (
    <ul className="flex flex-col gap-3">
      {rows.map((r) => {
        const state = r.loaded ? (r.entry && (r.loaded.deck.libraryVersion ?? 0) < r.entry.version ? 'update' : 'loaded') : 'missing';
        const p = r.loaded?.progress;
        const head = (
          <div className="flex items-start gap-3">
            <span className="mt-0.5 w-6 shrink-0 text-sm font-semibold text-slate-400 tabular-nums dark:text-slate-500">
              {r.section === 'course' ? r.order : '+'}
            </span>
            <div className="min-w-0 flex-1">
              <h3 className="font-semibold">{r.title}</h3>
              <p className="mt-0.5 text-sm text-slate-500 dark:text-slate-400">
                {p ? (
                  <>
                    {p.secure}/{p.total} sicher
                    {r.loaded!.obsolete > 0 && <span> · {r.loaded!.obsolete} veraltet</span>}
                  </>
                ) : (
                  <>
                    {r.entry?.topicCount} {r.entry?.topicCount === 1 ? 'Thema' : 'Themen'} · nicht geladen
                  </>
                )}
              </p>
            </div>
            {state === 'update' && (
              <span className="rounded-full bg-amber-100 px-2 py-0.5 text-xs font-medium text-amber-800 dark:bg-amber-900 dark:text-amber-200">
                Update
              </span>
            )}
            {r.loaded && <Icon name="chevronRight" className="mt-0.5 size-5 shrink-0 text-slate-500 dark:text-slate-400" />}
          </div>
        );
        const card = 'rounded-2xl bg-white p-4 shadow-sm ring-1 ring-slate-200 dark:bg-slate-900 dark:ring-slate-800';
        return (
          <li key={r.id}>
            {r.loaded ? (
              <div className={card}>
                <Link to={chapterPath(r.id)} className="block transition active:scale-[0.99]">
                  {head}
                  <ProgressBar value={p!.secure} secondary={p!.learning} total={p!.total} className="mt-3 h-1.5" label={`${p!.secure} von ${p!.total} Themen sicher`} />
                </Link>
                {state === 'update' && r.entry && (
                  <Button variant="secondary" className="mt-3 min-h-10! text-sm" loading={busy.has(r.id)} disabled={disabled} aria-label={`${r.title} aktualisieren`} onClick={() => void onLoad(r.entry!, true)}>
                    <Icon name="refresh" className="size-4" />
                    Aktualisieren
                  </Button>
                )}
              </div>
            ) : (
              <div className={card}>
                {head}
                <Button variant="secondary" className="mt-3 min-h-10! text-sm" loading={busy.has(r.id)} disabled={disabled || !r.entry} aria-label={`${r.title} laden`} onClick={() => void onLoad(r.entry!, false)}>
                  <Icon name="download" className="size-4" />
                  Laden
                </Button>
              </div>
            )}
          </li>
        );
      })}
    </ul>
  );
}

/** Früher selbst angelegte oder importierte Grammatik-Stapel: weiter lernbar und löschbar */
function OwnDecks({ language }: { language: string }) {
  const summaries = useDeckSummaries('grammar', language)?.filter((s) => !s.deck.libraryId);
  if (!summaries?.length) return null;
  return (
    <section className="mt-8">
      <h2 className="text-sm font-semibold tracking-wide text-slate-500 uppercase dark:text-slate-400">Eigene Stapel (alt)</h2>
      <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">Früher selbst angelegt oder importiert – lernbar und löschbar, aber nicht mehr erweiterbar.</p>
      <ul className="mt-3 flex flex-col gap-3">
        {summaries.map(({ deck, stats }) => (
          <li key={deck.id}>
            <Link
              to={`/stapel/${deck.id}`}
              className="block rounded-2xl bg-white p-4 shadow-sm ring-1 ring-slate-200 transition hover:ring-primary-500 dark:bg-slate-900 dark:ring-slate-800"
            >
              <div className="flex items-center gap-3">
                <h3 className="min-w-0 flex-1 truncate font-semibold">{deck.name}</h3>
                <span className="text-sm text-slate-500 dark:text-slate-400">
                  {stats.total} {stats.total === 1 ? 'Thema' : 'Themen'}
                </span>
                <Icon name="chevronRight" className="size-5 shrink-0 text-slate-500 dark:text-slate-400" />
              </div>
              <StageBar stats={stats} className="mt-3 h-1.5" />
            </Link>
          </li>
        ))}
      </ul>
    </section>
  );
}
