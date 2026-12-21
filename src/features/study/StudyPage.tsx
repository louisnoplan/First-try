import { useEffect, useMemo, useState } from 'react';
import { LIBRARY_LANGUAGE } from '@/domain/library/chapter';
import { useNavigate, useSearchParams } from 'react-router';
import { Button } from '@/components/Button';
import { ConfirmDialog } from '@/components/ConfirmDialog';
import { EmptyState } from '@/components/EmptyState';
import { Icon } from '@/components/Icon';
import { OfflineBanner } from '@/components/OfflineBanner';
import { Skeleton } from '@/components/Skeleton';
import type { StudyScope } from '@/data/study';
import type { Mode } from '@/domain/types';
import { useStudySession, type Question } from './useStudySession';
import type { OutboxPayload } from '@/data/outbox';
import type { ReviewLog } from '@/domain/types';
import { McQuestionView } from './McQuestionView';
import { WriteQuestionView } from './WriteQuestionView';
import { TermWriteView } from './TermWriteView';
import { ParaphraseWriteView } from './ParaphraseWriteView';
import { useDismissToast } from '@/components/Toast';
import { SessionSummaryView } from './SessionSummaryView';
import { GrammarIntroView } from './GrammarIntroView';
import { GrammarWriteView } from './GrammarWriteView';
import { GrammarLessonView } from './lesson/GrammarLessonView';
import { deckListPath } from './paths';
import { grammarReference } from '@/domain/grammar/tasks';

/** Zusätzliche neue Karten, wenn das Tageskontingent aufgebraucht ist */
const EXTRA_NEW = 10;

function scopeFrom(params: URLSearchParams): StudyScope | null {
  const deckId = params.get('stapel');
  if (deckId) return { kind: 'deck', deckId };
  const cardId = params.get('thema');
  if (cardId) return { kind: 'topic', cardId };
  const mode = params.get('modus');
  if (mode === 'vocab' || mode === 'terms' || mode === 'grammar') {
    const language = params.get('sprache') ?? undefined;
    return { kind: 'mode', mode: mode as Mode, ...(language && mode !== 'terms' && { language }) };
  }
  return null;
}

export function StudyPage() {
  const [params] = useSearchParams();
  const scope = useMemo(() => scopeFrom(params), [params]);
  if (!scope) return <EmptyState icon="layers" title="Unbekannte Lernrunde" />;
  return <StudySession scope={scope} />;
}

