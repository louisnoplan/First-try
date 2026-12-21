import { useEffect, useRef, useState } from 'react';
import { Button } from '@/components/Button';
import { Icon } from '@/components/Icon';
import type { McQuestion } from '@/domain/questions/mc';
import type { Question, SubmitResult } from './useStudySession';
import { GrammarDetails } from './GrammarDetails';
import { GrammarUnderstand } from './GrammarUnderstand';
import { mcPromptLabel } from './labels';

type IntroQuestion = Extract<Question, { type: 'intro' }>;

/**
 * „Kennenlernen“. Bibliotheks-Themen (mit learnType): erst ein kurzer Einstieg
 * (2–3 Testfragen, zählen nicht), dann „Verstehen“. Alte Themen: Name, nach Antippen die Erklärung.
 */
export function GrammarIntroView({ question, onSubmit, onNext }: { question: IntroQuestion; onSubmit: () => Promise<SubmitResult>; onNext: () => void }) {
  const guided = !!question.card.learnType;
  const [step, setStep] = useState<'entry' | 'understand'>(guided && question.entry.length ? 'entry' : 'understand');
  const [score, setScore] = useState<{ right: number; total: number } | null>(null);
  if (step === 'entry')
    return (
      <EntryView
        question={question}
        onDone={(right) => {
          setScore({ right, total: question.entry.length });
          setStep('understand');
        }}
      />
    );
  return guided ? <UnderstandView question={question} score={score} onSubmit={onSubmit} onNext={onNext} /> : <LegacyIntro question={question} onSubmit={onSubmit} onNext={onNext} />;
}

function useDone(onSubmit: () => Promise<SubmitResult>, onNext: () => void) {
  const [busy, setBusy] = useState(false);
  const done = async () => {
    setBusy(true);
    await onSubmit();
    setBusy(false);
    onNext();
  };
  return { busy, done };
}

// ─── Einstieg ───────────────────────────────────────────────────────────────

function EntryView({ question, onDone }: { question: IntroQuestion; onDone: (right: number) => void }) {
  const { entry, lang, card } = question;
  const [index, setIndex] = useState(0);
  const [right, setRight] = useState(0);
  const [picked, setPicked] = useState<number | null>(null);
  const [picked2, setPicked2] = useState<number | null>(null);
  const q = entry[index]!;
  const two = !!q.second;
  const revealed = picked !== null && (!two || picked2 !== null);
  const correct = revealed && picked === q.correctIndex && (!two || picked2 === q.second!.correctIndex);
  const nextRef = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    if (revealed) nextRef.current?.focus();
  }, [revealed]);

  const next = () => {
    const total = right + (correct ? 1 : 0);
    if (index + 1 >= entry.length) return onDone(total);
    setRight(total);
    setIndex(index + 1);
    setPicked(null);
    setPicked2(null);
  };

  return (
    <div className="flex flex-1 flex-col gap-4">
      <div className="rounded-3xl bg-white p-6 text-center shadow-sm ring-1 ring-slate-200 dark:bg-slate-900 dark:ring-slate-800">
        <div className="flex items-center justify-between gap-2 text-sm text-slate-500 dark:text-slate-400">
          <span>
            Einstieg {index + 1}/{entry.length} · zählt nicht
          </span>
          <span className="truncate rounded-full bg-primary-50 px-2 py-0.5 text-xs font-medium text-primary-700 dark:bg-slate-800 dark:text-primary-300">{card.name}</span>
        </div>
        <p className="mt-4 text-sm font-medium text-slate-600 dark:text-slate-300">{mcPromptLabel(q.variant, lang)}</p>
        {q.prompt && (
          <p lang={lang.code} className={`mt-2 leading-tight font-semibold break-words ${q.prompt.length > 60 ? 'text-xl' : 'text-2xl'}`}>
            {q.prompt}
          </p>
        )}
        {q.promptHint && <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">{q.promptHint}</p>}
      </div>
      <Options label={two ? q.secondLabels?.[0] : undefined} options={q.options} correctIndex={q.correctIndex} picked={picked} revealed={revealed} onPick={setPicked} lang={lang.code} />
      {two && (
        <Options label={q.secondLabels?.[1]} options={q.second!.options} correctIndex={q.second!.correctIndex} picked={picked2} revealed={revealed} onPick={setPicked2} />
      )}
      {revealed && (
        <p role="status" className="rounded-2xl bg-white p-4 text-sm ring-1 ring-slate-200 dark:bg-slate-900 dark:ring-slate-800">
          <span className="font-medium">{correct ? 'Richtig! ' : 'Nicht ganz. '}</span>
          {q.explain}
        </p>
      )}
      <div className="mt-auto flex flex-col gap-2">
        {revealed && (
          <Button ref={nextRef} block onClick={next}>
            {index + 1 >= entry.length ? 'Zur Regel' : 'Weiter'}
          </Button>
        )}
        {!revealed && (
          <Button variant="ghost" block onClick={() => onDone(right)}>
            Überspringen – gleich zur Regel
          </Button>
        )}
      </div>
    </div>
  );
}

