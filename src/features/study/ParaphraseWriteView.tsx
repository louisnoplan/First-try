import { useEffect, useId, useRef, useState, type FormEvent } from 'react';
import { Button } from '@/components/Button';
import { scoreParaphraseOnly } from '@/domain/srs/scoring';
import type { ReviewLog, VocabCard } from '@/domain/types';
import { gradeVocab, useAiAvailability, type VocabGradeRequest, type VocabGradeResponse } from '@/data/aiGrading';
import type { OutboxPayload } from '@/data/outbox';
import { AiRequestError } from '@/lib/aiClient';
import type { Question, SubmitResult } from './useStudySession';
import { directionBadge, writePromptLabel } from './labels';
import { EventNote } from './EventNote';
import { AiFeedback, GradingSpinner, Note, ScoreBadge } from './AiNotes';

const inputClass =
  'w-full rounded-xl bg-white px-4 py-3 ring-1 ring-slate-300 placeholder:text-slate-400 focus:ring-2 focus:ring-primary-500 focus:outline-none dark:bg-slate-950 dark:ring-slate-700';

/** Selbsteinschätzung ohne KI („Passt“ = richtig, „Teilweise“ knapp darunter) */
const SELF_RATINGS = [
  { label: 'Passt', score: 10, variant: 'primary' },
  { label: 'Teilweise', score: 5, variant: 'secondary' },
  { label: 'Daneben', score: 0, variant: 'secondary' },
] as const;

type Phase =
  | { kind: 'input' }
  | { kind: 'grading' }
  | { kind: 'result'; ai?: VocabGradeResponse; aiError?: string; canDefer: boolean; skipped: boolean }
  | { kind: 'done'; result: SubmitResult };

/**
 * „Wort → Umschreibung“: Wort in der Fremdsprache gezeigt, die Umschreibung in
 * der Fremdsprache wird geschrieben und von der KI bewertet (sonst Selbsteinschätzung).
 */
