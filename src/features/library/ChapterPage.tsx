import { useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router';
import { useLiveQuery } from 'dexie-react-hooks';
import { PageHeader } from '@/components/PageHeader';
import { EmptyState } from '@/components/EmptyState';
import { Button } from '@/components/Button';
import { Icon } from '@/components/Icon';
import { Skeleton } from '@/components/Skeleton';
import { ConfirmDialog } from '@/components/ConfirmDialog';
import { useToast } from '@/components/Toast';
import { db } from '@/data/db';
import { cards as cardRepo, decks as deckRepo } from '@/data/repositories';
import { byLibraryOrder, chapterProgress, topicStatus, TOPIC_STATUS_LABEL, type TopicStatus } from '@/domain/library/status';
import type { CardProgress, GrammarCard } from '@/domain/types';
import { studyPath } from '../study/paths';
import { finalTestPath, libraryPath, topicPath } from './paths';
import { ProgressBar } from './ProgressBar';
import { useCatalog, useChapterDownload } from './useLibrary';

/** Kapitel mit Themen und Lernstand (null = nicht geladen) */
export function useChapter(chapterId: string | undefined) {
  return useLiveQuery(async () => {
    if (!chapterId) return null;
    const deck = (await db.decks.where('libraryId').equals(chapterId).toArray()).find((d) => !d.deletedAt);
    if (!deck) return null;
    const [cards, progress] = await Promise.all([db.cards.where('deckId').equals(deck.id).toArray(), db.progress.where('deckId').equals(deck.id).toArray()]);
    const topics = (cards.filter((c) => !c.deletedAt && c.kind === 'grammar') as GrammarCard[]).sort(byLibraryOrder);
    return { deck, topics, progress: new Map<string, CardProgress>(progress.map((p) => [p.cardId, p])) };
  }, [chapterId]);
}

export const STATUS_STYLE: Record<TopicStatus, string> = {
  new: 'bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300',
  learning: 'bg-primary-50 text-primary-700 dark:bg-blue-950 dark:text-blue-200',
  secure: 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950 dark:text-emerald-300',
};

export function StatusChip({ status }: { status: TopicStatus }) {
  return <span className={`shrink-0 rounded-full px-2 py-0.5 text-xs font-medium ${STATUS_STYLE[status]}`}>{TOPIC_STATUS_LABEL[status]}</span>;
}

/** Route /sprachen/englisch/grammatik/:kapitel */
export function ChapterPage() {
  const { kapitel } = useParams();
  const chapter = useChapter(kapitel);
  const { state } = useCatalog();
  const download = useChapterDownload();
  const navigate = useNavigate();
  const toast = useToast();
  const [confirmRemove, setConfirmRemove] = useState(false);
  const entry = state.status === 'ready' ? state.chapters.find((c) => c.id === kapitel) : undefined;

  if (chapter === undefined) {
    return (
      <>
        <PageHeader title="Kapitel" back={libraryPath()} />
        <div className="mx-auto flex max-w-xl flex-col gap-3 px-4 pt-2">
          <Skeleton className="h-24" />
          <Skeleton className="h-40" />
        </div>
      </>
    );
  }
  if (chapter === null) {
    return (
      <>
        <PageHeader title={entry?.title ?? 'Kapitel'} back={libraryPath()} />
        <EmptyState
          icon="download"
          title="Noch nicht geladen"
          text="Lade das Kapitel, dann kannst du es auch offline lernen."
          action={
            entry ? (
              <Button loading={download.busy.has(entry.id)} onClick={() => void download.run(entry, false)}>
                Kapitel laden
              </Button>
            ) : (
              <Link to={libraryPath()} className="font-medium text-primary-600 dark:text-primary-400">
                Zur Kapitelliste
              </Link>
            )
          }
        />
      </>
    );
  }

  const { deck, topics, progress } = chapter;
  const current = topics.filter((t) => !t.obsolete);
  const obsolete = topics.filter((t) => t.obsolete);
  const p = chapterProgress(current, progress);
  const hasUpdate = entry && (deck.libraryVersion ?? 0) < entry.version;

  const remove = async () => {
    await deckRepo.remove(deck.id);
    setConfirmRemove(false);
    toast({ message: `„${deck.name}“ vom Gerät entfernt` });
    void navigate(libraryPath(), { replace: true });
  };

  return (
    <>
      <PageHeader
        title={deck.name}
        back={libraryPath()}
        actions={
          <button
            type="button"
            aria-label="Kapitel vom Gerät entfernen"
            title="Vom Gerät entfernen"
            onClick={() => setConfirmRemove(true)}
            className="-mr-2 grid size-12 place-items-center rounded-xl hover:bg-slate-200/60 dark:hover:bg-slate-800"
          >
            <Icon name="trash" />
          </button>
        }
      />
      <div className="mx-auto flex max-w-xl flex-col gap-4 px-4 pb-24">
        <section className="rounded-2xl bg-white p-4 shadow-sm ring-1 ring-slate-200 dark:bg-slate-900 dark:ring-slate-800">
          <p className="text-sm text-slate-500 dark:text-slate-400">
            {p.secure}/{p.total} sicher · {p.learning} in Arbeit · {p.fresh} neu
          </p>
          <ProgressBar value={p.secure} secondary={p.learning} total={p.total} className="mt-2 h-2" label={`${p.secure} von ${p.total} Themen sicher`} />
          <div className="mt-4 flex flex-col gap-2">
            <Button onClick={() => void navigate(studyPath({ kind: 'deck', deckId: deck.id }))}>
              <Icon name="play" className="size-5" />
              Kapitel lernen
            </Button>
            <Button variant="secondary" onClick={() => void navigate(finalTestPath(deck.libraryId!))}>
              <Icon name="check" className="size-5" />
              Abschlusstest
            </Button>
          </div>
          {hasUpdate && (
            <Button variant="ghost" className="mt-2 w-full" loading={download.busy.has(entry.id)} onClick={() => void download.run(entry, true)}>
              <Icon name="refresh" className="size-5" />
              Neue Version – aktualisieren (Lernstand bleibt)
            </Button>
          )}
        </section>

        <TopicList chapterId={deck.libraryId!} topics={current} progress={progress} />

        {obsolete.length > 0 && (
          <section>
            <h2 className="text-sm font-semibold tracking-wide text-slate-500 uppercase dark:text-slate-400">Veraltet</h2>
            <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
              Diese Themen gibt es in der neuen Version nicht mehr. Du kannst sie weiter wiederholen oder löschen.
            </p>
            <ul className="mt-2 flex flex-col gap-2">
              {obsolete.map((t) => (
                <li key={t.id} className="flex items-center gap-2 rounded-2xl bg-white p-3 shadow-sm ring-1 ring-slate-200 dark:bg-slate-900 dark:ring-slate-800">
                  <Link to={topicPath(deck.libraryId!, t.libraryTopicId!)} className="min-w-0 flex-1 truncate font-medium">
                    {t.name}
                  </Link>
                  <button
                    type="button"
                    aria-label={`„${t.name}“ löschen`}
                    onClick={() => void cardRepo.remove(t.id).then(() => toast({ message: `„${t.name}“ gelöscht` }))}
                    className="grid size-10 place-items-center rounded-xl text-red-600 hover:bg-red-50 dark:text-red-400 dark:hover:bg-slate-800"
                  >
                    <Icon name="trash" className="size-5" />
                  </button>
                </li>
              ))}
            </ul>
          </section>
        )}
      </div>
      <ConfirmDialog
        open={confirmRemove}
        title="Kapitel vom Gerät entfernen?"
        confirmLabel="Entfernen"
        danger
        onConfirm={() => void remove()}
        onCancel={() => setConfirmRemove(false)}
      >
        „{deck.name}“ und dein Lernstand darin werden von diesem Gerät gelöscht. Du kannst das Kapitel jederzeit neu laden, fängst dann aber von vorne an.
      </ConfirmDialog>
    </>
  );
}

function TopicList({ chapterId, topics, progress }: { chapterId: string; topics: GrammarCard[]; progress: Map<string, CardProgress> }) {
  return (
    <ul className="flex flex-col gap-2">
      {topics.map((t, i) => (
        <li key={t.id}>
          <Link
            to={topicPath(chapterId, t.libraryTopicId!)}
            className="flex items-center gap-3 rounded-2xl bg-white p-3 shadow-sm ring-1 ring-slate-200 transition hover:ring-primary-500 dark:bg-slate-900 dark:ring-slate-800"
          >
            <span className="w-5 shrink-0 text-sm font-semibold text-slate-400 tabular-nums dark:text-slate-500">{i + 1}</span>
            <span className="min-w-0 flex-1 font-medium">{t.name}</span>
            <StatusChip status={topicStatus(progress.get(t.id))} />
            <Icon name="chevronRight" className="size-5 shrink-0 text-slate-500 dark:text-slate-400" />
          </Link>
        </li>
      ))}
    </ul>
  );
}

