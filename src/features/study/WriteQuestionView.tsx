import { useEffect, useId, useRef, useState, type FormEvent } from 'react';
import { Button } from '@/components/Button';
import { checkVocabTranslation, type TranslationCheck } from '@/domain/grading/vocabWrite';
import { scoreVocabWrite } from '@/domain/srs/scoring';
import type { VocabCard } from '@/domain/types';
import type { Question, SubmitResult } from './useStudySession';
import { DIRECTION_BADGE, WRITE_PROMPT_LABEL } from './labels';
import { Feedback } from './Feedback';
import { EventNote } from './EventNote';

const inputClass =
  'w-full rounded-xl bg-white px-4 py-3 text-lg ring-1 ring-slate-300 placeholder:text-slate-400 focus:ring-2 focus:ring-primary-500 focus:outline-none dark:bg-slate-950 dark:ring-slate-700';

/** Selbstbewertung der Paraphrase, bis die KI-Bewertung (Schritt 7) kommt */
const SELF_RATINGS = [
  { label: 'Passt', score: 10, variant: 'primary' },
  { label: 'Teilweise', score: 5, variant: 'secondary' },
  { label: 'Daneben', score: 0, variant: 'secondary' },
] as const;

type Phase = { kind: 'input' } | { kind: 'checked'; check: TranslationCheck; accepted: boolean } | { kind: 'done'; result: SubmitResult };

