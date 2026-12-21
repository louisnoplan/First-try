import { useEffect, useState } from 'react';
import { Button } from '@/components/Button';
import { Icon } from '@/components/Icon';
import { MC_SCORE } from '@/domain/srs/scoring';
import type { McOption } from '@/domain/questions/mc';
import type { Question, SubmitResult } from './useStudySession';
import { directionBadge, langAttr, mcPromptLabel } from './labels';
import { EventNote } from './EventNote';

const AUTO_ADVANCE_MS = 900;

const optionClass = (state: 'open' | 'chosen' | 'correct' | 'wrong' | 'dim') => {
  const base = 'flex min-h-14 w-full items-center gap-3 rounded-2xl px-4 py-3 text-left text-[1.05rem] ring-1 transition-colors';
  switch (state) {
    case 'open':
      return `${base} bg-white ring-slate-200 hover:bg-primary-50 active:bg-primary-100 dark:bg-slate-900 dark:ring-slate-700 dark:hover:bg-slate-800`;
    case 'chosen':
      return `${base} bg-primary-50 font-medium text-primary-900 ring-2 ring-primary-500 dark:bg-slate-800 dark:text-primary-100`;
    case 'correct':
      return `${base} bg-emerald-50 font-medium text-emerald-900 ring-2 ring-emerald-500 dark:bg-emerald-950/60 dark:text-emerald-100`;
    case 'wrong':
      return `${base} bg-red-50 text-red-900 ring-2 ring-red-500 dark:bg-red-950/60 dark:text-red-100`;
    case 'dim':
      return `${base} bg-white opacity-50 ring-slate-200 dark:bg-slate-900 dark:ring-slate-800`;
  }
};

/** Eine Antwortliste. Vor dem Auflösen kann die Auswahl noch geändert werden (nur bei zwei Listen). */
export function OptionList({
  label,
  options,
  correctIndex,
  picked,
  revealed,
  lang,
  onPick,
}: {
  label: string;
  options: McOption[];
  correctIndex: number;
  picked: number | null;
  revealed: boolean;
  lang: string | undefined;
  onPick: (i: number) => void;
}) {
  const state = (i: number) =>
    !revealed ? (i === picked ? 'chosen' : 'open') : i === correctIndex ? 'correct' : i === picked ? 'wrong' : 'dim';
  return (
    <ul className="flex flex-col gap-2.5" aria-label={label}>
      {options.map((o, i) => (
        <li key={o.cardId + i}>
          <button type="button" lang={lang} disabled={revealed} aria-pressed={!revealed ? i === picked : undefined} onClick={() => onPick(i)} className={optionClass(state(i))}>
            <span className="flex-1">{o.text}</span>
            {revealed && i === correctIndex && <Icon name="check" className="size-5 shrink-0" />}
            {revealed && i === picked && i !== correctIndex && <Icon name="x" className="size-5 shrink-0" />}
          </button>
        </li>
      ))}
    </ul>
  );
}

export function McQuestionView({
  question,
  onSubmit,
  onNext,
}: {
  question: Extract<Question, { type: 'mc' }>;
  onSubmit: (score: number) => Promise<SubmitResult>;
  onNext: () => void;
}) {
  const { mc, lang } = question;
  const two = !!mc.second;
  const labels = mc.secondLabels ?? ['1. Wort', '2. Umschreibung'];
  const [picked, setPicked] = useState<number | null>(null);
  const [picked2, setPicked2] = useState<number | null>(null);
  const [revealed, setRevealed] = useState(false);
  const [result, setResult] = useState<SubmitResult | null>(null);

  // Richtig ⇒ automatisch weiter (außer bei Stufenwechsel, der kurz gezeigt wird)
  useEffect(() => {
    // Mit Erklärung nicht automatisch weiter, damit man sie lesen kann
    if (!result?.correct || mc.explain) return;
    const t = setTimeout(onNext, result.events.length ? AUTO_ADVANCE_MS * 2 : AUTO_ADVANCE_MS);
    return () => clearTimeout(t);
  }, [result, onNext, mc.explain]);

  const resolve = async (first: number, second: number | null) => {
    setRevealed(true);
    const ok = first === mc.correctIndex && (!mc.second || second === mc.second.correctIndex);
    setResult(await onSubmit(ok ? MC_SCORE.correct : MC_SCORE.wrong));
  };

  const pickFirst = (i: number) => {
    if (revealed) return;
    setPicked(i);
    if (!two) void resolve(i, null);
    else if (picked2 !== null) void resolve(i, picked2);
  };
  const pickSecond = (i: number) => {
    if (revealed) return;
    setPicked2(i);
    if (picked !== null) void resolve(picked, i);
  };

  const answerLang = langAttr(mc.answerLang, lang);

  return (
    <div className="flex flex-1 flex-col gap-4">
      <div className="rounded-3xl bg-white p-6 text-center shadow-sm ring-1 ring-slate-200 dark:bg-slate-900 dark:ring-slate-800">
        <div className="flex items-center justify-between gap-2 text-sm text-slate-500 dark:text-slate-400">
          <span className="text-left">{mcPromptLabel(mc.variant, lang)}</span>
          <span className="shrink-0 rounded-full bg-primary-50 px-2 py-0.5 text-xs font-medium text-primary-700 dark:bg-slate-800 dark:text-primary-300">
            {directionBadge(mc.direction, lang)}
          </span>
        </div>
        {mc.prompt && (
          <p
            lang={langAttr(mc.promptLang, lang)}
            className={`leading-tight font-semibold break-words ${two ? 'mt-3 mb-1' : 'mt-5 mb-3'} ${mc.prompt.length > 60 ? 'text-xl' : 'text-3xl'}`}
          >
            {mc.prompt}
          </p>
        )}
        {mc.promptHint && <p className="text-sm text-slate-500 dark:text-slate-400">{mc.promptHint}</p>}
      </div>

      {two ? (
        <div className="mt-auto flex flex-col gap-4">
          <section className="flex flex-col gap-2">
            <h2 className="text-sm font-medium text-slate-600 dark:text-slate-300">{labels[0]}</h2>
            <OptionList label={labels[0]} options={mc.options} correctIndex={mc.correctIndex} picked={picked} revealed={revealed} lang={answerLang} onPick={pickFirst} />
          </section>
          <section className="flex flex-col gap-2">
            <h2 className="text-sm font-medium text-slate-600 dark:text-slate-300">{labels[1]}</h2>
            <OptionList
              label={labels[1]}
              options={mc.second!.options}
              correctIndex={mc.second!.correctIndex}
              picked={picked2}
              revealed={revealed}
              lang={answerLang}
              onPick={pickSecond}
            />
          </section>
        </div>
      ) : (
        <div className="mt-auto">
          <OptionList label="Antworten" options={mc.options} correctIndex={mc.correctIndex} picked={picked} revealed={revealed} lang={answerLang} onPick={pickFirst} />
        </div>
      )}

      {revealed && mc.explain && (
        <p className="rounded-2xl bg-white p-4 text-sm ring-1 ring-slate-200 dark:bg-slate-900 dark:ring-slate-800">
          <span className="font-medium">Warum: </span>
          <span lang={langAttr('en', lang)}>{mc.explain}</span>
        </p>
      )}
      {result && <EventNote events={result.events} />}
      {result && (!result.correct || mc.explain) && (
        <Button block onClick={onNext} autoFocus>
          Weiter
        </Button>
      )}
    </div>
  );
}
