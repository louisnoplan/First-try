import { useMemo, useRef, useState } from 'react';
import { Button } from '@/components/Button';
import { Icon } from '@/components/Icon';
import { SRS } from '@/domain/srs/config';
import { MC_SCORE } from '@/domain/srs/scoring';
import { nextRefreshLabel, type HelpLevel, type TaskResult } from '@/domain/grammar/lesson';
import type { McQuestion } from '@/domain/questions/mc';
import type { GrammarCard } from '@/domain/types';
import type { GrammarTask } from '@/domain/grammar/tasks';
import type { LessonResult, Question, SubmitResult } from '../useStudySession';
import { OptionList } from '../McQuestionView';
import { GrammarWriteView } from '../GrammarWriteView';
import { mcPromptLabel } from '../labels';
import { BiteCard, HelpBox, Marked, RuleCard, RuleSheet, Screen, StepBar, buildLabel, pick, ruleFor } from './parts';

type LessonQuestion = Extract<Question, { type: 'lesson' }>;

/**
 * Grammatik-Lektion in kleinen Schritten – jeder Schritt ein eigener Bildschirm:
 *
 *   Worum geht's → Bildung → Erklärung (Karten) → Beispiele → Auswahl → Selbst schreiben → Geschafft
 *
 * Kurze Lektion (nach zwei nicht bestandenen Auffrischungen): Auswahl → Selbst schreiben → Geschafft.
 * Auffrischen: Selbst schreiben → Geschafft. Die Regel lässt sich dabei jederzeit nachschlagen.
 */

type Stage = 'intro' | 'build' | 'explain' | 'examples' | 'mc' | 'write' | 'done';

function stagesFor(q: LessonQuestion): Stage[] {
  const c = q.card;
  if (q.kind === 'refresh') return ['write', 'done'];
  const out: Stage[] = [];
  if (q.full) {
    out.push('intro');
    if (c.build || c.form) out.push('build');
    if (c.steps?.length) out.push('explain');
    if (c.contrast || c.examples?.length) out.push('examples');
  }
  if (q.mc.length) out.push('mc');
  if (q.tasks.length) out.push('write');
  out.push('done');
  return out;
}

function stageLabel(stage: Stage, q: LessonQuestion): string {
  switch (stage) {
    case 'intro':
      return "Worum geht's";
    case 'build':
      return buildLabel(q.card);
    case 'explain':
      return 'Erklärung';
    case 'examples':
      return 'Beispiele';
    case 'mc':
      return 'Auswahl';
    case 'write':
      return q.kind === 'refresh' ? 'Auffrischen' : 'Selbst schreiben';
    case 'done':
      return 'Geschafft';
  }
}