export function WriteQuestionView({
  question,
  onSubmit,
  onNext,
  onAcceptAlternative,
}: {
  question: Extract<Question, { type: 'write' }>;
  onSubmit: (score: number) => Promise<SubmitResult>;
  onNext: () => void;
  onAcceptAlternative: (value: string) => Promise<void>;
}) {
  const card = question.card as VocabCard;
  const { direction } = question;
  const toEnglish = direction === 'de→en';
  const prompt = (toEnglish ? card.de : card.en).join(', ');
  const hasParaphrase = !!card.enParaphrase;
  const [answer, setAnswer] = useState('');
  const [paraphrase, setParaphrase] = useState('');
  const [phase, setPhase] = useState<Phase>({ kind: 'input' });
  const [busy, setBusy] = useState(false);
  const answerId = useId();
  const paraId = useId();
  const nextRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (phase.kind !== 'input') nextRef.current?.focus();
  }, [phase.kind]);

  const check = (e?: FormEvent) => {
    e?.preventDefault();
    const c = checkVocabTranslation(card, direction, answer);
    setPhase({ kind: 'checked', check: c, accepted: c.verdict.result === 'correct' });
  };
  const giveUp = () => setPhase({ kind: 'checked', check: checkVocabTranslation(card, direction, ''), accepted: false });

  const finish = async (translationCorrect: boolean, opts: { paraphraseScore?: number; hard?: boolean } = {}) => {
    setBusy(true);
    const score = scoreVocabWrite({ translationCorrect, ...opts });
    const result = await onSubmit(score);
    setBusy(false);
    // Nur bei Stufenwechsel kurz anhalten, sonst direkt weiter
    if (result.events.some((e) => e !== 'started')) setPhase({ kind: 'done', result });
    else onNext();
  };

  const acceptOwn = async () => {
    setBusy(true);
    await onAcceptAlternative(answer.trim());
    setBusy(false);
    if (phase.kind === 'checked') setPhase({ ...phase, accepted: true });
  };

  const header = (
    <div className="rounded-3xl bg-white p-6 text-center shadow-sm ring-1 ring-slate-200 dark:bg-slate-900 dark:ring-slate-800">
      <div className="flex items-center justify-between text-sm text-slate-500 dark:text-slate-400">
        <span>{WRITE_PROMPT_LABEL[direction]}</span>
        <span className="rounded-full bg-primary-50 px-2 py-0.5 text-xs font-medium text-primary-700 dark:bg-slate-800 dark:text-primary-300">
          {DIRECTION_BADGE[direction]}
        </span>
      </div>
      <p lang={toEnglish ? 'de' : 'en'} className="mt-5 mb-3 text-3xl leading-tight font-semibold break-words">
        {prompt}
      </p>
    </div>
  );

  if (phase.kind === 'input') {
    return (
      <form onSubmit={check} className="flex flex-1 flex-col gap-4">
        {header}
        <div className="flex flex-col gap-1.5">
          <label htmlFor={answerId} className="text-sm font-medium text-slate-700 dark:text-slate-300">
            {toEnglish ? 'Englisch' : 'Deutsch'}
          </label>
          <input
            id={answerId}
            className={inputClass}
            lang={toEnglish ? 'en' : 'de'}
            value={answer}
            onChange={(e) => setAnswer(e.target.value)}
            autoFocus
            autoCapitalize="none"
            autoCorrect="off"
            autoComplete="off"
            spellCheck={false}
            enterKeyHint={hasParaphrase ? 'next' : 'done'}
            onKeyDown={(e) => {
              if (hasParaphrase && e.key === 'Enter') {
                e.preventDefault();
                document.getElementById(paraId)?.focus();
              }
            }}
          />
        </div>
        {hasParaphrase && (
          <div className="flex flex-col gap-1.5">
            <label htmlFor={paraId} className="text-sm font-medium text-slate-700 dark:text-slate-300">
              Englische Umschreibung
            </label>
            <textarea
              id={paraId}
              className={`${inputClass} min-h-24 text-base`}
              lang="en"
              rows={3}
              value={paraphrase}
              onChange={(e) => setParaphrase(e.target.value)}
              placeholder="Beschreibe das Wort auf Englisch"
              autoCapitalize="none"
              spellCheck={false}
            />
          </div>
        )}
        <div className="mt-auto grid grid-cols-[auto_1fr] gap-3">
          <Button variant="secondary" onClick={giveUp}>
            Weiß ich nicht
          </Button>
          <Button type="submit" disabled={!answer.trim()}>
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

  const { check: c, accepted } = phase;
  const v = c.verdict;
  const expected = c.expected.join(', ');
  const others = v.result === 'correct' ? c.expected.filter((e) => e !== v.match) : [];
  const typed = answer.trim();

  const translationFeedback = accepted ? (
    <Feedback tone="good" title={v.result === 'correct' ? 'Richtig!' : 'Als richtig gewertet'}>
      {v.result !== 'correct' && (
        <p>
          „<span lang={c.lang}>{typed}</span>“ ist jetzt als weitere Antwort gespeichert.
        </p>
      )}
      {others.length > 0 && (
        <p>
          Auch richtig: <span lang={c.lang} className="font-medium">{others.join(', ')}</span>
        </p>
      )}
    </Feedback>
  ) : v.result === 'case' ? (
    <Feedback tone="warn" title="Fast – Groß-/Kleinschreibung beachten">
      <p>
        Richtig geschrieben: <span lang={c.lang} className="font-semibold">{v.match}</span>
      </p>
      <p>
        Deine Antwort: <span lang={c.lang}>{typed}</span>
      </p>
    </Feedback>
  ) : (
    <Feedback tone="bad" title={v.result === 'empty' ? 'Die Lösung' : 'Leider falsch'}>
      <p>
        Richtig: <span lang={c.lang} className="font-semibold">{expected}</span>
      </p>
      {v.result === 'no-match' && (
        <p>
          Deine Antwort: <span lang={c.lang}>{typed}</span>
        </p>
      )}
    </Feedback>
  );

  const canOverride = !accepted && v.result === 'no-match';

  return (
    <div className="flex flex-1 flex-col gap-4">
      {header}
      {translationFeedback}
      {canOverride && (
        <button
          type="button"
          disabled={busy}
          onClick={() => void acceptOwn()}
          className="-mt-2 self-start rounded-lg px-1 py-2 text-sm font-medium text-primary-600 underline-offset-2 hover:underline dark:text-primary-400"
        >
          Meine Antwort stimmt auch
        </button>
      )}

      {hasParaphrase && (
        <div className="space-y-3 rounded-2xl bg-white p-4 ring-1 ring-slate-200 dark:bg-slate-900 dark:ring-slate-800">
          <div>
            <p className="text-sm text-slate-500 dark:text-slate-400">Deine Umschreibung</p>
            <p lang="en" className="whitespace-pre-wrap">
              {paraphrase.trim() || <span className="text-slate-400 italic">– keine –</span>}
            </p>
          </div>
          <div>
            <p className="text-sm text-slate-500 dark:text-slate-400">Beispiel</p>
            <p lang="en" className="font-medium">
              {card.enParaphrase}
            </p>
          </div>
          {paraphrase.trim() && <p className="text-sm text-slate-600 dark:text-slate-300">Trifft deine Umschreibung die Bedeutung?</p>}
        </div>
      )}

      <div className="mt-auto">
        {hasParaphrase && paraphrase.trim() ? (
          <div className="grid grid-cols-3 gap-2">
            {SELF_RATINGS.map((r, i) => (
              <Button
                key={r.label}
                ref={i === 0 ? nextRef : undefined}
                variant={r.variant}
                disabled={busy}
                onClick={() => void finish(accepted, { paraphraseScore: r.score })}
                className="px-2"
              >
                {r.label}
              </Button>
            ))}
          </div>
        ) : accepted && !hasParaphrase ? (
          <div className="grid grid-cols-[auto_1fr] gap-3">
            <Button variant="secondary" disabled={busy} onClick={() => void finish(true, { hard: true })}>
              War schwer
            </Button>
            <Button ref={nextRef} loading={busy} onClick={() => void finish(true)}>
              Weiter
            </Button>
          </div>
        ) : (
          <Button
            ref={nextRef}
            block
            loading={busy}
            onClick={() => void finish(accepted, hasParaphrase ? { paraphraseScore: 0 } : {})}
          >
            Weiter
          </Button>
        )}
      </div>
    </div>
  );
}
