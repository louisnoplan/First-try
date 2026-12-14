import { useEffect, useState } from 'react';
import { Button } from '@/components/Button';
import { Icon } from '@/components/Icon';
import { MC_SCORE } from '@/domain/srs/scoring';
import type { Question, SubmitResult } from './useStudySession';
import { DIRECTION_BADGE, MC_PROMPT_LABEL } from './labels';
import { EventNote } from './EventNote';

const AUTO_ADVANCE_MS = 900;

export function McQuestionView({
  question,
  onSubmit,
  onNext,
}: {
  question: Extract<Question, { type: 'mc' }>;
  onSubmit: (score: number) => Promise<SubmitResult>;
  onNext: () => void;
}) {
  const { mc } = question;
  const [picked, setPicked] = useState<number | null>(null);
  const [result, setResult] = useState<SubmitResult | null>(null);

  // Richtig ⇒ automatisch weiter (außer bei Stufenwechsel, der kurz gezeigt wird)
  useEffect(() => {
    if (!result?.correct) return;
    const t = setTimeout(onNext, result.events.length ? AUTO_ADVANCE_MS * 2 : AUTO_ADVANCE_MS);
    return () => clearTimeout(t);
  }, [result, onNext]);

  const pick = async (i: number) => {
    if (picked !== null) return;
    setPicked(i);
    setResult(await onSubmit(i === mc.correctIndex ? MC_SCORE.correct : MC_SCORE.wrong));
  };

  const optionClass = (i: number) => {
    const base =
      'flex min-h-14 w-full items-center gap-3 rounded-2xl px-4 py-3 text-left text-[1.05rem] ring-1 transition-colors';
    if (picked === null)
      return `${base} bg-white ring-slate-200 hover:bg-primary-50 active:bg-primary-100 dark:bg-slate-900 dark:ring-slate-700 dark:hover:bg-slate-800`;
    if (i === mc.correctIndex)
      return `${base} bg-emerald-50 font-medium text-emerald-900 ring-2 ring-emerald-500 dark:bg-emerald-950/60 dark:text-emerald-100`;
    if (i === picked) return `${base} bg-red-50 text-red-900 ring-2 ring-red-500 dark:bg-red-950/60 dark:text-red-100`;
    return `${base} bg-white opacity-50 ring-slate-200 dark:bg-slate-900 dark:ring-slate-800`;
  };

  return (
    <div className="flex flex-1 flex-col gap-4">
      <div className="rounded-3xl bg-white p-6 text-center shadow-sm ring-1 ring-slate-200 dark:bg-slate-900 dark:ring-slate-800">
        <div className="flex items-center justify-between text-sm text-slate-500 dark:text-slate-400">
          <span>{MC_PROMPT_LABEL[mc.variant]}</span>
          <span className="rounded-full bg-primary-50 px-2 py-0.5 text-xs font-medium text-primary-700 dark:bg-slate-800 dark:text-primary-300">
            {DIRECTION_BADGE[mc.direction]}
          </span>
        </div>
        <p lang={mc.promptLang} className="mt-5 mb-3 text-3xl leading-tight font-semibold break-words">
          {mc.prompt}
        </p>
      </div>

      <ul className="mt-auto flex flex-col gap-2.5" aria-label="Antworten">
        {mc.options.map((o, i) => (
          <li key={o.cardId + i}>
            <button type="button" lang={mc.answerLang} disabled={picked !== null} onClick={() => void pick(i)} className={optionClass(i)}>
              <span className="flex-1">{o.text}</span>
              {picked !== null && i === mc.correctIndex && <Icon name="check" className="size-5 shrink-0" />}
              {picked === i && i !== mc.correctIndex && <Icon name="x" className="size-5 shrink-0" />}
            </button>
          </li>
        ))}
      </ul>

      {result && <EventNote events={result.events} />}
      {result && !result.correct && (
        <Button block onClick={onNext} autoFocus>
          Weiter
        </Button>
      )}
    </div>
  );
}