function Options({
  label,
  options,
  correctIndex,
  picked,
  revealed,
  onPick,
  lang,
}: {
  label?: string;
  options: McQuestion['options'];
  correctIndex: number;
  picked: number | null;
  revealed: boolean;
  onPick: (i: number) => void;
  lang?: string;
}) {
  return (
    <section className="flex flex-col gap-2">
      {label && <h2 className="text-sm font-medium text-slate-600 dark:text-slate-300">{label}</h2>}
      <ul className="flex flex-col gap-2" aria-label={label ?? 'Antworten'}>
        {options.map((o, i) => {
          const state = !revealed ? (i === picked ? 'chosen' : 'open') : i === correctIndex ? 'correct' : i === picked ? 'wrong' : 'dim';
          return (
            <li key={i}>
              <button
                type="button"
                lang={lang}
                disabled={revealed}
                aria-pressed={i === picked}
                onClick={() => onPick(i)}
                className={`flex min-h-12 w-full items-center gap-3 rounded-2xl px-4 py-2.5 text-left ring-1 ${
                  state === 'correct'
                    ? 'bg-emerald-50 font-medium text-emerald-900 ring-2 ring-emerald-500 dark:bg-emerald-950/60 dark:text-emerald-100'
                    : state === 'wrong'
                      ? 'bg-red-50 text-red-900 ring-2 ring-red-500 dark:bg-red-950/60 dark:text-red-100'
                      : state === 'chosen'
                        ? 'bg-primary-50 font-medium ring-2 ring-primary-500 dark:bg-slate-800'
                        : state === 'dim'
                          ? 'bg-white opacity-50 ring-slate-200 dark:bg-slate-900 dark:ring-slate-800'
                          : 'bg-white ring-slate-200 hover:bg-primary-50 dark:bg-slate-900 dark:ring-slate-700'
                }`}
              >
                <span className="flex-1">{o.text}</span>
                {state === 'correct' && <Icon name="check" className="size-5 shrink-0" />}
                {state === 'wrong' && <Icon name="x" className="size-5 shrink-0" />}
              </button>
            </li>
          );
        })}
      </ul>
    </section>
  );
}

// ─── Verstehen ──────────────────────────────────────────────────────────────

function UnderstandView({
  question,
  score,
  onSubmit,
  onNext,
}: {
  question: IntroQuestion;
  score: { right: number; total: number } | null;
  onSubmit: () => Promise<SubmitResult>;
  onNext: () => void;
}) {
  const { card, lang } = question;
  const { busy, done } = useDone(onSubmit, onNext);
  return (
    <div className="flex flex-1 flex-col gap-4">
      <div className="rounded-3xl bg-white p-5 shadow-sm ring-1 ring-slate-200 dark:bg-slate-900 dark:ring-slate-800">
        <p className="text-sm text-slate-500 dark:text-slate-400">Verstehen</p>
        <p className="mt-1 text-2xl leading-tight font-semibold break-words">{card.name}</p>
        {score && score.total > 0 && (
          <p className="mt-2 text-sm text-slate-600 dark:text-slate-300">
            Einstieg: {score.right} von {score.total} richtig{score.right === score.total ? ' – stark, hier die Regel zur Sicherheit.' : ' – hier ist die Regel.'}
          </p>
        )}
      </div>
      <div className="rounded-2xl bg-primary-50/60 p-5 ring-1 ring-primary-100 dark:bg-slate-900 dark:ring-slate-800">
        <GrammarUnderstand card={card} lang={lang.code} />
      </div>
      <div className="mt-auto">
        <Button block loading={busy} onClick={() => void done()}>
          Verstanden – jetzt üben
        </Button>
      </div>
    </div>
  );
}

function LegacyIntro({ question, onSubmit, onNext }: { question: IntroQuestion; onSubmit: () => Promise<SubmitResult>; onNext: () => void }) {
  const { card, lang } = question;
  const [open, setOpen] = useState(false);
  const { busy, done } = useDone(onSubmit, onNext);
  const nextRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (open) nextRef.current?.focus();
  }, [open]);

  return (
    <div className="flex flex-1 flex-col gap-4">
      <button
        type="button"
        onClick={() => setOpen(true)}
        disabled={open}
        aria-expanded={open}
        className="rounded-3xl bg-white p-6 text-center shadow-sm ring-1 ring-slate-200 dark:bg-slate-900 dark:ring-slate-800"
      >
        <div className="flex items-center justify-between text-sm text-slate-500 dark:text-slate-400">
          <span>Neu: kennenlernen</span>
          <span className="rounded-full bg-primary-50 px-2 py-0.5 text-xs font-medium text-primary-700 dark:bg-slate-800 dark:text-primary-300">Grammatik</span>
        </div>
        <p className="mt-5 mb-3 text-3xl leading-tight font-semibold break-words">{card.name}</p>
        {!open && <p className="text-sm text-slate-500 dark:text-slate-400">Tippen zum Aufdecken</p>}
      </button>

      {open && (
        <div className="rounded-2xl bg-primary-50 p-5 ring-1 ring-primary-100 dark:bg-slate-900 dark:ring-slate-800">
          <GrammarDetails card={card} lang={lang.code} />
        </div>
      )}

      <div className="mt-auto">
        {open ? (
          <Button ref={nextRef} block loading={busy} onClick={() => void done()}>
            Verstanden – weiter
          </Button>
        ) : (
          <Button block onClick={() => setOpen(true)}>
            Aufdecken
          </Button>
        )}
      </div>
    </div>
  );
}
