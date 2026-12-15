import { useEffect, useMemo, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router';
import { Button } from '@/components/Button';
import { ConfirmDialog } from '@/components/ConfirmDialog';
import { EmptyState } from '@/components/EmptyState';
import { Icon } from '@/components/Icon';
import { OfflineBanner } from '@/components/OfflineBanner';
import { Skeleton } from '@/components/Skeleton';
import type { StudyScope } from '@/data/study';
import type { Mode } from '@/domain/types';
import { useStudySession } from './useStudySession';
import { McQuestionView } from './McQuestionView';
import { WriteQuestionView } from './WriteQuestionView';
import { TermWriteView } from './TermWriteView';
import { useDismissToast } from '@/components/Toast';
import { SessionSummaryView } from './SessionSummaryView';

/** Zusätzliche neue Karten, wenn das Tageskontingent aufgebraucht ist */
const EXTRA_NEW = 10;

function scopeFrom(params: URLSearchParams): StudyScope | null {
  const deckId = params.get('stapel');
  if (deckId) return { kind: 'deck', deckId };
  const mode = params.get('modus');
  if (mode === 'vocab' || mode === 'terms') return { kind: 'mode', mode: mode as Mode };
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
  const { phase, start, submit, defer, next, acceptAsAlternative } = useStudySession(scope);
  const [confirmExit, setConfirmExit] = useState(false);
  const dismissToast = useDismissToast();
  // Meldungen anderer Seiten (z. B. „Importiert“) würden die Antworten verdecken
  useEffect(dismissToast, [dismissToast]);
  const backPath = scope.kind === 'deck' ? `/stapel/${scope.deckId}` : scope.mode === 'vocab' ? '/vokabeln' : '/begriffe';

  const leave = () => {
    const idx = (window.history.state as { idx?: number } | null)?.idx ?? 0;
    if (idx > 0) void navigate(-1);
    else void navigate(backPath, { replace: true });
  };
  const exit = () => (phase.kind === 'question' && phase.position > 1 ? setConfirmExit(true) : leave());

  const progress = phase.kind === 'question' ? (phase.position - 1) / phase.total : phase.kind === 'finished' ? 1 : 0;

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
          <span className="min-w-12 text-right text-sm text-slate-500 tabular-nums dark:text-slate-400">
            {phase.kind === 'question' ? `${phase.position}/${phase.total}` : ''}
          </span>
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
        {phase.kind === 'question' &&
          (phase.question.type === 'mc' ? (
            <McQuestionView
              key={`${phase.position}-${phase.question.card.id}`}
              question={phase.question}
              onSubmit={(score) => submit(phase.question, 'mc', score)}
              onNext={next}
            />
          ) : phase.question.card.kind === 'term' ? (
            <TermWriteView
              key={`${phase.position}-${phase.question.card.id}`}
              question={phase.question}
              onSubmit={(score, graded) => submit(phase.question, 'write', score, graded)}
              onDefer={(payload) => defer(phase.question, payload)}
              onNext={next}
            />
          ) : (
            <WriteQuestionView
              key={`${phase.position}-${phase.question.card.id}`}
              question={phase.question}
              onSubmit={(score, graded) => submit(phase.question, 'write', score, graded)}
              onDefer={(payload) => defer(phase.question, payload)}
              onNext={next}
              onAcceptAlternative={(value) => acceptAsAlternative(phase.question, value)}
            />
          ))}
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