export function GrammarLessonView({
  question: q,
  logTask,
  finishLesson,
  onNext,
}: {
  question: LessonQuestion;
  logTask: (q: Question, r: TaskResult, graded?: 'local' | 'ai') => Promise<void>;
  finishLesson: (q: LessonQuestion, results: TaskResult[]) => Promise<LessonResult>;
  onNext: () => void;
}) {
  const stages = useMemo(() => stagesFor(q), [q]);
  const [index, setIndex] = useState(0);
  const [ruleOpen, setRuleOpen] = useState(false);
  const results = useRef<TaskResult[]>([]);
  const [outcome, setOutcome] = useState<LessonResult | null>(null);
  const [finishing, setFinishing] = useState(false);
  const stage = stages[index]!;
  const card = q.card;
  const de = q.de;

  const forward = async () => {
    const nextStage = stages[index + 1];
    if (nextStage === 'done' && !outcome) {
      setFinishing(true);
      setOutcome(await finishLesson(q, results.current));
      setFinishing(false);
    }
    setIndex((i) => Math.min(i + 1, stages.length - 1));
    window.scrollTo({ top: 0 });
  };
  const back = () => setIndex((i) => Math.max(0, i - 1));

  const record = async (r: TaskResult, graded: 'local' | 'ai' = 'local') => {
    results.current.push(r);
    await logTask(q, r, graded);
  };

  // Regel nachschlagen, wenn die Erklär-Bildschirme fehlen (kurze Lektion, Auffrischen)
  const ruleButton = !q.full && stage !== 'done' && (
    <button
      type="button"
      onClick={() => setRuleOpen(true)}
      className="inline-flex min-h-10 items-center gap-1.5 self-start rounded-full px-3 text-sm font-semibold text-primary-700 ring-1 ring-primary-200 hover:bg-primary-50 dark:text-primary-300 dark:ring-primary-900 dark:hover:bg-slate-900"
    >
      <Icon name="book2" className="size-4" />
      Regel ansehen
    </button>
  );

  return (
    <div className="flex flex-1 flex-col">
      <StepBar steps={stages.length} current={index} label={stageLabel(stage, q)} />
      {ruleButton && <div className="-mt-2 mb-3">{ruleButton}</div>}
      {stage === 'intro' && <IntroScreen card={card} de={de} onNext={() => void forward()} />}
      {stage === 'build' && <BuildScreen card={card} de={de} onNext={() => void forward()} onBack={back} />}
      {stage === 'explain' && <ExplainScreen card={card} de={de} onNext={() => void forward()} onBack={back} />}
      {stage === 'examples' && <ExamplesScreen card={card} de={de} onNext={() => void forward()} onBack={back} />}
      {stage === 'mc' && <McBlock q={q} onRecord={record} onDone={() => void forward()} />}
      {stage === 'write' && <WriteBlock q={q} onRecord={record} onDone={() => void forward()} finishing={finishing} />}
      {stage === 'done' && outcome && <DoneScreen card={card} de={de} outcome={outcome} refresh={q.kind === 'refresh'} onNext={onNext} />}
      {ruleOpen && <RuleSheet card={card} de={de} onClose={() => setRuleOpen(false)} />}
    </div>
  );
}

// ─── Erklär-Bildschirme ─────────────────────────────────────────────────────

function NavButtons({ onNext, onBack, label = 'Weiter' }: { onNext: () => void; onBack?: () => void; label?: string }) {
  return (
    <>
      <Button block onClick={onNext} autoFocus>
        {label}
      </Button>
      {onBack && (
        <Button block variant="ghost" onClick={onBack}>
          Zurück
        </Button>
      )}
    </>
  );
}

function IntroScreen({ card, de, onNext }: { card: GrammarCard; de: boolean; onNext: () => void }) {
  return (
    <Screen footer={<NavButtons onNext={onNext} />}>
      <div className="pt-6">
        <p className="text-sm font-semibold text-primary-700 dark:text-primary-300">Neues Thema</p>
        <h2 className="mt-1 text-3xl leading-tight font-bold">{card.name}</h2>
      </div>
      <p className="text-lg leading-relaxed text-slate-700 dark:text-slate-200">{card.intro ? pick(card.intro, de) : card.use}</p>
    </Screen>
  );
}

function BuildScreen({ card, de, onNext, onBack }: { card: GrammarCard; de: boolean; onNext: () => void; onBack: () => void }) {
  return (
    <Screen footer={<NavButtons onNext={onNext} onBack={onBack} />}>
      <BiteCard
        kicker={buildLabel(card)}
        title={card.name}
        text={card.build ? pick(card.build.text, de) : card.form}
        example={card.build?.example}
      />
    </Screen>
  );
}

function ExplainScreen({ card, de, onNext, onBack }: { card: GrammarCard; de: boolean; onNext: () => void; onBack: () => void }) {
  const steps = card.steps ?? [];
  const [i, setI] = useState(0);
  const step = steps[i]!;
  const touch = useRef<number | null>(null);
  const go = (d: number) => {
    if (i + d < 0) return onBack();
    if (i + d >= steps.length) return onNext();
    setI(i + d);
  };
  return (
    <Screen footer={<NavButtons onNext={() => go(1)} onBack={() => go(-1)} />}>
      <div
        onTouchStart={(e) => (touch.current = e.touches[0]?.clientX ?? null)}
        onTouchEnd={(e) => {
          const start = touch.current;
          const end = e.changedTouches[0]?.clientX;
          touch.current = null;
          if (start === null || end === undefined || Math.abs(end - start) < 50) return;
          if (end < start && i < steps.length - 1) setI(i + 1);
          if (end > start && i > 0) setI(i - 1);
        }}
      >
        <BiteCard key={i} kicker={`Karte ${i + 1} / ${steps.length}`} title={pick(step.title, de)} text={pick(step.text, de)} example={step.example} />
      </div>
      <div className="flex justify-center gap-1.5" aria-hidden="true">
        {steps.map((_, k) => (
          <span key={k} className={`h-2 rounded-full transition-all ${k === i ? 'w-5 bg-primary-600' : 'w-2 bg-slate-300 dark:bg-slate-700'}`} />
        ))}
      </div>
    </Screen>
  );
}

