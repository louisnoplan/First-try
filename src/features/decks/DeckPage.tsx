import { useState } from 'react';
import { Navigate, useNavigate, useParams } from 'react-router';
import { chapterPath } from '../library/paths';
import { useDeckCards, useDeckSummary } from '@/data/hooks';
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
import { CardList } from '../cards/CardList';
import { CardFormSheet } from '../cards/CardFormSheet';
import { ImportSheet } from '../io/ImportSheet';
import { ExportSheet } from '../io/ExportSheet';
import { Fab } from '@/components/Fab';
import type { Card } from '@/domain/types';
import { browsePath, deckListPath, studyPath } from '../study/paths';
import { deckLanguage, languageInfo } from '@/domain/languages';
import { GrammarTopicSheet } from '../cards/GrammarTopicSheet';
import { LibraryCardSheet } from '../library/LibraryCardSheet';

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
  const [importOpen, setImportOpen] = useState(false);
  const [exportOpen, setExportOpen] = useState(false);
  const [cardForm, setCardForm] = useState<{ open: boolean; card?: Card }>({ open: false });
  const deckCards = useDeckCards(deckId);
  const [shown, setShown] = useState<Card | null>(null);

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
  // Kapitel der Grammatik-Bibliothek haben eine eigene Seite
  if (deck.libraryId && deck.mode === 'grammar') return <Navigate to={chapterPath(deck.libraryId)} replace />;
  // Vokabel-Pakete der Bibliothek: lernen ja, bearbeiten/importieren/exportieren nein
  const fromLibrary = !!deck.libraryId;
  const language = deck.mode === 'terms' ? undefined : deckLanguage(deck);
  const listPath = deckListPath(deck.mode, language);
  const isGrammar = deck.mode === 'grammar';
  const noun = isGrammar ? { one: 'Thema', many: 'Themen' } : { one: 'Karte', many: 'Karten' };
  const days = deck.targetDate ? daysUntil(deck.targetDate) : null;

  const remove = async () => {
    setDeleting(true);
    try {
      await decks.remove(deck.id);
      setConfirmOpen(false);
      void navigate(listPath, { replace: true });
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
        back={listPath}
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
          {language && ` · ${language}`}
          {deck.description && ` · ${deck.description}`}
          {fromLibrary && ' · aus der Bibliothek, schreibgeschützt'}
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
          <Stat label={noun.many} value={stats.total} />
          <Stat label="Fällig" value={stats.due} accent />
          <Stat label="Neu" value={stats.fresh} />
        </div>

        <section className="rounded-2xl bg-white p-4 ring-1 ring-slate-200 dark:bg-slate-900 dark:ring-slate-800">
          <h2 className="mb-3 font-semibold">Lernstand</h2>
          <StageBar stats={stats} className="h-3" />
          <StageLegend stats={stats} />
        </section>

        <div className="grid grid-cols-[1fr_auto] gap-3">
          <Button disabled={stats.total === 0} onClick={() => navigate(studyPath({ kind: 'deck', deckId: deck.id }))}>
            <Icon name="play" className="size-5" />
            Lernen starten
          </Button>
          <Button
            variant="secondary"
            disabled={stats.total === 0}
            onClick={() => navigate(browsePath(deck.id))}
            title="Karten frei durchblättern – ohne Einfluss auf den Lernfortschritt"
          >
            <Icon name="layers" className="size-5" />
            Durchblättern
          </Button>
        </div>

        <section className="pb-16">
          <h2 className="mb-2 font-semibold">{noun.many}</h2>
          {deckCards === undefined ? (
            <Skeleton className="h-40" />
          ) : deckCards.cards.length === 0 ? (
            <div className="rounded-2xl bg-white ring-1 ring-slate-200 dark:bg-slate-900 dark:ring-slate-800">
              <EmptyState
                icon="layers"
                title={isGrammar ? 'Keine Themen' : 'Noch keine Karten'}
                text={
                  isGrammar
                    ? 'Eigene Grammatik-Stapel lassen sich nicht mehr erweitern. Die englische Grammatik lädst du unter Englisch → Grammatik.'
                    : 'Lege Karten direkt an oder importiere eine JSON-Datei.'
                }
                action={
                  isGrammar ? undefined : (
                    <div className="flex flex-col gap-2">
                      <Button onClick={() => setCardForm({ open: true })}>Erste Karte anlegen</Button>
                      <Button variant="secondary" onClick={() => void navigate(`/assistent?stapel=${deck.id}`)}>
                        <Icon name="sparkles" className="size-5" /> Aus PDF oder Foto erstellen
                      </Button>
                      <Button variant="ghost" onClick={() => setImportOpen(true)}>
                        JSON importieren
                      </Button>
                    </div>
                  )
                }
              />
            </div>
          ) : (
            <CardList
              cards={deckCards.cards}
              progress={deckCards.progress}
              lang={language ? languageInfo(language).code : undefined}
              onSelect={(card) => (fromLibrary ? setShown(card) : setCardForm({ open: true, card }))}
            />
          )}
        </section>
      </div>

      <Sheet open={actionsOpen} onClose={() => setActionsOpen(false)} title={deck.name}>
        <div className="flex flex-col">
          {!fromLibrary && (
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
          )}
          {/* Eigene Grammatik-Stapel (alt): nicht mehr erweiterbar; Bibliotheks-Pakete: schreibgeschützt */}
          {!isGrammar && !fromLibrary && (
            <>
              <button
                type="button"
                className="flex min-h-14 items-center gap-3 rounded-xl px-2 text-left hover:bg-slate-100 dark:hover:bg-slate-800"
                onClick={() => {
                  setActionsOpen(false);
                  setImportOpen(true);
                }}
              >
                <Icon name="upload" className="size-5" /> {noun.many} importieren (JSON)
              </button>
              <button
                type="button"
                className="flex min-h-14 items-center gap-3 rounded-xl px-2 text-left hover:bg-slate-100 dark:hover:bg-slate-800"
                onClick={() => {
                  setActionsOpen(false);
                  void navigate(`/assistent?stapel=${deck.id}`);
                }}
              >
                <Icon name="sparkles" className="size-5" /> {noun.many} aus Datei erstellen (KI)
              </button>
            </>
          )}
          {!isGrammar && !fromLibrary && (
            <button
              type="button"
              className="flex min-h-14 items-center gap-3 rounded-xl px-2 text-left hover:bg-slate-100 dark:hover:bg-slate-800"
              onClick={() => {
                setActionsOpen(false);
                setExportOpen(true);
              }}
            >
              <Icon name="download" className="size-5" /> Exportieren (JSON)
            </button>
          )}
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

      {!isGrammar && !fromLibrary && (deckCards?.cards.length ?? 0) > 0 && <Fab label={noun.one} onClick={() => setCardForm({ open: true })} />}
      {isGrammar ? (
        <GrammarTopicSheet
          open={cardForm.open}
          onClose={() => setCardForm((f) => ({ ...f, open: false }))}
          card={cardForm.card?.kind === 'grammar' ? cardForm.card : undefined}
          lang={language ? languageInfo(language).code : undefined}
        />
      ) : (
        <CardFormSheet
          open={cardForm.open}
          onClose={() => setCardForm((f) => ({ ...f, open: false }))}
          deck={deck}
          card={cardForm.card}
          existing={deckCards?.cards ?? []}
        />
      )}
      <LibraryCardSheet card={shown} onClose={() => setShown(null)} />
      {!isGrammar && !fromLibrary && <ImportSheet open={importOpen} onClose={() => setImportOpen(false)} mode={deck.mode} deck={deck} />}
      <ExportSheet open={exportOpen} onClose={() => setExportOpen(false)} deck={deck} cardCount={stats.total} />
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
        {stats.total > 0 && ` mit ${stats.total} ${stats.total === 1 ? noun.one : noun.many} und dem Lernfortschritt`} wird
        gelöscht. Du kannst das direkt danach noch rückgängig machen.
      </ConfirmDialog>
    </>
  );
}