export function ParaphraseWriteView({
  question,
  onSubmit,
  onDefer,
  onNext,
}: {
  question: Extract<Question, { type: 'write' }>;
  onSubmit: (score: number, graded: ReviewLog['graded']) => Promise<SubmitResult>;
  onDefer: (payload: OutboxPayload) => Promise<void>;
  onNext: () => void;
}) {
  const card = question.card as VocabCard;
  const { lang } = question;
  const foreign = lang.code || undefined;
  const reference = card.enParaphrase ?? '';
  const ai = useAiAvailability();
  const [text, setText] = useState('');
  const [phase, setPhase] = useState<Phase>({ kind: 'input' });
  const [busy, setBusy] = useState(false);
  const id = useId();
  const nextRef = useRef<HTMLButtonElement>(null);
  const typed = text.trim();

  useEffect(() => {
    if (phase.kind === 'result' || phase.kind === 'done') nextRef.current?.focus();
  }, [phase.kind]);

  const request: VocabGradeRequest = {
    direction: 'en→para',
    ...(lang.english !== 'English' && { language: lang.english }),
    prompt: card.en,
    accepted: card.de.length ? card.de : card.en,
    referenceParaphrase: reference,
    paraphrase: typed,
  };

  const check = async (e?: FormEvent) => {
    e?.preventDefault();
    if (!typed) return;
    if (ai === 'off') return setPhase({ kind: 'result', canDefer: false, skipped: false });
    if (ai === 'offline') return setPhase({ kind: 'result', canDefer: true, skipped: false });
    setPhase({ kind: 'grading' });
    try {
      setPhase({ kind: 'result', ai: await gradeVocab(request), canDefer: false, skipped: false });
    } catch (err) {
      if (!(err instanceof AiRequestError)) throw err;
      const offline = err.kind === 'offline' || err.kind === 'timeout';
      setPhase({ kind: 'result', aiError: err.message, canDefer: offline, skipped: false });
    }
  };

  const finish = async (score: number, graded: ReviewLog['graded']) => {
    setBusy(true);
    const result = await onSubmit(score, graded);
    setBusy(false);
    if (result.events.some((ev) => ev !== 'started')) setPhase({ kind: 'done', result });
    else onNext();
  };

  const defer = async () => {
    setBusy(true);
    await onDefer({ kind: 'vocab', request, translationCorrect: true, hasParaphrase: true, paraphraseOnly: true });
    setBusy(false);
    onNext();
  };

  const header = (
    <div className="rounded-3xl bg-white p-6 text-center shadow-sm ring-1 ring-slate-200 dark:bg-slate-900 dark:ring-slate-800">
      <div className="flex items-center justify-between gap-2 text-sm text-slate-500 dark:text-slate-400">
        <span className="text-left">{writePromptLabel('en→para', lang)}</span>
        <span className="shrink-0 rounded-full bg-primary-50 px-2 py-0.5 text-xs font-medium text-primary-700 dark:bg-slate-800 dark:text-primary-300">
          {directionBadge('en→para', lang)}
        </span>
      </div>
      <p lang={foreign} className="mt-5 mb-3 text-3xl leading-tight font-semibold break-words">
        {card.en.join(', ')}
      </p>
    </div>
  );

  if (phase.kind === 'input' || phase.kind === 'grading') {
    const grading = phase.kind === 'grading';
    return (
      <form onSubmit={(e) => void check(e)} className="flex flex-1 flex-col gap-4">
        {header}
        <div className="flex flex-col gap-1.5">
          <label htmlFor={id} className="text-sm font-medium text-slate-700 dark:text-slate-300">
            Umschreibung auf {lang.name}
          </label>
          <textarea
            id={id}
            className={`${inputClass} min-h-28 text-base`}
            lang={foreign}
            rows={4}
            autoFocus
            value={text}
            readOnly={grading}
            onChange={(e) => setText(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && !e.shiftKey) {
                e.preventDefault();
                void check();
              }
            }}
            placeholder={`Was bedeutet das Wort? Auf ${lang.name}, in eigenen Worten`}
            autoCapitalize="sentences"
            spellCheck={false}
          />
        </div>
        {grading && <GradingSpinner />}
        <div className="mt-auto grid grid-cols-[auto_1fr] gap-3">
          <Button variant="secondary" disabled={grading} onClick={() => setPhase({ kind: 'result', canDefer: false, skipped: true })}>
            Weiß ich nicht
          </Button>
          <Button type="submit" disabled={!typed} loading={grading}>
            Prüfen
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

  const score = phase.ai?.paraphraseScore ?? null;
  const needsSelfRating = !phase.skipped && score === null;

  return (
    <div className="flex flex-1 flex-col gap-4">
      {header}
      <div className="space-y-3 rounded-2xl bg-white p-4 ring-1 ring-slate-200 dark:bg-slate-900 dark:ring-slate-800">
        <div className="flex items-start justify-between gap-3">
          <div>
            <p className="text-sm text-slate-500 dark:text-slate-400">Deine Umschreibung</p>
            <p lang={foreign} className="whitespace-pre-wrap">
              {typed && !phase.skipped ? typed : <span className="text-slate-500 italic dark:text-slate-400">– keine –</span>}
            </p>
          </div>
          {score !== null && <ScoreBadge score={score} label="Umschreibung" />}
        </div>
        <div>
          <p className="text-sm text-slate-500 dark:text-slate-400">Beispiel</p>
          <p lang={foreign} className="font-medium">
            {reference}
          </p>
        </div>
        {card.de.length > 0 && (
          <div>
            <p className="text-sm text-slate-500 dark:text-slate-400">Deutsch</p>
            <p lang="de">{card.de.join(', ')}</p>
          </div>
        )}
        {needsSelfRating && <p className="text-sm text-slate-600 dark:text-slate-300">Trifft deine Umschreibung die Bedeutung?</p>}
      </div>

      {phase.ai && <AiFeedback text={phase.ai.feedback} />}
      {phase.aiError && <Note>KI-Bewertung nicht möglich: {phase.aiError} Bitte schätze dich selbst ein.</Note>}
      {phase.canDefer && !phase.aiError && <Note>Du bist offline. Die KI kann deine Umschreibung bewerten, sobald du wieder online bist.</Note>}

      <div className="mt-auto flex flex-col gap-3">
        {phase.canDefer && (
          <Button variant="secondary" block disabled={busy} onClick={() => void defer()}>
            Später von der KI bewerten lassen
          </Button>
        )}
        {phase.skipped ? (
          <Button ref={nextRef} block loading={busy} onClick={() => void finish(0, 'local')}>
            Weiter
          </Button>
        ) : needsSelfRating ? (
          <div className="grid grid-cols-3 gap-2">
            {SELF_RATINGS.map((s, i) => (
              <Button
                key={s.label}
                ref={i === 0 ? nextRef : undefined}
                variant={s.variant}
                disabled={busy}
                onClick={() => void finish(scoreParaphraseOnly(s.score), 'local')}
                className="px-2"
              >
                {s.label}
              </Button>
            ))}
          </div>
        ) : score !== null && score >= 7 ? (
          <div className="grid grid-cols-[auto_1fr] gap-3">
            <Button variant="secondary" disabled={busy} onClick={() => void finish(scoreParaphraseOnly(score, true), 'ai')}>
              War schwer
            </Button>
            <Button ref={nextRef} loading={busy} onClick={() => void finish(scoreParaphraseOnly(score), 'ai')}>
              Weiter
            </Button>
          </div>
        ) : (
          <Button ref={nextRef} block loading={busy} onClick={() => void finish(scoreParaphraseOnly(score ?? 0), 'ai')}>
            Weiter
          </Button>
        )}
      </div>
    </div>
  );
}
