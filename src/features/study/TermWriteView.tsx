import { useEffect, useId, useRef, useState, type FormEvent } from 'react';
import { Button } from '@/components/Button';
import { TERM_SELF_SCORES } from '@/domain/srs/scoring';
import type { ReviewLog, TermCard } from '@/domain/types';
import { gradeTerm, useAiAvailability, type TermGradeRequest, type TermGradeResponse } from '@/data/aiGrading';
import type { OutboxPayload } from '@/data/outbox';
import { AiRequestError } from '@/lib/aiClient';
import type { Question, SubmitResult } from './useStudySession';

import { EventNote } from './EventNote';
import { AiFeedback, GradingSpinner, Note, ScoreBadge } from './AiNotes';

type Phase =
  | { kind: 'input' }
  | { kind: 'grading' }
  /** Ergebnis der KI */
  | { kind: 'graded'; ai: TermGradeResponse }
  /** Selbsteinschätzung (keine KI, Fehler oder offline) */
  | { kind: 'rate'; error?: string; canDefer: boolean }
  | { kind: 'done'; result: SubmitResult };

/** Begriff erklären: KI-Score 0–10 mit Feedback; ohne KI Selbsteinschätzung. */
export function TermWriteView({
  question,
  onSubmit,
  onDefer,
  onNext,
  card: cardOverride,
  label,
  badge,
}: {
  question: Question;
  onSubmit: (score: number, graded: ReviewLog['graded']) => Promise<SubmitResult>;
  onDefer: (payload: OutboxPayload) => Promise<void>;
  onNext: () => void;
  /** Für Grammatik („Regel erklären“): Inhalt als Begriff */
  card?: Pick<TermCard, 'term' | 'explanation' | 'aliases'>;
  label?: string;
  badge?: string;
}) {
  const card = cardOverride ?? (question.card as TermCard);
  const ai = useAiAvailability();
  const [answer, setAnswer] = useState('');
  const [phase, setPhase] = useState<Phase>({ kind: 'input' });
  const [busy, setBusy] = useState(false);
  const id = useId();
  const nextRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (phase.kind === 'graded' || phase.kind === 'done') nextRef.current?.focus();
  }, [phase.kind]);

  const request = (): TermGradeRequest => ({
    term: card.term,
    aliases: card.aliases?.length ? card.aliases : undefined,
    reference: card.explanation,
    answer: answer.trim(),
  });

  const finish = async (score: number, graded: ReviewLog['graded']) => {
    setBusy(true);
    const result = await onSubmit(score, graded);
    setBusy(false);
    if (result.events.some((e) => e !== 'started')) setPhase({ kind: 'done', result });
    else onNext();
  };

  const check = async (e?: FormEvent) => {
    e?.preventDefault();
    if (ai === 'off') return setPhase({ kind: 'rate', canDefer: false });
    if (ai === 'offline') return setPhase({ kind: 'rate', canDefer: true });
    setPhase({ kind: 'grading' });
    try {
      setPhase({ kind: 'graded', ai: await gradeTerm(request()) });
    } catch (err) {
      if (!(err instanceof AiRequestError)) throw err;
      setPhase({ kind: 'rate', error: err.message, canDefer: err.kind === 'offline' || err.kind === 'timeout' });
    }
  };

  const defer = async () => {
    setBusy(true);
    await onDefer({ kind: 'term', request: request() });
    setBusy(false);
    onNext();
  };

  const header = (
    <div className="rounded-3xl bg-white p-6 text-center shadow-sm ring-1 ring-slate-200 dark:bg-slate-900 dark:ring-slate-800">
      <div className="flex items-center justify-between text-sm text-slate-500 dark:text-slate-400">
        <span>{label ?? 'Erkläre den Begriff'}</span>
        <span className="rounded-full bg-primary-50 px-2 py-0.5 text-xs font-medium text-primary-700 dark:bg-slate-800 dark:text-primary-300">
          {badge ?? 'Begriff'}
        </span>
      </div>
      <p className="mt-5 mb-2 text-3xl leading-tight font-semibold break-words">{card.term}</p>
      {card.aliases && card.aliases.length > 0 && (
        <p className="text-sm text-slate-500 dark:text-slate-400">auch: {card.aliases.join(', ')}</p>
      )}
    </div>
  );

  if (phase.kind === 'input' || phase.kind === 'grading') {
    const grading = phase.kind === 'grading';
    return (
      <form onSubmit={(e) => void check(e)} className="flex flex-1 flex-col gap-4">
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
            readOnly={grading}
            onChange={(e) => setAnswer(e.target.value)}
            placeholder="Erkläre den Begriff in eigenen Worten"
            className="min-h-36 w-full rounded-xl bg-white px-4 py-3 text-base ring-1 ring-slate-300 placeholder:text-slate-400 focus:ring-2 focus:ring-primary-500 focus:outline-none dark:bg-slate-950 dark:ring-slate-700"
          />
        </div>
        {grading && <GradingSpinner />}
        <div className="mt-auto grid grid-cols-[auto_1fr] gap-3">
          <Button variant="secondary" disabled={busy || grading} onClick={() => void finish(0, 'local')}>
            Weiß ich nicht
          </Button>
          <Button type="submit" disabled={!answer.trim()} loading={grading}>
            {ai === 'ready' ? 'Prüfen' : 'Vergleichen'}
          </Button>
        </div>
      </form>
    );
  }

  if (phase.kind === 'done') {
    return (
      <div className="flex flex-1 flex-col gap-4">
        {header}
        <EventNote events={phase.result.events} />
        <Button ref={nextRef} block className="mt-auto" onClick={onNext}>
          Weiter
        </Button>
      </div>
    );
  }

  const comparison = (
    <div className="space-y-4 rounded-2xl bg-white p-4 ring-1 ring-slate-200 dark:bg-slate-900 dark:ring-slate-800">
      <div className="flex items-start justify-between gap-3">
        <div>
          <p className="text-sm text-slate-500 dark:text-slate-400">Deine Erklärung</p>
          <p className="whitespace-pre-wrap">{answer.trim()}</p>
        </div>
        {phase.kind === 'graded' && <ScoreBadge score={phase.ai.score} label="Bewertung" />}
      </div>
      <div>
        <p className="text-sm text-slate-500 dark:text-slate-400">Hinterlegte Erklärung</p>
        <p className="font-medium whitespace-pre-wrap">{card.explanation}</p>
      </div>
    </div>
  );

  if (phase.kind === 'graded') {
    const { ai: res } = phase;
    return (
      <div className="flex flex-1 flex-col gap-4">
        {header}
        {comparison}
        <AiFeedback text={res.feedback} />
        {(res.missing.length > 0 || res.wrong.length > 0) && (
          <div className="space-y-2 text-[0.95rem]">
            {res.missing.length > 0 && (
              <div>
                <p className="font-medium">Es fehlt:</p>
                <ul className="list-disc pl-5 text-slate-700 dark:text-slate-300">
                  {res.missing.map((m) => (
                    <li key={m}>{m}</li>
                  ))}
                </ul>
              </div>
            )}
            {res.wrong.length > 0 && (
              <div>
                <p className="font-medium">Stimmt nicht ganz:</p>
                <ul className="list-disc pl-5 text-slate-700 dark:text-slate-300">
                  {res.wrong.map((m) => (
                    <li key={m}>{m}</li>
                  ))}
                </ul>
              </div>
            )}
          </div>
        )}
        <Button ref={nextRef} block className="mt-auto" loading={busy} onClick={() => void finish(res.score, 'ai')}>
          Weiter
        </Button>
      </div>
    );
  }

  return (
    <div className="flex flex-1 flex-col gap-4">
      {header}
      {comparison}
      {phase.error && <Note>KI-Bewertung nicht möglich: {phase.error} Bitte schätze dich selbst ein.</Note>}
      {phase.canDefer && !phase.error && <Note>Du bist offline. Die KI kann deine Erklärung bewerten, sobald du wieder online bist – oder du schätzt dich selbst ein.</Note>}
      <p className="text-center text-sm text-slate-600 dark:text-slate-300">Wie gut trifft deine Erklärung den Kern?</p>
      <div className="mt-auto flex flex-col gap-3">
        {phase.canDefer && (
          <Button variant="secondary" block disabled={busy} onClick={() => void defer()}>
            Später von der KI bewerten lassen
          </Button>
        )}
        <div className="grid grid-cols-2 gap-2">
          {TERM_SELF_SCORES.map((r) => (
            <Button key={r.label} variant={r.score >= 7 ? 'primary' : 'secondary'} disabled={busy} onClick={() => void finish(r.score, 'local')} className="px-2">
              {r.label}
            </Button>
          ))}
        </div>
      </div>
    </div>
  );
}
