import { Link, useNavigate, useParams } from 'react-router';
import { PageHeader } from '@/components/PageHeader';
import { EmptyState } from '@/components/EmptyState';
import { Button } from '@/components/Button';
import { Icon } from '@/components/Icon';
import { Skeleton } from '@/components/Skeleton';
import { useToast } from '@/components/Toast';
import { cards as cardRepo } from '@/data/repositories';
import { languageInfo } from '@/domain/languages';
import { LIBRARY_LANGUAGE } from '@/domain/library/chapter';
import { topicStatus } from '@/domain/library/status';
import { GrammarUnderstand } from '../study/GrammarUnderstand';
import { TopicOverview } from '../study/lesson/parts';
import { useAppSetting } from '@/data/appSettings';
import { lessonKind } from '@/domain/grammar/lesson';
import { studyPath } from '../study/paths';
import { StatusChip, useChapter } from './ChapterPage';
import { chapterPath } from './paths';

/** Route /sprachen/englisch/grammatik/:kapitel/:thema – Regel nachlesen, Thema einzeln lernen */
export function TopicPage() {
  const { kapitel = '', thema } = useParams();
  const chapter = useChapter(kapitel);
  const navigate = useNavigate();
  const toast = useToast();
  const de = useAppSetting('grammarExplainDe');
  const topic = chapter?.topics.find((t) => t.libraryTopicId === thema);

  if (chapter === undefined) {
    return (
      <>
        <PageHeader title="Thema" back={chapterPath(kapitel)} />
        <div className="mx-auto max-w-xl px-4 pt-2">
          <Skeleton className="h-64" />
        </div>
      </>
    );
  }
  if (!chapter || !topic) {
    return (
      <>
        <PageHeader title="Thema" back={chapterPath(kapitel)} />
        <EmptyState
          icon="grammar"
          title="Thema nicht gefunden"
          action={
            <Link to={chapterPath(kapitel)} className="font-medium text-primary-600 dark:text-primary-400">
              Zum Kapitel
            </Link>
          }
        />
      </>
    );
  }

  const progress = chapter.progress.get(topic.id);
  const status = topicStatus(progress);
  const refresh = !!progress && lessonKind(progress) === 'refresh';
  return (
    <>
      <PageHeader title={topic.name} back={chapterPath(kapitel)} />
      <div className="mx-auto flex max-w-xl flex-col gap-4 px-4 pb-24">
        <div className="flex items-center gap-2 text-sm text-slate-500 dark:text-slate-400">
          <span className="min-w-0 flex-1 truncate">{chapter.deck.name}</span>
          <StatusChip status={status} />
        </div>
        {topic.obsolete && (
          <div className="rounded-xl bg-amber-50 px-3 py-2 text-sm text-amber-800 dark:bg-amber-950 dark:text-amber-300">
            Dieses Thema ist veraltet – es gehört nicht mehr zum Kapitel.
            <Button
              variant="danger"
              className="mt-2 min-h-10! w-full text-sm"
              onClick={() =>
                void cardRepo.remove(topic.id).then(() => {
                  toast({ message: `„${topic.name}“ gelöscht` });
                  void navigate(chapterPath(kapitel), { replace: true });
                })
              }
            >
              Thema löschen
            </Button>
          </div>
        )}
        <Button block onClick={() => void navigate(studyPath({ kind: 'topic', cardId: topic.id }))}>
          <Icon name="play" className="size-5" />
          {topic.intro ? (refresh ? 'Jetzt auffrischen' : 'Lektion starten') : 'Dieses Thema lernen'}
        </Button>
        {topic.intro ? (
          <TopicOverview card={topic} de={de} />
        ) : (
          <section className="rounded-2xl bg-white p-4 shadow-sm ring-1 ring-slate-200 dark:bg-slate-900 dark:ring-slate-800">
            <GrammarUnderstand card={topic} lang={languageInfo(LIBRARY_LANGUAGE).code} />
          </section>
        )}
      </div>
    </>
  );
}
