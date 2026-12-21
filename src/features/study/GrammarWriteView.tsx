import { useEffect, useId, useRef, useState, type FormEvent, type ReactNode } from 'react';
import { Button } from '@/components/Button';
import { checkFix, checkGap, checkOrder, isNoArticle, matchesReference, orderTokens, type FixCheck, type GapCheck } from '@/domain/grammar/tasks';
import { shuffle } from '@/lib/random';
import { OrderBoard } from '../grammar/OrderBoard';
import type { GrammarFix, GrammarGap, GrammarOrder, GrammarTranslation, ReviewLog } from '@/domain/types';
import { gradeGrammar, useAiAvailability, type GrammarGradeRequest, type GrammarGradeResponse } from '@/data/aiGrading';
import type { OutboxPayload } from '@/data/outbox';
import { AiRequestError } from '@/lib/aiClient';
import type { Question, SubmitResult } from './useStudySession';
import { EventNote } from './EventNote';
import { Feedback } from './Feedback';
import { AiFeedback, GradingSpinner, Note, ScoreBadge } from './AiNotes';
import { GrammarDetails } from './GrammarDetails';

type GrammarWriteQuestion = Extract<Question, { type: 'grammar-write' }>;
/** Zusätze in der Grammatik-Lektion: Hilfe-Button, Begründung, Regel-Karte, Sprache */
export interface WriteExtra {
  /** Hilfe (Tipp/Regel-Karte) – wird vor dem Prüfen gezeigt */
  help?: ReactNode;
  /** Begründung nach der Antwort, wenn die Aufgabe keine eigene hat (z. B. Titel der Regel-Karte) */
  why?: string;
  /** Statt „Regel ansehen“ nach einer falschen Antwort */
  rule?: ReactNode;
  /** Offline: Übersetzung nicht zurückstellen, sondern selbst einschätzen */
  allowDefer?: boolean;
  /** Begründungen auf Deutsch */
  de?: boolean;
}

type Props = {
  question: GrammarWriteQuestion;
  onSubmit: (score: number, graded: ReviewLog['graded']) => Promise<SubmitResult>;
  onDefer: (payload: OutboxPayload) => Promise<void>;
  onNext: () => void;
  extra?: WriteExtra;
};

/** Begründung nach der Antwort (Lektion: auf Deutsch, wenn eingestellt) */
function WhyNote({ text, lang }: { text?: string; lang?: string }) {
  if (!text) return null;
  return (
    <p className="rounded-2xl bg-white p-4 text-sm ring-1 ring-slate-200 dark:bg-slate-900 dark:ring-slate-800">
      <span className="font-medium">Warum: </span>
      <span lang={lang}>{text}</span>
    </p>
  );
}

const inputClass =
  'w-full rounded-xl bg-white px-4 py-3 text-lg ring-1 ring-slate-300 placeholder:text-slate-400 focus:ring-2 focus:ring-primary-500 focus:outline-none dark:bg-slate-950 dark:ring-slate-700';

/** Selbsteinschätzung einer Übersetzung ohne KI */
const SELF_SCORES = [
  { label: 'Falsch', score: 2 },
  { label: 'Kleiner Fehler', score: 7 },
  { label: 'Richtig', score: 10 },
] as const;

function Header({ question, label, children }: { question: GrammarWriteQuestion; label: string; children: React.ReactNode }) {
  return (
    <div className="rounded-3xl bg-white p-6 text-center shadow-sm ring-1 ring-slate-200 dark:bg-slate-900 dark:ring-slate-800">
      <div className="flex items-center justify-between gap-3 text-sm text-slate-500 dark:text-slate-400">
        <span className="shrink-0">{label}</span>
        <span className="min-w-0 truncate rounded-full bg-primary-50 px-2 py-0.5 text-xs font-medium text-primary-700 dark:bg-slate-800 dark:text-primary-300">
          {question.card.name}
        </span>
      </div>
      {children}
    </div>
  );
}

