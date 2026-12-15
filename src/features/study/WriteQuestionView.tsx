import { useEffect, useId, useRef, useState, type FormEvent } from 'react';
import { Button } from '@/components/Button';
import { checkVocabTranslation, type TranslationCheck } from '@/domain/grading/vocabWrite';
import { scoreVocabWrite } from '@/domain/srs/scoring';
import type { ReviewLog, VocabCard } from '@/domain/types';
import { gradeVocab, useAiAvailability, type VocabGradeRequest, type VocabGradeResponse } from '@/data/aiGrading';
import type { OutboxPayload } from '@/data/outbox';
import { AiRequestError } from '@/lib/aiClient';
import type { Question, SubmitResult } from './useStudySession';
import { directionBadge, writePromptLabel } from './labels';
import { Feedback } from './Feedback';
import { EventNote } from './EventNote';
import { AiFeedback, GradingSpinner, Note, ScoreBadge } from './AiNotes';

const inputClass =
  'w-full rounded-xl bg-white px-4 py-3 text-lg ring-1 ring-slate-300 placeholder:text-slate-400 focus:ring-2 focus:ring-primary-500 focus:outline-none dark:bg-slate-950 dark:ring-slate-700';

/** Selbstbewertung der Paraphrase, wenn keine KI verfügbar ist */
const SELF_RATINGS = [
  { label: 'Passt', score: 10, variant: 'primary' },
  { label: 'Teilweise', score: 5, variant: 'secondary' },
  { label: 'Daneben', score: 0, variant: 'secondary' },
] as const;

interface Result {
  check: TranslationCheck;
  ai?: VocabGradeResponse;
  aiError?: string;
  /** KI wäre nötig, ist aber gerade nicht erreichbar ⇒ „Später bewerten“ anbieten */
  canDefer: boolean;
  override: boolean;
  savedAlt: boolean;
}

type Phase = { kind: 'input' } | { kind: 'grading' } | { kind: 'result'; r: Result } | { kind: 'done'; result: SubmitResult };

