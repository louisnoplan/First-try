import { useLiveQuery } from 'dexie-react-hooks';
import { decks } from '@/data/repositories';
import { PageHeader } from '@/components/PageHeader';
import { EmptyState } from '@/components/EmptyState';
import { Skeleton } from '@/components/Skeleton';
import { MODE_LABELS, type Mode } from '@/domain/types';

/** Stapelübersicht eines Modus. Anlegen/Bearbeiten folgt in Schritt 2. */
export function ModePage({ mode }: { mode: Mode }) {
  const list = useLiveQuery(() => decks.list(mode), [mode]);

  return (
    <>
      <PageHeader title={MODE_LABELS[mode]} back />
      <div className="mx-auto max-w-xl px-4">
        {list === undefined ? (
          <div className="flex flex-col gap-3 pt-2">
            <Skeleton className="h-20" />
            <Skeleton className="h-20" />
          </div>
        ) : list.length === 0 ? (
          <EmptyState
            icon={mode === 'vocab' ? 'language' : 'book'}
            title="Noch keine Stapel"
            text="Stapel anlegen und importieren kommt im nächsten Schritt."
          />
        ) : (
          <ul className="flex flex-col gap-3 pt-2">
            {list.map((d) => (
              <li key={d.id} className="rounded-2xl bg-white p-4 ring-1 ring-slate-200 dark:bg-slate-900 dark:ring-slate-800">
                {d.name}
              </li>
            ))}
          </ul>
        )}
      </div>
    </>
  );
}
