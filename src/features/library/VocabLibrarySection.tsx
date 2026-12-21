import { Link } from 'react-router';
import { Button } from '@/components/Button';
import { Icon } from '@/components/Icon';
import { GUEST_HINT, chapterState } from '@/data/library';
import { useOnline } from '@/lib/useOnline';
import { useCatalog, useChapterDownload, useLoadedChapters } from './useLibrary';

/**
 * Vokabel-Pakete der Bibliothek (z. B. Irregular Verbs) unter Englisch → Vokabeln.
 * Gleiche Zugangsregel wie die Grammatik (Server); geladen wird ein schreibgeschützter
 * Vokabel-Stapel, der in der Liste darunter wie jeder andere Stapel erscheint.
 */
export function VocabLibrarySection() {
  const { state, hasCode } = useCatalog();
  const loaded = useLoadedChapters();
  const online = useOnline();
  const download = useChapterDownload();

  if (state.status !== 'ready' || loaded === undefined) {
    if (state.status === 'unavailable' && state.guest) return <Hint text={GUEST_HINT} />;
    return null;
  }
  const entries = state.chapters.filter((c) => c.mode === 'vocab');
  if (entries.length === 0) return null;
  const decks = new Map([...loaded].map(([id, l]) => [id, l.deck]));
  const guest = !!state.guest;
  const canLoad = online && hasCode && !guest;

  return (
    <section aria-label="Aus der Bibliothek" className="flex flex-col gap-2 pt-2">
      <h2 className="text-sm font-semibold tracking-wide text-slate-500 uppercase dark:text-slate-400">Aus der Bibliothek</h2>
      {guest && <Hint text={GUEST_HINT} />}
      <ul className="flex flex-col gap-2">
        {entries.map((e) => {
          const st = chapterState(e, decks);
          const deck = decks.get(e.id);
          return (
            <li key={e.id} className="flex items-center gap-3 rounded-2xl bg-white p-4 shadow-sm ring-1 ring-slate-200 dark:bg-slate-900 dark:ring-slate-800">
              <div className="min-w-0 flex-1">
                <h3 className="font-semibold">{e.title}</h3>
                <p className="mt-0.5 text-sm text-slate-500 dark:text-slate-400">
                  {e.topicCount} Karten · {st === 'missing' ? 'nicht geladen' : st === 'update' ? 'Update verfügbar' : 'geladen'}
                </p>
              </div>
              {st === 'loaded' && deck ? (
                <Link to={`/stapel/${deck.id}`} className="font-medium text-primary-600 dark:text-primary-400">
                  Öffnen
                </Link>
              ) : (
                <Button
                  variant="secondary"
                  className="min-h-10! text-sm"
                  loading={download.busy.has(e.id)}
                  disabled={!canLoad}
                  onClick={() => void download.run(e, st === 'update')}
                >
                  <Icon name={st === 'update' ? 'refresh' : 'download'} className="size-4" />
                  {st === 'update' ? 'Aktualisieren' : 'Laden'}
                </Button>
              )}
            </li>
          );
        })}
      </ul>
      {!hasCode && online && (
        <p className="text-sm text-slate-500 dark:text-slate-400">
          Zum Laden brauchst du den Zugangscode.{' '}
          <Link to="/einstellungen" className="font-medium underline">
            Zu den Einstellungen
          </Link>
        </p>
      )}
    </section>
  );
}

function Hint({ text }: { text: string }) {
  return <p className="rounded-xl bg-amber-50 px-3 py-2 text-sm text-amber-800 dark:bg-amber-950 dark:text-amber-300">{text}</p>;
}