/** Regel nach der Antwort nachschlagen */
function RuleHint({ question }: { question: GrammarWriteQuestion }) {
  return (
    <details className="rounded-2xl bg-white p-4 ring-1 ring-slate-200 dark:bg-slate-900 dark:ring-slate-800">
      <summary className="min-h-6 cursor-pointer font-medium">Regel ansehen: {question.card.name}</summary>
      <div className="mt-3">
        <GrammarDetails card={question.card} lang={question.lang.code} compact />
      </div>
    </details>
  );
}

function useFinish(onSubmit: Props['onSubmit'], onNext: () => void) {
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState<SubmitResult | null>(null);
  const finish = async (score: number, graded: ReviewLog['graded']) => {
    setBusy(true);
    const result = await onSubmit(score, graded);
    setBusy(false);
    if (result.events.some((e) => e !== 'started')) setDone(result);
    else onNext();
  };
  return { busy, setBusy, done, finish };
}

export function GrammarWriteView(props: Props) {
  const { task } = props.question;
  if (task.kind === 'translate') return <TranslateView {...props} item={task.item} />;
  if (task.kind === 'gap') return <GapView {...props} item={task.item} />;
  if (task.kind === 'fix') return <FixView {...props} item={task.item} />;
  if (task.kind === 'order') return <OrderView {...props} item={task.item} />;
  return null; // „explain“ übernimmt TermWriteView
}

// ─── Übersetzen ─────────────────────────────────────────────────────────────

type TranslatePhase =
  | { kind: 'input' }
  | { kind: 'grading' }
  | { kind: 'exact' }
  | { kind: 'graded'; ai: GrammarGradeResponse }
  | { kind: 'rate'; error?: string; canDefer: boolean };

