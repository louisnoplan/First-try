import { useMemo, useState } from 'react';
import { SearchField } from '@/components/Field';
import { EmptyState } from '@/components/EmptyState';
import { Button } from '@/components/Button';
import { matchesSearch } from '@/lib/search';
import type { Card, CardProgress } from '@/domain/types';
import { STAGE_META } from '../decks/StageBar';

const PAGE = 100;

const searchFields = (c: Card) =>
  c.kind === 'vocab'
    ? [...c.en, ...c.de, c.enParaphrase, c.deParaphrase, c.note]
    : [c.term, c.explanation, ...(c.aliases ?? []), c.note];

function StageChip({ progress }: { progress?: CardProgress }) {
  const stage = progress?.stage ?? 'new';
  return (
    <span className="flex shrink-0 items-center gap-1.5 text-xs text-slate-500 dark:text-slate-400">
      <span className={`size-2.5 rounded-full ${STAGE_META[stage].color}`} />
      {STAGE_META[stage].label}
    </span>
  );
}

export function CardList({
  cards,
  progress,
  onSelect,
}: {
  cards: Card[];
  progress: Map<string, CardProgress>;
  onSelect: (c: Card) => void;
}) {
  const [query, setQuery] = useState('');
  const [limit, setLimit] = useState(PAGE);

  const filtered = useMemo(() => cards.filter((c) => matchesSearch(query, searchFields(c))), [cards, query]);

  return (
    <div className="flex flex-col gap-3">
      {cards.length > 5 && (
        <SearchField
          value={query}
          onChange={(v) => {
            setQuery(v);
            setLimit(PAGE);
          }}
          placeholder={`${cards.length} Karten durchsuchen`}
        />
      )}
      {filtered.length === 0 ? (
        <EmptyState icon="search" title="Keine Karte gefunden" text={`Nichts passt zu „${query}“.`} />
      ) : (
        <ul className="divide-y divide-slate-100 overflow-hidden rounded-2xl bg-white ring-1 ring-slate-200 dark:divide-slate-800 dark:bg-slate-900 dark:ring-slate-800">
          {filtered.slice(0, limit).map((c) => (
            <li key={c.id}>
              <button
                type="button"
                onClick={() => onSelect(c)}
                className="flex min-h-16 w-full items-start gap-3 px-4 py-3 text-left hover:bg-slate-50 active:bg-slate-100 dark:hover:bg-slate-800/60"
              >
                <div className="min-w-0 flex-1">
                  {c.kind === 'vocab' ? (
                    <>
                      <p className="font-medium">
                        <span lang="en">{c.en.join(', ')}</span>
                      </p>
                      <p className="text-sm text-slate-600 dark:text-slate-300">{c.de.join(', ')}</p>
                      {c.enParaphrase && (
                        <p lang="en" className="mt-0.5 truncate text-sm text-slate-400 italic">
                          {c.enParaphrase}
                        </p>
                      )}
                    </>
                  ) : (
                    <>
                      <p className="font-medium">
                        {c.term}
                        {c.aliases?.length ? <span className="font-normal text-slate-400"> · {c.aliases.join(', ')}</span> : null}
                      </p>
                      <p className="line-clamp-2 text-sm text-slate-600 dark:text-slate-300">{c.explanation}</p>
                    </>
                  )}
                </div>
                <StageChip progress={progress.get(c.id)} />
              </button>
            </li>
          ))}
        </ul>
      )}
      {filtered.length > limit && (
        <Button variant="secondary" onClick={() => setLimit((l) => l + PAGE)}>
          Weitere {Math.min(PAGE, filtered.length - limit)} anzeigen
        </Button>
      )}
    </div>
  );
}