export function WriteQuestionView({
  question,
  onSubmit,
  onDefer,
  onNext,
  onAcceptAlternative,
}: {
  question: Extract<Question, { type: 'write' }>;
  onSubmit: (score: number, graded: ReviewLog['graded']) => Promise<SubmitResult>;
  onDefer: (payload: OutboxPayload) => Promise<void>;
  onNext: () => void;
  onAcceptAlternative: (value: string) => Promise<void>;
}) {
  const card = question.card as VocabCard;
  const { direction, lang } = question;
  const toEnglish = direction === 'de→en';
  const foreign = lang.code ?? '';
  const promptForms = toEnglish ? card.de : card.en;
  const hasParaphrase = !!card.enParaphrase;
  const ai = useAiAvailability();
  const [answer, setAnswer] = useState('');
  const [paraphrase, setParaphrase] = useState('');
  const [phase, setPhase] = useState<Phase>({ kind: 'input' });
  const [busy, setBusy] = useState(false);
  const answerId = useId();
  const paraId = useId();
  const nextRef = useRef<HTMLButtonElement>(null);
  const typed = answer.trim();
  const para = paraphrase.trim();

  useEffect(() => {
    if (phase.kind === 'result' || phase.kind === 'done') nextRef.current?.focus();
  }, [phase.kind]);

  const buildRequest = (c: TranslationCheck, withTranslation: boolean): VocabGradeRequest => ({
    direction: direction === 'en→de' ? 'en→de' : 'de→en',
    ...(lang.english !== 'English' && { language: lang.english }),
    prompt: promptForms,
    accepted: c.expected,
    answer: withTranslation ? typed : undefined,
    ...(hasParaphrase && para ? { referenceParaphrase: card.enParaphrase!, paraphrase: para } : {}),
  });

  const evaluate = async (input: string) => {
    const c = checkVocabTranslation(card, direction, input, foreign);
    const needTranslation = c.verdict.result === 'no-match';
    const needParaphrase = hasParaphrase && !!para;
    const needAi = needTranslation || needParaphrase;
    const base: Result = { check: c, canDefer: false, override: false, savedAlt: false };
    if (!needAi || ai === 'off') return setPhase({ kind: 'result', r: base });
    if (ai === 'offline') return setPhase({ kind: 'result', r: { ...base, canDefer: true } });
    setPhase({ kind: 'grading' });
    try {
      const res = await gradeVocab(buildRequest(c, needTranslation));
      setPhase({ kind: 'result', r: { ...base, ai: res } });
    } catch (e) {
      if (!(e instanceof AiRequestError)) throw e;
      const offline = e.kind === 'offline' || e.kind === 'timeout';
      setPhase({ kind: 'result', r: { ...base, aiError: e.message, canDefer: offline } });
    }
  };

  const check = (e?: FormEvent) => {
    e?.preventDefault();
    void evaluate(answer);
  };

  const finish = async (score: number, graded: ReviewLog['graded']) => {
    setBusy(true);
    const result = await onSubmit(score, graded);
    setBusy(false);
    // Nur bei Stufenwechsel kurz anhalten, sonst direkt weiter
    if (result.events.some((e) => e !== 'started')) setPhase({ kind: 'done', result });
    else onNext();
  };

  const header = (
    <div className="rounded-3xl bg-white p-6 text-center shadow-sm ring-1 ring-slate-200 dark:bg-slate-900 dark:ring-slate-800">
      <div className="flex items-center justify-between text-sm text-slate-500 dark:text-slate-400">
        <span>{writePromptLabel(direction, lang)}</span>
        <span className="rounded-full bg-primary-50 px-2 py-0.5 text-xs font-medium text-primary-700 dark:bg-slate-800 dark:text-primary-300">
          {directionBadge(direction, lang)}
        </span>
      </div>
      <p lang={toEnglish ? 'de' : foreign || undefined} className="mt-5 mb-3 text-3xl leading-tight font-semibold break-words">
        {promptForms.join(', ')}
      </p>
    </div>
  );

  if (phase.kind === 'input' || phase.kind === 'grading') {
    const grading = phase.kind === 'grading';
    return (
      <form onSubmit={check} className="flex flex-1 flex-col gap-4">
        {header}
        <div className="flex flex-col gap-1.5">
          <label htmlFor={answerId} className="text-sm font-medium text-slate-700 dark:text-slate-300">
            {toEnglish ? lang.name : 'Deutsch'}
          </label>
          <input
            id={answerId}
            className={inputClass}
            lang={toEnglish ? foreign || undefined : 'de'}
            value={answer}
            readOnly={grading}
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
              Umschreibung auf {lang.name}
            </label>
            <textarea
              id={paraId}
              className={`${inputClass} min-h-24 text-base`}
              lang={foreign || undefined}
              rows={3}
              value={paraphrase}
              readOnly={grading}
              onChange={(e) => setParaphrase(e.target.value)}
              placeholder={`Beschreibe das Wort auf ${lang.name}`}
              autoCapitalize="none"
              spellCheck={false}
            />
          </div>
        )}
        {grading && <GradingSpinner />}
        <div className="mt-auto grid grid-cols-[auto_1fr] gap-3">
          <Button variant="secondary" disabled={grading} onClick={() => void evaluate('')}>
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

  const r = phase.r;
  const c = r.check;
  const v = c.verdict;
  const aiT = r.ai?.translation ?? null;
  const update = (patch: Partial<Result>) => setPhase({ kind: 'result', r: { ...r, ...patch } });
  const accepted = v.result === 'correct' || r.override || !!aiT?.correct;
  const needTranslation = v.result === 'no-match';
  const paraphraseByAi = hasParaphrase && !!para && r.ai?.paraphraseScore != null;
  const needsSelfRating = hasParaphrase && !!para && !paraphraseByAi;
  const graded: ReviewLog['graded'] = r.ai && !r.override ? 'ai' : 'local';
  const expected = c.expected.join(', ');
  const others = v.result === 'correct' ? c.expected.filter((e) => e !== v.match) : [];

  const saveAlternative = async () => {
    setBusy(true);
    await onAcceptAlternative(typed);
    setBusy(false);
    update({ savedAlt: true });
  };
  const overrideOwn = async () => {
    setBusy(true);
    await onAcceptAlternative(typed);
    setBusy(false);
    update({ override: true, savedAlt: true });
  };
  const defer = async () => {
    setBusy(true);
    const translationCorrect = accepted ? true : needTranslation ? null : false;
    await onDefer({ kind: 'vocab', request: buildRequest(c, translationCorrect === null), translationCorrect, hasParaphrase });
    setBusy(false);
    onNext();
  };

  let translationFeedback;
  if (v.result === 'correct') {
    translationFeedback = (
      <Feedback tone="good" title="Richtig!">
        {others.length > 0 && (
          <p>
            Auch richtig: <span lang={c.lang} className="font-medium">{others.join(', ')}</span>
          </p>
        )}
      </Feedback>
    );
  } else if (r.override) {
    translationFeedback = (
      <Feedback tone="good" title="Als richtig gewertet">
        <p>
          „<span lang={c.lang}>{typed}</span>“ ist jetzt als weitere Antwort gespeichert.
        </p>
      </Feedback>
    );
  } else if (aiT?.correct) {
    translationFeedback = (
      <Feedback tone="good" title="Richtig – das passt auch">
        <p>
          Gespeicherte Lösung: <span lang={c.lang} className="font-medium">{expected}</span>
        </p>
        {r.savedAlt ? (
          <p>„{typed}“ ist jetzt als weitere Antwort gespeichert.</p>
        ) : (
          <button type="button" disabled={busy} onClick={() => void saveAlternative()} className="font-medium underline underline-offset-2">
            Als weitere Antwort speichern
          </button>
        )}
      </Feedback>
    );
  } else if (v.result === 'case') {
    translationFeedback = (
      <Feedback tone="warn" title="Fast – Groß-/Kleinschreibung beachten">
        <p>
          Richtig geschrieben: <span lang={c.lang} className="font-semibold">{v.match}</span>
        </p>
        <p>
          Deine Antwort: <span lang={c.lang}>{typed}</span>
        </p>
      </Feedback>
    );
  } else if (aiT?.meaningCorrect) {
    translationFeedback = (
      <Feedback tone="warn" title="Bedeutung stimmt – aber die Schreibweise nicht">
        {aiT.correction && (
          <p>
            Richtig geschrieben: <span lang={c.lang} className="font-semibold">{aiT.correction}</span>
          </p>
        )}
        <p>
          Deine Antwort: <span lang={c.lang}>{typed}</span>
        </p>
        <p>
          Gespeicherte Lösung: <span lang={c.lang}>{expected}</span>
        </p>
      </Feedback>
    );
  } else {
    translationFeedback = (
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
  }

  const canOverride = !accepted && needTranslation && !aiT?.meaningCorrect;

  return (
    <div className="flex flex-1 flex-col gap-4">
      {header}
      {translationFeedback}
      {canOverride && (
        <button
          type="button"
          disabled={busy}
          onClick={() => void overrideOwn()}
          className="-mt-2 self-start rounded-lg px-1 py-2 text-sm font-medium text-primary-600 underline-offset-2 hover:underline dark:text-primary-400"
        >
          Meine Antwort stimmt auch
        </button>
      )}

      {hasParaphrase && (
        <div className="space-y-3 rounded-2xl bg-white p-4 ring-1 ring-slate-200 dark:bg-slate-900 dark:ring-slate-800">
          <div className="flex items-start justify-between gap-3">
            <div>
              <p className="text-sm text-slate-500 dark:text-slate-400">Deine Umschreibung</p>
              <p lang={foreign || undefined} className="whitespace-pre-wrap">
                {para || <span className="text-slate-500 dark:text-slate-400 italic">– keine –</span>}
              </p>
            </div>
            {paraphraseByAi && <ScoreBadge score={r.ai!.paraphraseScore!} label="Umschreibung" />}
          </div>
          <div>
            <p className="text-sm text-slate-500 dark:text-slate-400">Beispiel</p>
            <p lang={foreign || undefined} className="font-medium">
              {card.enParaphrase}
            </p>
          </div>
          {needsSelfRating && <p className="text-sm text-slate-600 dark:text-slate-300">Trifft deine Umschreibung die Bedeutung?</p>}
        </div>
      )}

      {r.ai && <AiFeedback text={r.ai.feedback} />}
      {r.aiError && <Note>KI-Bewertung nicht möglich: {r.aiError}{needsSelfRating ? ' Bitte schätze dich selbst ein.' : ''}</Note>}
      {r.canDefer && !r.aiError && <Note>Du bist offline. Die KI kann deine Antwort bewerten, sobald du wieder online bist.</Note>}

      <div className="mt-auto flex flex-col gap-3">
        {r.canDefer && !r.override && (
          <Button variant="secondary" block disabled={busy} onClick={() => void defer()}>
            Später von der KI bewerten lassen
          </Button>
        )}
        {needsSelfRating ? (
          <div className="grid grid-cols-3 gap-2">
            {SELF_RATINGS.map((s, i) => (
              <Button
                key={s.label}
                ref={i === 0 ? nextRef : undefined}
                variant={s.variant}
                disabled={busy}
                onClick={() => void finish(scoreVocabWrite({ translationCorrect: accepted, paraphraseScore: s.score }), 'local')}
                className="px-2"
              >
                {s.label}
              </Button>
            ))}
          </div>
        ) : accepted && !hasParaphrase ? (
          <div className="grid grid-cols-[auto_1fr] gap-3">
            <Button variant="secondary" disabled={busy} onClick={() => void finish(scoreVocabWrite({ translationCorrect: true, hard: true }), graded)}>
              War schwer
            </Button>
            <Button ref={nextRef} loading={busy} onClick={() => void finish(scoreVocabWrite({ translationCorrect: true }), graded)}>
              Weiter
            </Button>
          </div>
        ) : (
          <Button
            ref={nextRef}
            block
            loading={busy}
            onClick={() =>
              void finish(
                scoreVocabWrite({ translationCorrect: accepted, paraphraseScore: hasParaphrase ? (r.ai?.paraphraseScore ?? 0) : undefined }),
                graded,
              )
            }
          >
            Weiter
          </Button>
        )}
      </div>
    </div>
  );
}
