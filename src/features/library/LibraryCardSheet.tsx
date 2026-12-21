import { Sheet } from '@/components/Sheet';
import type { Card } from '@/domain/types';

/** Karte aus einem Vokabel-Paket der Bibliothek nur ansehen (schreibgeschützt) */
export function LibraryCardSheet({ card, onClose }: { card: Card | null; onClose: () => void }) {
  const vocab = card?.kind === 'vocab' ? card : null;
  return (
    <Sheet open={!!vocab} onClose={onClose} title={vocab?.en[0] ?? ''}>
      {vocab && (
        <dl className="flex flex-col gap-3 pb-4">
          {vocab.en.length > 1 && (
            <div>
              <dt className="text-sm text-slate-500 dark:text-slate-400">Ebenfalls richtig</dt>
              <dd>{vocab.en.slice(1).join(' · ')}</dd>
            </div>
          )}
          <div>
            <dt className="text-sm text-slate-500 dark:text-slate-400">Deutsch</dt>
            <dd>{vocab.de.join(', ')}</dd>
          </div>
          {vocab.note && (
            <div>
              <dt className="text-sm text-slate-500 dark:text-slate-400">Hinweis</dt>
              <dd>{vocab.note}</dd>
            </div>
          )}
          {vocab.obsolete && <p className="text-sm text-amber-700 dark:text-amber-400">In der aktuellen Version weggefallen – wird nicht mehr neu eingeführt.</p>}
          <p className="text-sm text-slate-500 dark:text-slate-400">Aus der Bibliothek – schreibgeschützt.</p>
        </dl>
      )}
    </Sheet>
  );
}
