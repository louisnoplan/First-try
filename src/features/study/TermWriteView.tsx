import { useEffect, useId, useRef, useState, type FormEvent } from 'react';
import { Button } from '@/components/Button';
import { TERM_SELF_SCORES } from '@/domain/srs/scoring';
import type { TermCard } from '@/domain/types';
import type { Question, SubmitResult } from './useStudySession';
import { WRITE_PROMPT_LABEL } from './labels';
import { EventNote } from './EventNote';

type Phase = 'input' | 'rate' | { done: SubmitResult };

/**
 * Begriff erklären. Bis zur KI-Bewertung (Schritt 7) vergleicht man selbst mit
 * der hinterlegten Erklärung und schätzt sich ein; „Größtenteils“ = richtig.
 */
export function TermWriteView({
  question,
  onSubmit,
  onNext,
}: {
  question: Extract<Question, { type: 'write' }>;
  onSubmit: (score: number) => Promise<SubmitResult>;
  onNext: () => void;
}) {
  const card = question.card as TermCard;
  const [answer, setAnswer] = useState('');
  const [phase, setPhase] = useState<Phase>('input');
  const [busy, setBusy] = useState(false);
  const id = useId();
  const nextRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (typeof phase === 'object') nextRef.current?.focus();
  }, [phase]);

  const finish = async (score: number) => {
    setBusy(true);
    const result = await onSubmit(score);
    setBusy(false);
    if (result.events.some((e) => e !== 'started')) setPhase({ done: result });
    else onNext();
  };

  const reveal = (e?: FormEvent) => {
    e?.preventDefault();
    setPhase('rate');
  };

  const header = (
    <div className="rounded-3xl bg-white p-6 text-center shadow-sm ring-1 ring-slate-200 dark:bg-slate-900 dark:ring-slate-800">
      <div className="flex items-center justify-between text-sm text-slate-500 dark:text-slate-400">
        <span>{WRITE_PROMPT_LABEL['term→expl']}</span>
        <span className="rounded-full bg-primary-50 px-2 py-0.5 text-xs font-medium text-primary-700 dark:bg-slate-800 dark:text-primary-300">
          Begriff
        </span>
      </div>
      <p className="mt-5 mb-2 text-3xl leading-tight font-semibold break-words">{card.term}</p>
      {card.aliases && card.aliases.length > 0 && (
        <p className="text-sm text-slate-500 dark:text-slate-400">auch: {card.aliases.join(', ')}</p>
      )}
    </div>
  );

  if (phase === 'input') {
    return (
      <form onSubmit={reveal} className="flex flex-1 flex-col gap-4">
        {header}
        <div className="flex flex-col gap-1.5">
          <label htmlFor={id} className="text-sm font-medium text-slate-700 dark:text-slate-300">
            Deine Erklärung
          </label>
          <textarea
            id={id}
            autoFocus
            rows={5}
            value={answer}
            onChange={(e) => setAnswer(e.target.value)}
            placeholder="Erkläre den Begriff in eigenen Worten"
            className="min-h-36 w-full rounded-xl bg-white px-4 py-3 text-base ring-1 ring-slate-300 placeholder:text-slate-400 focus:ring-2 focus:ring-primary-500 focus:outline-none dark:bg-slate-950 dark:ring-slate-700"
          />
        </div>
        <div className="mt-auto grid grid-cols-[auto_1fr] gap-3">
          <Button variant="secondary" disabled={busy} onClick={() => void finish(0)}>
            Weiß ich nicht
          </Button>
          <Button type="submit" disabled={!answer.trim()}>
            Vergleichen
          </Button>
        </div>
      </form>
    );
  }

  if (typeof phase === 'object') {
    return (
      <div className="flex flex-1 flex-col gap-4">
        {header}
        <EventNote events={phase.done.events} />
        <Button ref={nextRef} block className="mt-auto" onClick={onNext}>
          Weiter
        </Button>
      </div>
    );
  }

  return (
    <div className="flex flex-1 flex-col gap-4">
      {header}
      <div className="space-y-4 rounded-2xl bg-white p-4 ring-1 ring-slate-200 dark:bg-slate-900 dark:ring-slate-800">
        <div>
          <p className="text-sm text-slate-500 dark:text-slate-400">Deine Erklärung</p>
          <p className="whitespace-pre-wrap">{answer.trim()}</p>
        </div>
        <div>
          <p className="text-sm text-slate-500 dark:text-slate-400">Hinterlegte Erklärung</p>
          <p className="font-medium whitespace-pre-wrap">{card.explanation}</p>
        </div>
      </div>
      <p className="text-center text-sm text-slate-600 dark:text-slate-300">Wie gut trifft deine Erklärung den Kern?</p>
      <div className="mt-auto grid grid-cols-2 gap-2">
        {TERM_SELF_SCORES.map((r) => (
          <Button
            key={r.label}
            variant={r.score >= 7 ? 'primary' : 'secondary'}
            disabled={busy}
            onClick={() => void finish(r.score)}
            className="px-2"
          >
            {r.label}
          </Button>
        ))}
      </div>
      <p className="text-center text-xs text-slate-500 dark:text-slate-400">Bald bewertet das die KI mit Punktzahl und Feedback.</p>
    </div>
  );
}