function TranslateView({ question, onSubmit, onDefer, onNext, item, extra }: Props & { item: GrammarTranslation }) {
  const { card, lang } = question;
  const ai = useAiAvailability();
  const [answer, setAnswer] = useState('');
  const [phase, setPhase] = useState<TranslatePhase>({ kind: 'input' });
  const { busy, setBusy, done, finish } = useFinish(onSubmit, onNext);
  const id = useId();
  const nextRef = useRef<HTMLButtonElement>(null);
  const typed = answer.trim();

  useEffect(() => {
    if (phase.kind !== 'input' && phase.kind !== 'grading') nextRef.current?.focus();
  }, [phase.kind, done]);

  const request = (): GrammarGradeRequest => ({
    ...(lang.english !== 'English' && { language: lang.english }),
    topic: card.name,
    use: card.use,
    form: card.form,
    prompt: item.de,
    reference: item.answer,
    answer: typed,
    ...(card.strict && { strict: true }),
  });

  const check = async (e?: FormEvent) => {
    e?.preventDefault();
    if (!typed) return;
    if (matchesReference(typed, item.answer, card.strict)) return setPhase({ kind: 'exact' });
    if (ai === 'off') return setPhase({ kind: 'rate', canDefer: false });
    if (ai === 'offline') return setPhase({ kind: 'rate', canDefer: extra?.allowDefer !== false });
    setPhase({ kind: 'grading' });
    try {
      setPhase({ kind: 'graded', ai: await gradeGrammar(request()) });
    } catch (err) {
      if (!(err instanceof AiRequestError)) throw err;
      setPhase({ kind: 'rate', error: err.message, canDefer: extra?.allowDefer !== false && (err.kind === 'offline' || err.kind === 'timeout') });
    }
  };

  const defer = async () => {
    setBusy(true);
    await onDefer({ kind: 'grammar', request: request() });
    setBusy(false);
    onNext();
  };

  const header = (
    <Header question={question} label={`Übersetze auf ${lang.name}`}>
      <p lang="de" className="mt-5 mb-2 text-2xl leading-snug font-semibold break-words">
        {item.de}
      </p>
    </Header>
  );

  if (done) {
    return (
      <div className="flex flex-1 flex-col gap-4">
        {header}
        <EventNote events={done.events} />
        <Button ref={nextRef} block className="mt-auto" onClick={onNext}>
          Weiter
        </Button>
      </div>
    );
  }

  if (phase.kind === 'input' || phase.kind === 'grading') {
    const grading = phase.kind === 'grading';
    return (
      <form onSubmit={(e) => void check(e)} className="flex flex-1 flex-col gap-4">
        {header}
        <div className="flex flex-col gap-1.5">
          <label htmlFor={id} className="text-sm font-medium text-slate-700 dark:text-slate-300">
            Deine Übersetzung
          </label>
          <textarea
            id={id}
            lang={lang.code}
            autoFocus
            rows={3}
            value={answer}
            readOnly={grading}
            onChange={(e) => setAnswer(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && !e.shiftKey) {
                e.preventDefault();
                void check();
              }
            }}
            autoCapitalize="sentences"
            autoCorrect="off"
            spellCheck={false}
            className={`${inputClass} min-h-24 text-base`}
          />
        </div>
        {grading && <GradingSpinner />}
        {!grading && extra?.help}
        <div className="mt-auto grid grid-cols-[auto_1fr] gap-3">
          <Button variant="secondary" disabled={busy || grading} onClick={() => void finish(0, 'local')}>
            Weiß ich nicht
          </Button>
          <Button type="submit" disabled={!typed} loading={grading}>
            Prüfen
          </Button>
        </div>
      </form>
    );
  }

  const reference = (
    <div className="space-y-3 rounded-2xl bg-white p-4 ring-1 ring-slate-200 dark:bg-slate-900 dark:ring-slate-800">
      <div className="flex items-start justify-between gap-3">
        <div>
          <p className="text-sm text-slate-500 dark:text-slate-400">Deine Übersetzung</p>
          <p lang={lang.code}>{typed}</p>
        </div>
        {phase.kind === 'graded' && <ScoreBadge score={phase.ai.score} label="Bewertung" />}
      </div>
      {phase.kind === 'graded' && phase.ai.correction && (
        <div>
          <p className="text-sm text-slate-500 dark:text-slate-400">Verbessert</p>
          <p lang={lang.code} className="font-medium">
            {phase.ai.correction}
          </p>
        </div>
      )}
      <div>
        <p className="text-sm text-slate-500 dark:text-slate-400">{item.answer.length > 1 ? 'Lösungen' : 'Lösung'}</p>
        {item.answer.map((a) => (
          <p key={a} lang={lang.code} className="font-medium">
            {a}
          </p>
        ))}
      </div>
    </div>
  );

  if (phase.kind === 'exact') {
    return (
      <div className="flex flex-1 flex-col gap-4">
        {header}
        <Feedback tone="good" title="Richtig!">
          <p lang={lang.code}>{typed}</p>
        </Feedback>
        <Button ref={nextRef} block className="mt-auto" loading={busy} onClick={() => void finish(10, 'local')}>
          Weiter
        </Button>
      </div>
    );
  }

  if (phase.kind === 'graded') {
    return (
      <div className="flex flex-1 flex-col gap-4">
        {header}
        {reference}
        <AiFeedback text={phase.ai.feedback} />
        {!phase.ai.ruleCorrect && (extra?.rule ?? <RuleHint question={question} />)}
        <Button ref={nextRef} block className="mt-auto" loading={busy} onClick={() => void finish(phase.ai.score, 'ai')}>
          Weiter
        </Button>
      </div>
    );
  }

  return (
    <div className="flex flex-1 flex-col gap-4">
      {header}
      {reference}
      {phase.error && <Note>KI-Bewertung nicht möglich: {phase.error} Bitte schätze dich selbst ein.</Note>}
      {phase.canDefer && !phase.error && <Note>Du bist offline. Die KI kann deine Übersetzung bewerten, sobald du wieder online bist – oder du schätzt dich selbst ein.</Note>}
      <p className="text-center text-sm text-slate-600 dark:text-slate-300">Stimmt deine Übersetzung – vor allem die Regel?</p>
      <div className="mt-auto flex flex-col gap-3">
        {phase.canDefer && (
          <Button variant="secondary" block disabled={busy} onClick={() => void defer()}>
            Später von der KI bewerten lassen
          </Button>
        )}
        <div className="grid grid-cols-3 gap-2">
          {SELF_SCORES.map((r) => (
            <Button
              key={r.label}
              ref={r.score === 10 ? nextRef : undefined}
              variant={r.score === 10 ? 'primary' : 'secondary'}
              disabled={busy}
              onClick={() => void finish(r.score, 'local')}
              className="px-2"
            >
              {r.label}
            </Button>
          ))}
        </div>
      </div>
    </div>
  );
}

