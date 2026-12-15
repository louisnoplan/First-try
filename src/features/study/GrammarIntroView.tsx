import { useEffect, useRef, useState } from 'react';
import { Button } from '@/components/Button';
import type { Question, SubmitResult } from './useStudySession';
import { GrammarDetails } from './GrammarDetails';

/** „Kennenlernen“: Thema vorstellen – erst der Name, nach Antippen die Erklärung. */
export function GrammarIntroView({
  question,
  onSubmit,
  onNext,
}: {
  question: Extract<Question, { type: 'intro' }>;
  onSubmit: () => Promise<SubmitResult>;
  onNext: () => void;
}) {
  const { card, lang } = question;
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const nextRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (open) nextRef.current?.focus();
  }, [open]);

  const done = async () => {
    setBusy(true);
    await onSubmit();
    setBusy(false);
    onNext();
  };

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
          <span className="rounded-full bg-primary-50 px-2 py-0.5 text-xs font-medium text-primary-700 dark:bg-slate-800 dark:text-primary-300">
            Grammatik
          </span>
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