function StudySession({ scope }: { scope: StudyScope }) {
  const navigate = useNavigate();
  const { phase, start, submit, defer, next, acceptAsAlternative, logTask, finishLesson } = useStudySession(scope);
  const [confirmExit, setConfirmExit] = useState(false);
  const dismissToast = useDismissToast();
  // Meldungen anderer Seiten (z. B. „Importiert“) würden die Antworten verdecken
  useEffect(dismissToast, [dismissToast]);
  const backPath =
    scope.kind === 'deck' ? `/stapel/${scope.deckId}` : scope.kind === 'topic' ? deckListPath('grammar', LIBRARY_LANGUAGE) : deckListPath(scope.mode, scope.language);

  const leave = () => {
    const idx = (window.history.state as { idx?: number } | null)?.idx ?? 0;
    if (idx > 0) void navigate(-1);
    else void navigate(backPath, { replace: true });
  };
  const exit = () => (phase.kind === 'question' && phase.step > 1 ? setConfirmExit(true) : leave());

  const progress = phase.kind === 'question' ? phase.done / phase.total : phase.kind === 'finished' ? 1 : 0;
  // Eine einzelne Lektion hat ihre eigene Schrittleiste – dann keinen zweiten Rundenbalken zeigen
  const soloLesson = phase.kind === 'question' && phase.question.type === 'lesson' && phase.total === 1;

  return (
    <div className="flex min-h-dvh flex-col">
      <OfflineBanner />
      <header className="pt-safe sticky top-0 z-10 bg-slate-50/90 backdrop-blur dark:bg-slate-950/90">
        <div className="mx-auto flex h-14 max-w-xl items-center gap-3 px-4">
          <button
            type="button"
            onClick={exit}
            aria-label="Lernrunde beenden"
            className="-ml-2 grid size-12 place-items-center rounded-xl hover:bg-slate-200/60 dark:hover:bg-slate-800"
          >
            <Icon name="x" />
          </button>
          {soloLesson ? <div className="flex-1" /> : (<>
          <div
            className="h-2 flex-1 overflow-hidden rounded-full bg-slate-200 dark:bg-slate-800"
            role="progressbar"
            aria-label="Fortschritt der Runde"
            aria-valuemin={0}
            aria-valuemax={100}
            aria-valuenow={Math.round(progress * 100)}
          >
            <div className="h-full rounded-full bg-primary-600 transition-[width] duration-300 dark:bg-primary-600" style={{ width: `${progress * 100}%` }} />
          </div>
          <span
            className="min-w-12 text-right text-sm text-slate-500 tabular-nums dark:text-slate-400"
            title="Geschaffte Karten von allen Karten dieser Runde"
            aria-label={phase.kind === 'question' ? `${phase.done} von ${phase.total} Karten geschafft` : undefined}
          >
            {phase.kind === 'question' ? `${phase.done}/${phase.total}` : ''}
          </span>
          </>)}
        </div>
      </header>

      <main className="mx-auto flex w-full max-w-xl flex-1 flex-col px-4 pt-2 pb-[max(1.5rem,env(safe-area-inset-bottom))]">
        <h1 className="sr-only">Lernrunde</h1>
        
        {phase.kind === 'loading' && (
          <div className="flex flex-1 flex-col gap-4" aria-busy="true" aria-label="Lädt">
            <Skeleton className="h-44" />
            <Skeleton className="mt-auto h-14" />
            <Skeleton className="h-14" />
          </div>
        )}
        {phase.kind === 'not-found' && (
          <EmptyState icon="layers" title="Stapel nicht gefunden" text="Vielleicht wurde er gelöscht." action={<Button onClick={() => navigate('/', { replace: true })}>Zur Startseite</Button>} />
        )}
        {phase.kind === 'empty' && (
          <EmptyState
            icon="check"
            title="Alles erledigt für heute"
            text={phase.hasNewLeft ? 'Für heute ist nichts mehr fällig. Du kannst aber zusätzliche neue Karten lernen.' : 'Für heute ist nichts mehr fällig. Schau morgen wieder vorbei!'}
            action={
              <div className="flex flex-col gap-3">
                {phase.hasNewLeft && <Button onClick={() => void start(EXTRA_NEW)}>{EXTRA_NEW} neue Karten lernen</Button>}
                <Button variant="secondary" onClick={leave}>
                  Zurück
                </Button>
              </div>
            }
          />
        )}
        {phase.kind === 'question' && <QuestionView key={`${phase.step}-${phase.question.card.id}`} q={phase.question} {...{ submit, defer, next, acceptAsAlternative, logTask, finishLesson }} />}
        {phase.kind === 'finished' && (
          <SessionSummaryView summary={phase.summary} moreAvailable={phase.moreAvailable} onContinue={() => void start()} onDone={leave} />
        )}
      </main>

      <ConfirmDialog
        open={confirmExit}
        title="Runde beenden?"
        confirmLabel="Beenden"
        onConfirm={leave}
        onCancel={() => setConfirmExit(false)}
      >
        Deine bisherigen Antworten sind gespeichert.
      </ConfirmDialog>
    </div>
  );
}

type Session = ReturnType<typeof useStudySession>;

/** Passende Ansicht je Fragetyp */
function QuestionView({
  q,
  submit,
  defer,
  next,
  acceptAsAlternative,
  logTask,
  finishLesson,
}: { q: Question } & Pick<Session, 'submit' | 'defer' | 'next' | 'acceptAsAlternative' | 'logTask' | 'finishLesson'>) {
  const onSubmit = (score: number, graded: ReviewLog['graded']) => submit(q, 'write', score, graded);
  const onDefer = (payload: OutboxPayload) => defer(q, payload);
  switch (q.type) {
    case 'lesson':
      return <GrammarLessonView question={q} logTask={logTask} finishLesson={finishLesson} onNext={next} />;
    case 'mc':
      return <McQuestionView question={q} onSubmit={(score) => submit(q, 'mc', score)} onNext={next} />;
    case 'intro':
      return <GrammarIntroView question={q} onSubmit={() => submit(q, 'intro', 10)} onNext={next} />;
    case 'grammar-write':
      if (q.task.kind === 'explain')
        return (
          <TermWriteView
            question={q}
            card={{ term: q.card.name, explanation: grammarReference(q.card) }}
            label="Erkläre: Wofür und wie gebildet?"
            badge="Grammatik"
            onSubmit={onSubmit}
            onDefer={onDefer}
            onNext={next}
          />
        );
      return <GrammarWriteView question={q} onSubmit={onSubmit} onDefer={onDefer} onNext={next} />;
    case 'write':
      if (q.direction === 'en→para') return <ParaphraseWriteView question={q} onSubmit={onSubmit} onDefer={onDefer} onNext={next} />;
      return q.card.kind === 'term' ? (
        <TermWriteView question={q} onSubmit={onSubmit} onDefer={onDefer} onNext={next} />
      ) : (
        <WriteQuestionView question={q} onSubmit={onSubmit} onDefer={onDefer} onNext={next} onAcceptAlternative={(value) => acceptAsAlternative(q, value)} />
      );
  }
}