// ─── Lücke ausfüllen ────────────────────────────────────────────────────────

/** „kein Artikel“ einheitlich als Ø anzeigen */
const showFill = (s: string) => (isNoArticle(s) ? 'Ø' : s);

/** Satz mit hervorgehobener Lücke */
function GapSentence({ sentence, fill, lang }: { sentence: string; fill?: string; lang?: string }) {
  const parts = sentence.split(/_{2,}/);
  return (
    <p lang={lang} className="mt-5 mb-2 text-2xl leading-snug font-semibold break-words">
      {parts.map((p, i) => (
        <span key={i}>
          {p}
          {i < parts.length - 1 && (
            <span className="mx-1 inline-block min-w-16 border-b-2 border-primary-500 px-1 text-primary-700 dark:text-primary-300">{fill ?? ' '}</span>
          )}
        </span>
      ))}
    </p>
  );
}

function GapView({ question, onSubmit, onNext, item, extra }: Props & { item: GrammarGap }) {
  const { lang } = question;
  const [answer, setAnswer] = useState('');
  const [result, setResult] = useState<GapCheck | null>(null);
  const { busy, done, finish } = useFinish(onSubmit, onNext);
  const id = useId();
  const nextRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (result || done) nextRef.current?.focus();
  }, [result, done]);

  // Hinweis auf „kein Artikel“ nur, wenn das hier vorkommen kann
  const zeroArticle = [...item.answer, ...(item.options ?? [])].some(isNoArticle);

  const check = (e?: FormEvent) => {
    e?.preventDefault();
    if (answer.trim()) setResult(checkGap(answer, item, question.card.strict));
  };

  const header = (
    <Header question={question} label="Füll die Lücke">
      <GapSentence sentence={item.sentence} fill={result ? showFill(result.correct ? result.match : answer.trim()) : undefined} lang={lang.code} />
      {item.hint && <p className="text-sm text-slate-500 dark:text-slate-400">{item.hint}</p>}
      {zeroArticle && !result && <p className="text-sm text-slate-500 dark:text-slate-400">Kein Artikel? Dann „Ø“, „0“ oder „-“ eingeben.</p>}
    </Header>
  );

  if (done) {
    return (
      <div className="flex flex-1 flex-col gap-4">
        {header}
        <EventNote events={done.events} />
        <Button ref={nextRef} block className="mt-auto" onClick={onNext}>
          Weiter
        </Button>
      </div>
    );
  }

  if (result) {
    return (
      <div className="flex flex-1 flex-col gap-4">
        {header}
        {result.correct ? (
          <Feedback tone="good" title="Richtig!" />
        ) : (
          <Feedback tone="bad" title="Leider falsch">
            <p>
              Richtig: <span lang={lang.code} className="font-semibold">{showFill(result.expected)}</span>
            </p>
            {answer.trim() && (
              <p>
                Deine Antwort: <span lang={lang.code}>{answer.trim()}</span>
              </p>
            )}
          </Feedback>
        )}
        <WhyNote text={extra?.why} />
        {!result.correct && (extra?.rule ?? <RuleHint question={question} />)}
        <Button ref={nextRef} block className="mt-auto" loading={busy} onClick={() => void finish(result.correct ? 10 : 2, 'local')}>
          Weiter
        </Button>
      </div>
    );
  }

  return (
    <form onSubmit={check} className="flex flex-1 flex-col gap-4">
      {header}
      <div className="flex flex-col gap-1.5">
        <label htmlFor={id} className="text-sm font-medium text-slate-700 dark:text-slate-300">
          Was gehört in die Lücke?
        </label>
        <input
          id={id}
          lang={lang.code}
          autoFocus
          value={answer}
          onChange={(e) => setAnswer(e.target.value)}
          autoCapitalize="none"
          autoCorrect="off"
          autoComplete="off"
          spellCheck={false}
          enterKeyHint="done"
          className={inputClass}
        />
      </div>
      {extra?.help}
      <div className="mt-auto grid grid-cols-[auto_1fr] gap-3">
        <Button variant="secondary" onClick={() => setResult({ correct: false, expected: item.answer[0]! })}>
          Weiß ich nicht
        </Button>
        <Button type="submit" disabled={!answer.trim()}>
          Prüfen
        </Button>
      </div>
    </form>
  );
}

