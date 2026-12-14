import { useState } from 'react';
import { useNavigate, useParams } from 'react-router';
import { useDeckSummary } from '@/data/hooks';
import { decks } from '@/data/repositories';
import { PageHeader } from '@/components/PageHeader';
import { EmptyState } from '@/components/EmptyState';
import { Skeleton } from '@/components/Skeleton';
import { Button } from '@/components/Button';
import { Icon } from '@/components/Icon';
import { Sheet } from '@/components/Sheet';
import { ConfirmDialog } from '@/components/ConfirmDialog';
import { useToast } from '@/components/Toast';
import { daysUntil, formatDateDe, formatRemaining } from '@/domain/dates';
import { MODE_LABELS } from '@/domain/types';
import { StageBar, StageLegend } from './StageBar';
import { DeckFormSheet } from './DeckFormSheet';

const modePath = { vocab: '/vokabeln', terms: '/begriffe' } as const;

function Stat({ label, value, accent = false }: { label: string; value: number; accent?: boolean }) {
  return (
    <div className="rounded-2xl bg-white p-3 text-center ring-1 ring-slate-200 dark:bg-slate-900 dark:ring-slate-800">
      <p className={`text-2xl font-bold tabular-nums ${accent ? 'text-primary-600 dark:text-primary-400' : ''}`}>{value}</p>
      <p className="text-xs text-slate-500 dark:text-slate-400">{label}</p>
    </div>
  );
}

export function DeckPage() {
  const { deckId } = useParams();
  const summary = useDeckSummary(deckId);
  const navigate = useNavigate();
  const toast = useToast();
  const [actionsOpen, setActionsOpen] = useState(false);
  const [editOpen, setEditOpen] = useState(false);
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [deleting, setDeleting] = useState(false);

  if (summary === undefined) {
    return (
      <>
        <PageHeader title="" back="/" />
        <div className="mx-auto flex max-w-xl flex-col gap-3 px-4">
          <Skeleton className="h-8 w-2/3" />
          <Skeleton className="h-24" />
          <Skeleton className="h-32" />
        </div>
      </>
    );
  }

  if (summary === null) {
    return (
      <>
        <PageHeader title="" back="/" />
        <EmptyState
          icon="layers"
          title="Stapel nicht gefunden"
          text="Er wurde vielleicht gelöscht."
          action={<Button onClick={() => void navigate('/')}>Zur Startseite</Button>}
        />
      </>
    );
  }

  const { deck, stats } = summary;
  const days = deck.targetDate ? daysUntil(deck.targetDate) : null;

  const remove = async () => {
    setDeleting(true);
    try {
      await decks.remove(deck.id);
      setConfirmOpen(false);
      void navigate(modePath[deck.mode], { replace: true });
      toast({
        message: `„${deck.name}“ gelöscht`,
        action: { label: 'Rückgängig', onClick: () => void decks.restore(deck.id) },
      });
    } finally {
      setDeleting(false);
    }
  };

  return (
    <>
      <PageHeader
        title={deck.name}
        back={modePath[deck.mode]}
        actions={
          <button
            type="button"
            aria-label="Stapel-Aktionen"
            onClick={() => setActionsOpen(true)}
            className="-mr-2 grid size-12 place-items-center rounded-xl hover:bg-slate-200/60 dark:hover:bg-slate-800"
          >
            <Icon name="more" className="size-7" />
          </button>
        }
      />
      <div className="mx-auto flex max-w-xl flex-col gap-4 px-4 pb-8">
        <p className="-mt-1 text-sm text-slate-500 dark:text-slate-400">
          {MODE_LABELS[deck.mode]}
          {deck.description && ` · ${deck.description}`}
        </p>

        {deck.targetDate && days !== null && (
          <div
            className={`flex items-center gap-3 rounded-2xl p-4 ${
              days < 0
                ? 'bg-slate-100 text-slate-600 dark:bg-slate-900 dark:text-slate-400'
                : 'bg-primary-50 text-primary-900 dark:bg-slate-900 dark:text-primary-100'
            }`}
          >
            <Icon name="calendar" className="size-6 shrink-0" />
            <div>
              <p className="font-semibold">
                Zieldatum {formatDateDe(deck.targetDate)}
              </p>
              <p className="text-sm opacity-80">
                {formatRemaining(days)}
              </p>
            </div>
          </div>
        )}

        <div className="grid grid-cols-3 gap-3">
          <Stat label="Karten" value={stats.total} />
          <Stat label="Fällig" value={stats.due} accent />
          <Stat label="Neu" value={stats.fresh} />
        </div>

        <section className="rounded-2xl bg-white p-4 ring-1 ring-slate-200 dark:bg-slate-900 dark:ring-slate-800">
          <h2 className="mb-3 font-semibold">Lernstand</h2>
          <StageBar stats={stats} className="h-3" />
          <StageLegend stats={stats} />
        </section>

        <Button block disabled title="Kommt in Schritt 5">
          Lernen starten
        </Button>

        <section>
          <h2 className="mb-2 font-semibold">Karten</h2>
          <div className="rounded-2xl bg-white ring-1 ring-slate-200 dark:bg-slate-900 dark:ring-slate-800">
            <EmptyState
              icon="layers"
              title="Noch keine Karten"
              text="Karten anlegen und per JSON importieren kommt im nächsten Schritt."
            />
          </div>
        </section>
      </div>

      <Sheet open={actionsOpen} onClose={() => setActionsOpen(false)} title={deck.name}>
        <div className="flex flex-col">
          <button
            type="button"
            className="flex min-h-14 items-center gap-3 rounded-xl px-2 text-left hover:bg-slate-100 dark:hover:bg-slate-800"
            onClick={() => {
              setActionsOpen(false);
              setEditOpen(true);
            }}
          >
            <Icon name="pencil" className="size-5" /> Bearbeiten
          </button>
          <button
            type="button"
            className="flex min-h-14 items-center gap-3 rounded-xl px-2 text-left text-red-600 hover:bg-red-50 dark:text-red-400 dark:hover:bg-red-950"
            onClick={() => {
              setActionsOpen(false);
              setConfirmOpen(true);
            }}
          >
            <Icon name="trash" className="size-5" /> Löschen
          </button>
        </div>
      </Sheet>

      <DeckFormSheet open={editOpen} onClose={() => setEditOpen(false)} mode={deck.mode} deck={deck} />

      <ConfirmDialog
        open={confirmOpen}
        title="Stapel löschen?"
        confirmLabel="Löschen"
        danger
        loading={deleting}
        onConfirm={() => void remove()}
        onCancel={() => setConfirmOpen(false)}
      >
        „{deck.name}“
        {stats.total > 0 && ` mit ${stats.total} ${stats.total === 1 ? 'Karte' : 'Karten'} und dem Lernfortschritt`} wird
        gelöscht. Du kannst das direkt danach noch rückgängig machen.
      </ConfirmDialog>
    </>
  );
}