function ExamplesScreen({ card, de, onNext, onBack }: { card: GrammarCard; de: boolean; onNext: () => void; onBack: () => void }) {
  const c = card.contrast;
  const more = (card.examples ?? []).slice(0, c ? 2 : 3);
  return (
    <Screen footer={<NavButtons onNext={onNext} onBack={onBack} />}>
      {c && (
        <>
          <div className="rounded-2xl bg-emerald-50 p-4 ring-1 ring-emerald-200 dark:bg-emerald-950/40 dark:ring-emerald-900">
            <p className="mb-1.5 flex items-center gap-1.5 text-sm font-bold text-emerald-700 dark:text-emerald-400">
              <Icon name="check" className="size-4" /> Richtig
            </p>
            <Marked sentence={c.right.sentence} marks={c.right.mark} tone="good" />
            <p className="mt-2 text-[0.95rem] text-slate-600 dark:text-slate-300">{pick(c.right.why, de)}</p>
          </div>
          <div className="rounded-2xl bg-red-50 p-4 ring-1 ring-red-200 dark:bg-red-950/40 dark:ring-red-900">
            <p className="mb-1.5 flex items-center gap-1.5 text-sm font-bold text-red-700 dark:text-red-400">
              <Icon name="x" className="size-4" /> Typischer Fehler
            </p>
            <Marked sentence={c.wrong.sentence} marks={c.wrong.mark} tone="bad" />
            <p className="mt-2 text-[0.95rem] text-slate-600 dark:text-slate-300">{pick(c.wrong.why, de)}</p>
          </div>
        </>
      )}
      {more.length > 0 && (
        <div className="rounded-2xl bg-white p-4 ring-1 ring-slate-200 dark:bg-slate-900 dark:ring-slate-800">
          <p className="text-xs font-semibold tracking-wider text-slate-500 uppercase dark:text-slate-400">Weitere Beispiele</p>
          <ul className="mt-2 space-y-2.5">
            {more.map((e) => (
              <li key={e.sentence}>
                <p lang="en" className="font-medium">
                  {e.sentence}
                </p>
                {e.translation && <p className="text-sm text-slate-500 dark:text-slate-400">{e.translation}</p>}
              </li>
            ))}
          </ul>
        </div>
      )}
    </Screen>
  );
}

// ─── Üben: Auswahl ──────────────────────────────────────────────────────────

function McBlock({ q, onRecord, onDone }: { q: LessonQuestion; onRecord: (r: TaskResult) => Promise<void>; onDone: () => void }) {
  // Falsch beantwortete Aufgaben kommen am Ende einmal wieder
  const [queue, setQueue] = useState<McQuestion[]>(q.mc);
  const [i, setI] = useState(0);
  const retried = useRef(new Set<McQuestion>());
  const total = q.mc.length;
  const current = queue[i]!;
  const done = Math.min(i, total);

  const answered = async (correct: boolean, help: HelpLevel) => {
    await onRecord({ type: 'mc', correct, help, score: correct ? MC_SCORE.correct : MC_SCORE.wrong });
    if (!correct && !retried.current.has(current)) {
      retried.current.add(current);
      setQueue((qq) => [...qq, current]);
    }
  };
  const next = () => {
    if (i + 1 >= queue.length) onDone();
    else setI(i + 1);
  };

  return (
    <>
      <p className="-mt-2 mb-3 text-sm text-slate-500 dark:text-slate-400">
        {i < total ? `Aufgabe ${done + 1} von ${total}` : 'Noch einmal'}
      </p>
      <LessonMc key={i} q={q} mc={current} onAnswered={answered} onNext={next} />
    </>
  );
}