// ─── Fehler korrigieren / umformen ──────────────────────────────────────────

function FixView({ question, onSubmit, onNext, item, extra }: Props & { item: GrammarFix }) {
  const { lang, card } = question;
  // Vorbelegt mit dem falschen Satz: man korrigiert, statt alles neu zu tippen
  const [answer, setAnswer] = useState(item.wrong);
  const [result, setResult] = useState<FixCheck | null>(null);
  const [gaveUp, setGaveUp] = useState(false);
  const { busy, done, finish } = useFinish(onSubmit, onNext);
  const id = useId();
  const nextRef = useRef<HTMLButtonElement>(null);
  const typed = answer.trim();

  useEffect(() => {
    if (result || done) nextRef.current?.focus();
  }, [result, done]);

  const check = (e?: FormEvent) => {
    e?.preventDefault();
    if (typed) setResult(checkFix(typed, item, card.strict));
  };

  const header = (
    <Header question={question} label={item.task ? 'Forme um' : 'Korrigiere den Satz'}>
      {item.task && (
        <p lang={lang.code} className="mt-4 text-base font-medium text-slate-700 dark:text-slate-200">
          {item.task}
        </p>
      )}
      <p lang={lang.code} className={`${item.task ? 'mt-2' : 'mt-5'} mb-2 text-2xl leading-snug font-semibold break-words`}>
        {item.wrong}
      </p>
      {card.strict && <p className="text-sm text-slate-500 dark:text-slate-400">Achte auf Kommas, Groß- und Kleinschreibung.</p>}
    </Header>
  );

  if (done) {
    return (
      <div className="flex flex-1 flex-col gap-4">
        {header}
        <EventNote events={done.events} />
        <Button ref={nextRef} block className="mt-auto" onClick={onNext}>
          Weiter
        </Button>
      </div>
    );
  }

  if (result) {
    return (
      <div className="flex flex-1 flex-col gap-4">
        {header}
        {result.correct ? (
          <Feedback tone="good" title="Richtig!">
            <p lang={lang.code}>{result.match}</p>
          </Feedback>
        ) : (
          <Feedback tone="bad" title={gaveUp ? 'Lösung' : result.unchanged ? 'Da steckt noch der Fehler drin' : 'Leider falsch'}>
            <p>
              {item.correct.length > 1 ? 'Richtig z. B.: ' : 'Richtig: '}
              <span lang={lang.code} className="font-semibold">
                {result.expected}
              </span>
            </p>
            {item.correct.length > 1 && (
              <p className="text-sm">
                Auch richtig:{' '}
                <span lang={lang.code}>{item.correct.slice(1).join(' · ')}</span>
              </p>
            )}
            {typed && !gaveUp && (
              <p>
                Deine Antwort: <span lang={lang.code}>{typed}</span>
              </p>
            )}
          </Feedback>
        )}
        <WhyNote text={(extra?.de && item.whyDe) || item.why || extra?.why} lang={extra?.de && item.whyDe ? 'de' : item.why ? lang.code : undefined} />
        {!result.correct && (extra?.rule ?? <RuleHint question={question} />)}
        <div className="mt-auto flex flex-col gap-3">
          {!result.correct && typed && !result.unchanged && !gaveUp && (
            <Button variant="secondary" block disabled={busy} onClick={() => void finish(10, 'local')}>
              Meine Antwort stimmt auch
            </Button>
          )}
          <Button ref={nextRef} block loading={busy} onClick={() => void finish(result.correct ? 10 : 2, 'local')}>
            Weiter
          </Button>
        </div>
      </div>
    );
  }

  return (
    <form onSubmit={check} className="flex flex-1 flex-col gap-4">
      {header}
      <div className="flex flex-col gap-1.5">
        <label htmlFor={id} className="text-sm font-medium text-slate-700 dark:text-slate-300">
          {item.task ? 'Dein Satz' : 'Richtiger Satz'}
        </label>
        <textarea
          id={id}
          lang={lang.code}
          autoFocus
          rows={3}
          value={answer}
          onChange={(e) => setAnswer(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter' && !e.shiftKey) {
              e.preventDefault();
              check();
            }
          }}
          autoCapitalize="sentences"
          autoCorrect="off"
          spellCheck={false}
          className={`${inputClass} min-h-24 text-base`}
        />
      </div>
      {extra?.help}
      <div className="mt-auto grid grid-cols-[auto_1fr] gap-3">
        <Button
          variant="secondary"
          onClick={() => {
            setGaveUp(true);
            setResult({ correct: false, expected: item.correct[0]!, unchanged: false });
          }}
        >
          Weiß ich nicht
        </Button>
        <Button type="submit" disabled={!typed}>
          Prüfen
        </Button>
      </div>
    </form>
  );
}

// ─── Satz ordnen ─────────────────────────────────────────────────────────────

/** Mischt die Wörter so, dass sie nicht schon in der richtigen Reihenfolge liegen */
function mixed(item: GrammarOrder): { tokens: string[] } {
  const words = orderTokens(item);
  for (let i = 0; i < 5; i++) {
    const tokens = shuffle(words);
    if (!checkOrder(tokens, item)) return { tokens };
  }
  return { tokens: [...words].reverse() };
}

function OrderView({ question, onSubmit, onNext, item, extra }: Props & { item: GrammarOrder }) {
  const { lang } = question;
  const [{ tokens }] = useState(() => mixed(item));
  const [picked, setPicked] = useState<number[]>([]);
  const [correct, setCorrect] = useState<boolean | null>(null);
  const { busy, done, finish } = useFinish(onSubmit, onNext);
  const nextRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (correct !== null || done) nextRef.current?.focus();
  }, [correct, done]);

  const complete = picked.length === tokens.length;
  const header = (
    <Header question={question} label="Bring die Wörter in die richtige Reihenfolge">
      {item.de && <p className="mt-4 text-lg font-medium" lang="de">{item.de}</p>}
    </Header>
  );

  if (done) {
    return (
      <div className="flex flex-1 flex-col gap-4">
        {header}
        <EventNote events={done.events} />
        <Button ref={nextRef} block className="mt-auto" onClick={onNext}>
          Weiter
        </Button>
      </div>
    );
  }

  return (
    <div className="flex flex-1 flex-col gap-4">
      {header}
      <OrderBoard tokens={tokens} picked={picked} onChange={setPicked} disabled={correct !== null} lang={lang.code} />
      {correct === true && <Feedback tone="good" title="Richtig!" />}
      {correct === false && (
        <Feedback tone="bad" title="Leider falsch">
          <p>
            Richtig: <span lang={lang.code} className="font-semibold">{item.sentence}</span>
          </p>
        </Feedback>
      )}
      {correct !== null && <WhyNote text={extra?.why} />}
      {correct === false && (extra?.rule ?? <RuleHint question={question} />)}
      {correct === null && extra?.help}
      <div className="mt-auto">
        {correct === null ? (
          <Button block disabled={!complete} onClick={() => setCorrect(checkOrder(picked.map((i) => tokens[i]!), item))}>
            Prüfen
          </Button>
        ) : (
          <Button ref={nextRef} block loading={busy} onClick={() => void finish(correct ? 10 : 2, 'local')}>
            Weiter
          </Button>
        )}
      </div>
    </div>
  );
}