function LessonMc({ q, mc, onAnswered, onNext }: { q: LessonQuestion; mc: McQuestion; onAnswered: (correct: boolean, help: HelpLevel) => Promise<void>; onNext: () => void }) {
  const { card, de, lang } = q;
  const two = !!mc.second;
  const labels = mc.secondLabels ?? ['1.', '2.'];
  const [picked, setPicked] = useState<number | null>(null);
  const [picked2, setPicked2] = useState<number | null>(null);
  const [revealed, setRevealed] = useState(false);
  const [correct, setCorrect] = useState(false);
  const [help, setHelp] = useState<HelpLevel>(0);

  const resolve = async (a: number, b: number | null) => {
    const ok = a === mc.correctIndex && (!mc.second || b === mc.second.correctIndex);
    setRevealed(true);
    setCorrect(ok);
    await onAnswered(ok, help);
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

  // Warum? Eigene Begründung der Aufgabe, sonst der Titel der passenden Regel-Karte
  const why = mc.explain || ruleFor(card, mc.help, de)?.title;

  return (
    <div className="flex flex-1 flex-col gap-4">
      <div className="rounded-3xl bg-white p-5 shadow-sm ring-1 ring-slate-200 dark:bg-slate-900 dark:ring-slate-800">
        <p className="text-sm text-slate-500 dark:text-slate-400">{mcPromptLabel(mc.variant, lang)}</p>
        {mc.prompt && (
          <p lang="en" className={`mt-3 leading-snug font-semibold break-words ${mc.prompt.length > 60 ? 'text-xl' : 'text-2xl'}`}>
            {mc.prompt}
          </p>
        )}
        {mc.promptHint && mc.variant === 'grammar-gap' && <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">{mc.promptHint}</p>}
      </div>

      {two ? (
        <div className="flex flex-col gap-4">
          <section className="flex flex-col gap-2">
            <h3 className="text-sm font-medium text-slate-600 dark:text-slate-300">{labels[0]}</h3>
            <OptionList label={labels[0]} options={mc.options} correctIndex={mc.correctIndex} picked={picked} revealed={revealed} lang="en" onPick={pickFirst} />
          </section>
          <section className="flex flex-col gap-2">
            <h3 className="text-sm font-medium text-slate-600 dark:text-slate-300">{labels[1]}</h3>
            <OptionList
              label={labels[1]}
              options={mc.second!.options}
              correctIndex={mc.second!.correctIndex}
              picked={picked2}
              revealed={revealed}
              lang={de ? 'de' : 'en'}
              onPick={pickSecond}
            />
          </section>
        </div>
      ) : (
        <OptionList label="Antworten" options={mc.options} correctIndex={mc.correctIndex} picked={picked} revealed={revealed} lang="en" onPick={pickFirst} />
      )}

      {!revealed && <HelpBox card={card} help={mc.help} de={de} level={help} onLevel={setHelp} />}

      {revealed && (
        <div
          role="status"
          className={`rounded-2xl p-4 ring-1 ${
            correct
              ? 'bg-emerald-50 text-emerald-950 ring-emerald-200 dark:bg-emerald-950/50 dark:text-emerald-50 dark:ring-emerald-900'
              : 'bg-red-50 text-red-950 ring-red-200 dark:bg-red-950/50 dark:text-red-50 dark:ring-red-900'
          }`}
        >
          <p className="flex items-center gap-2 font-semibold">
            <Icon name={correct ? 'check' : 'x'} className="size-5" />
            {correct ? 'Richtig!' : 'Nicht ganz.'}
          </p>
          {!correct && !two && (
            <p className="mt-1">
              Richtig: <span lang="en" className="font-semibold">{mc.options[mc.correctIndex]?.text}</span>
            </p>
          )}
          {why && <p className="mt-1 text-[0.95rem]">{why}</p>}
        </div>
      )}

      {revealed && (
        <div className="mt-auto pt-2">
          <Button block onClick={onNext} autoFocus>
            Weiter
          </Button>
        </div>
      )}
    </div>
  );
}

// ─── Üben: selbst schreiben ─────────────────────────────────────────────────

function helpOf(task: GrammarTask) {
  return task.kind === 'explain' ? undefined : task.item;
}

function WriteBlock({
  q,
  onRecord,
  onDone,
  finishing,
}: {
  q: LessonQuestion;
  onRecord: (r: TaskResult, graded: 'local' | 'ai') => Promise<void>;
  onDone: () => void;
  finishing: boolean;
}) {
  const [i, setI] = useState(0);
  const [help, setHelp] = useState<HelpLevel>(0);
  const task = q.tasks[i]!;
  const helpRef = useRef<HelpLevel>(0);
  helpRef.current = help;
  const rule = ruleFor(q.card, helpOf(task), q.de);

  const onSubmit = async (score: number, graded: 'local' | 'ai'): Promise<SubmitResult> => {
    const correct = score >= SRS.writeCorrectScore;
    await onRecord({ type: 'write', correct, help: helpRef.current, score }, graded === 'ai' ? 'ai' : 'local');
    return { correct, events: [] };
  };
  const next = () => {
    if (i + 1 >= q.tasks.length) onDone();
    else {
      setI(i + 1);
      setHelp(0);
    }
  };

  return (
    <>
      <p className="-mt-2 mb-3 text-sm text-slate-500 dark:text-slate-400">
        Aufgabe {i + 1} von {q.tasks.length}
        {finishing && ' · wird gespeichert …'}
      </p>
      <GrammarWriteView
        key={i}
        question={{ ...q, type: 'grammar-write', task }}
        onSubmit={(score, graded) => onSubmit(score, graded as 'local' | 'ai')}
        onDefer={async () => {}}
        onNext={next}
        extra={{
          de: q.de,
          allowDefer: false,
          why: rule?.title,
          rule: rule ? <RuleCard {...rule} compact /> : undefined,
          help: <HelpBox card={q.card} help={helpOf(task)} de={q.de} level={help} onLevel={setHelp} note="Mit Hilfe zählt die Aufgabe weniger." />,
        }}
      />
    </>
  );
}

// ─── Abschluss ──────────────────────────────────────────────────────────────

function DoneScreen({ card, de, outcome, refresh, onNext }: { card: GrammarCard; de: boolean; outcome: LessonResult; refresh: boolean; onNext: () => void }) {
  const summary = card.summary ?? [];
  const label = nextRefreshLabel(outcome.progress, new Date());
  return (
    <Screen
      footer={
        <Button block onClick={onNext} autoFocus>
          Weiter
        </Button>
      }
    >
      <div className="pt-4 text-center">
        <div
          className={`mx-auto grid size-16 place-items-center rounded-full ${
            outcome.passed ? 'bg-emerald-100 text-emerald-700 dark:bg-emerald-950 dark:text-emerald-300' : 'bg-amber-100 text-amber-700 dark:bg-amber-950 dark:text-amber-300'
          }`}
        >
          <Icon name={outcome.passed ? 'check' : 'refresh'} className="size-8" />
        </div>
        <h2 className="mt-3 text-2xl font-bold">{refresh ? (outcome.passed ? 'Aufgefrischt!' : 'Das üben wir nochmal') : 'Geschafft!'}</h2>
        <p className="mt-1 text-slate-500 dark:text-slate-400">{card.name}</p>
      </div>
      {summary.length > 0 && (
        <ul className="flex flex-col gap-2.5">
          {summary.map((s, k) => (
            <li key={k} className="flex gap-3 rounded-2xl bg-white p-4 ring-1 ring-slate-200 dark:bg-slate-900 dark:ring-slate-800">
              <span className="mt-0.5 grid size-5 shrink-0 place-items-center rounded-full bg-emerald-600 text-white">
                <Icon name="check" className="size-3.5" />
              </span>
              <span className="leading-snug">{pick(s, de)}</span>
            </li>
          ))}
        </ul>
      )}
      <p className="text-center">
        <span className="inline-flex items-center gap-1.5 rounded-full bg-slate-100 px-3 py-1.5 text-sm text-slate-700 dark:bg-slate-800 dark:text-slate-200">
          <Icon name="calendar" className="size-4" />
          {label}
        </span>
      </p>
    </Screen>
  );
}
