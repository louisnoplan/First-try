import { useEffect, useId, useMemo, useRef, useState, type FormEvent } from 'react';
import { useNavigate, useSearchParams } from 'react-router';
import { Button } from '@/components/Button';
import { ConfirmDialog } from '@/components/ConfirmDialog';
import { EmptyState } from '@/components/EmptyState';
import { Icon } from '@/components/Icon';
import { Skeleton } from '@/components/Skeleton';
import { LIBRARY_LANGUAGE } from '@/domain/library/chapter';
import { languageInfo } from '@/domain/languages';
import { buildFinalTest, finalPrompt, finalResult, type FinalAnswer, type FinalItem } from '@/domain/library/finalTest';
import { isNoArticle } from '@/domain/grammar/tasks';
import type { GrammarCard } from '@/domain/types';
import { mcPromptLabel } from '../study/labels';
import { OrderBoard } from '../grammar/OrderBoard';
import { ProgressBar } from './ProgressBar';
import { useAppSetting } from '@/data/appSettings';
import { useChapter } from './ChapterPage';
import { chapterPath, topicPath } from './paths';

const LANG = languageInfo(LIBRARY_LANGUAGE);
const inputClass =
  'w-full rounded-xl bg-white px-4 py-3 text-lg ring-1 ring-slate-300 placeholder:text-slate-400 focus:ring-2 focus:ring-primary-500 focus:outline-none dark:bg-slate-950 dark:ring-slate-700';

/**
 * Route /abschlusstest?kapitel=<id>: etwa 15 gemischte Aufgaben ohne Regel-Hinweis.
 * Lokal geprüft (offline), ändert den Lernstand nicht. Am Ende: Ergebnis, Fehler mit
 * Begründung, schwächste Themen.
 */
export function FinalTestPage() {
  const [params] = useSearchParams();
  const id = params.get('kapitel') ?? undefined;
  const chapter = useChapter(id);
  const navigate = useNavigate();
  const [round, setRound] = useState(0);
  const explainDe = useAppSetting('grammarExplainDe');
  // Den Test nur einmal je Runde zusammenstellen – nicht bei jeder Änderung in der Datenbank
  const [items, setItems] = useState<{ round: number; list: FinalItem[] } | null>(null);
  useEffect(() => {
    if (chapter && items?.round !== round) setItems({ round, list: buildFinalTest(chapter.topics, Math.random, undefined, explainDe) });
  }, [chapter, items, round, explainDe]);

  const back = chapter ? chapterPath(chapter.deck.libraryId!) : '/sprachen';
  const leave = () => void navigate(back, { replace: true });

  if (chapter === undefined || (chapter && !items)) return <Shell onClose={leave}><Skeleton className="h-64" /></Shell>;
  if (!chapter) return <Shell onClose={leave}><EmptyState icon="grammar" title="Kapitel nicht geladen" text="Lade das Kapitel zuerst unter Englisch → Grammatik." /></Shell>;
  if (!items!.list.length)
    return (
      <Shell onClose={leave}>
        <EmptyState icon="grammar" title="Kein Test möglich" text="Dieses Kapitel hat noch keine Aufgaben, die die App selbst prüfen kann." />
      </Shell>
    );
  return <Run key={round} title={chapter.deck.name} items={items!.list} topics={chapter.topics} chapterId={chapter.deck.libraryId!} onClose={leave} onAgain={() => setRound(round + 1)} />;
}

function Shell({ children, onClose, progress, title = 'Abschlusstest' }: { children: React.ReactNode; onClose: () => void; progress?: number; title?: string }) {
  return (
    <div className="flex min-h-dvh flex-col">
      <header className="pt-safe sticky top-0 z-10 bg-slate-50/90 backdrop-blur dark:bg-slate-950/90">
        <div className="mx-auto flex h-14 max-w-xl items-center gap-3 px-4">
          <button type="button" onClick={onClose} aria-label="Test beenden" className="-ml-2 grid size-12 place-items-center rounded-xl hover:bg-slate-200/60 dark:hover:bg-slate-800">
            <Icon name="x" />
          </button>
          <h1 className="flex-1 truncate font-semibold">{title}</h1>
        </div>
        {progress !== undefined && (
          <div className="mx-auto max-w-xl px-4 pb-2">
            <ProgressBar value={progress} total={1} label={`Fortschritt: ${Math.round(progress * 100)} %`} />
          </div>
        )}
      </header>
      <main className="mx-auto flex w-full max-w-xl flex-1 flex-col px-4 pt-2 pb-8">{children}</main>
    </div>
  );
}

function Run({
  title,
  items,
  topics,
  chapterId,
  onClose,
  onAgain,
}: {
  title: string;
  items: FinalItem[];
  topics: GrammarCard[];
  chapterId: string;
  onClose: () => void;
  onAgain: () => void;
}) {
  const [answers, setAnswers] = useState<(FinalAnswer | undefined)[]>([]);
  const [confirm, setConfirm] = useState(false);
  const index = answers.length;
  const finished = index >= items.length;
  const close = () => (index > 0 && !finished ? setConfirm(true) : onClose());

  return (
    <Shell onClose={close} progress={index / items.length} title={`Abschlusstest · ${title}`}>
      {finished ? (
        <ResultView items={items} answers={answers} topics={topics} chapterId={chapterId} onAgain={onAgain} onDone={onClose} />
      ) : (
        <ItemView key={index} item={items[index]!} step={index + 1} total={items.length} onAnswer={(a) => setAnswers([...answers, a])} />
      )}
      <ConfirmDialog open={confirm} title="Test abbrechen?" confirmLabel="Abbrechen" onConfirm={onClose} onCancel={() => setConfirm(false)}>
        Der Test zählt nicht für deinen Lernstand. Deine Antworten gehen verloren.
      </ConfirmDialog>
    </Shell>
  );
}

function Prompt({ step, total, label, children }: { step: number; total: number; label: string; children?: React.ReactNode }) {
  return (
    <div className="rounded-3xl bg-white p-6 text-center shadow-sm ring-1 ring-slate-200 dark:bg-slate-900 dark:ring-slate-800">
      <div className="flex items-center justify-between gap-2 text-sm text-slate-500 dark:text-slate-400">
        <span className="text-left">{label}</span>
        <span className="shrink-0">
          {step}/{total}
        </span>
      </div>
      {children}
    </div>
  );
}

function ItemView({ item, step, total, onAnswer }: { item: FinalItem; step: number; total: number; onAnswer: (a: FinalAnswer) => void }) {
  switch (item.kind) {
    case 'mc':
      return <McItem item={item} step={step} total={total} onAnswer={onAnswer} />;
    case 'gap':
    case 'fix':
      return <TextItem item={item} step={step} total={total} onAnswer={onAnswer} />;
    case 'order':
      return <OrderItem item={item} step={step} total={total} onAnswer={onAnswer} />;
  }
}

function Choice({ label, options, picked, onPick }: { label?: string; options: { text: string }[]; picked: number | null; onPick: (i: number) => void }) {
  return (
    <section className="flex flex-col gap-2">
      {label && <h2 className="text-sm font-medium text-slate-600 dark:text-slate-300">{label}</h2>}
      <ul className="flex flex-col gap-2.5" aria-label={label ?? 'Antworten'}>
        {options.map((o, i) => (
          <li key={i}>
            <button
              type="button"
              lang={LANG.code}
              aria-pressed={i === picked}
              onClick={() => onPick(i)}
              className={`flex min-h-14 w-full items-center rounded-2xl px-4 py-3 text-left text-[1.05rem] ring-1 ${
                i === picked
                  ? 'bg-primary-50 font-medium text-primary-900 ring-2 ring-primary-500 dark:bg-slate-800 dark:text-primary-100'
                  : 'bg-white ring-slate-200 hover:bg-primary-50 dark:bg-slate-900 dark:ring-slate-700 dark:hover:bg-slate-800'
              }`}
            >
              {o.text}
            </button>
          </li>
        ))}
      </ul>
    </section>
  );
}

function McItem({ item, step, total, onAnswer }: { item: Extract<FinalItem, { kind: 'mc' }>; step: number; total: number; onAnswer: (a: FinalAnswer) => void }) {
  const { mc } = item;
  const [picked, setPicked] = useState<number | null>(null);
  const [picked2, setPicked2] = useState<number | null>(null);
  const two = !!mc.second;
  // Eine Liste: Antippen = Antwort. Zwei Listen: beide wählen, dann weiter.
  const pick = (i: number) => (two ? setPicked(i) : onAnswer({ kind: 'mc', picked: i }));
  return (
    <div className="flex flex-1 flex-col gap-4">
      <Prompt step={step} total={total} label={mcPromptLabel(mc.variant, LANG)}>
        {mc.prompt && (
          <p lang={LANG.code} className={`mt-4 leading-tight font-semibold break-words ${mc.prompt.length > 60 ? 'text-xl' : 'text-2xl'}`}>
            {mc.prompt}
          </p>
        )}
        {mc.promptHint && <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">{mc.promptHint}</p>}
      </Prompt>
      <div className="mt-auto flex flex-col gap-4">
        <Choice label={two ? mc.secondLabels?.[0] : undefined} options={mc.options} picked={picked} onPick={pick} />
        {two && <Choice label={mc.secondLabels?.[1]} options={mc.second!.options} picked={picked2} onPick={setPicked2} />}
        {two && (
          <Button block disabled={picked === null || picked2 === null} onClick={() => onAnswer({ kind: 'mc', picked: picked!, picked2: picked2! })}>
            Weiter
          </Button>
        )}
      </div>
    </div>
  );
}

function TextItem({ item, step, total, onAnswer }: { item: Extract<FinalItem, { kind: 'gap' | 'fix' }>; step: number; total: number; onAnswer: (a: FinalAnswer) => void }) {
  const gap = item.kind === 'gap';
  const [value, setValue] = useState(gap ? '' : item.item.wrong);
  const id = useId();
  const input = useRef<HTMLInputElement>(null);
  useEffect(() => input.current?.focus(), []);
  const zeroArticle = gap && [...item.item.answer, ...(item.item.options ?? [])].some(isNoArticle);
  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (value.trim()) onAnswer({ kind: 'text', value });
  };
  const label = gap ? 'Füll die Lücke' : item.item.task ? 'Form den Satz um' : 'Korrigiere den Satz';
  return (
    <form onSubmit={submit} className="flex flex-1 flex-col gap-4">
      <Prompt step={step} total={total} label={label}>
        {!gap && item.item.task && <p className="mt-3 text-sm font-medium text-slate-600 dark:text-slate-300">{item.item.task}</p>}
        <p lang={LANG.code} className="mt-3 text-xl leading-snug font-semibold break-words">
          {gap ? item.item.sentence : item.item.wrong}
        </p>
        {gap && item.item.hint && <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">{item.item.hint}</p>}
        {zeroArticle && <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">Kein Artikel? Dann „Ø“, „0“ oder „-“ eingeben.</p>}
      </Prompt>
      <div className="flex flex-col gap-1.5">
        <label htmlFor={id} className="text-sm font-medium text-slate-700 dark:text-slate-300">
          {gap ? 'Was gehört in die Lücke?' : 'Dein Satz'}
        </label>
        <input
          ref={input}
          id={id}
          lang={LANG.code}
          value={value}
          onChange={(e) => setValue(e.target.value)}
          autoCapitalize="off"
          autoCorrect="off"
          autoComplete="off"
          spellCheck={false}
          enterKeyHint="next"
          className={inputClass}
        />
      </div>
      <Button type="submit" block className="mt-auto" disabled={!value.trim()}>
        Weiter
      </Button>
    </form>
  );
}

function OrderItem({ item, step, total, onAnswer }: { item: Extract<FinalItem, { kind: 'order' }>; step: number; total: number; onAnswer: (a: FinalAnswer) => void }) {
  const [picked, setPicked] = useState<number[]>([]);
  return (
    <div className="flex flex-1 flex-col gap-4">
      <Prompt step={step} total={total} label="Bring die Wörter in die richtige Reihenfolge">
        {item.item.de && (
          <p lang="de" className="mt-4 text-lg font-medium">
            {item.item.de}
          </p>
        )}
      </Prompt>
      <OrderBoard tokens={item.tokens} picked={picked} onChange={setPicked} lang={LANG.code} />
      <Button block className="mt-auto" disabled={picked.length !== item.tokens.length} onClick={() => onAnswer({ kind: 'order', tokens: picked.map((i) => item.tokens[i]!) })}>
        Weiter
      </Button>
    </div>
  );
}

function ResultView({
  items,
  answers,
  topics,
  chapterId,
  onAgain,
  onDone,
}: {
  items: FinalItem[];
  answers: (FinalAnswer | undefined)[];
  topics: GrammarCard[];
  chapterId: string;
  onAgain: () => void;
  onDone: () => void;
}) {
  const navigate = useNavigate();
  const result = useMemo(() => finalResult(items, answers), [items, answers]);
  const name = (id: string) => topics.find((t) => t.id === id)?.name ?? 'Thema';
  const percent = Math.round((result.correct / result.total) * 100);
  return (
    <div className="flex flex-col gap-6">
      <section className="rounded-3xl bg-white p-6 text-center shadow-sm ring-1 ring-slate-200 dark:bg-slate-900 dark:ring-slate-800">
        <p className="text-sm text-slate-500 dark:text-slate-400">Ergebnis</p>
        <p className="mt-2 text-4xl font-bold">
          {result.correct}/{result.total}
        </p>
        <p className="mt-1 text-slate-600 dark:text-slate-300">
          {percent} % richtig{percent >= 90 ? ' – sehr gut!' : percent >= 70 ? ' – gut, ein paar Lücken.' : ' – da lohnt sich noch Übung.'}
        </p>
        <p className="mt-2 text-xs text-slate-500 dark:text-slate-400">Der Test ändert deinen Lernstand nicht.</p>
      </section>

      {result.weakest.length > 0 && (
        <section>
          <h2 className="mb-2 font-semibold">Hier lohnt sich Übung</h2>
          <ul className="flex flex-col gap-2">
            {result.weakest.map((w) => {
              const topic = topics.find((t) => t.id === w.cardId);
              return (
                <li key={w.cardId}>
                  <button
                    type="button"
                    onClick={() => topic?.libraryTopicId && void navigate(topicPath(chapterId, topic.libraryTopicId))}
                    className="flex min-h-14 w-full items-center gap-3 rounded-2xl bg-white px-4 py-3 text-left ring-1 ring-slate-200 hover:bg-slate-50 dark:bg-slate-900 dark:ring-slate-800 dark:hover:bg-slate-800"
                  >
                    <span className="flex-1 font-medium">{name(w.cardId)}</span>
                    <span className="text-sm text-slate-500 dark:text-slate-400">
                      {w.wrong} von {w.total} falsch
                    </span>
                    <Icon name="chevronRight" className="size-5 text-slate-400" />
                  </button>
                </li>
              );
            })}
          </ul>
        </section>
      )}

      {result.errors.length > 0 && (
        <section>
          <h2 className="mb-2 font-semibold">Deine Fehler</h2>
          <ul className="flex flex-col gap-3">
            {result.errors.map((e) => (
              <li key={e.index} className="rounded-2xl bg-white p-4 ring-1 ring-slate-200 dark:bg-slate-900 dark:ring-slate-800">
                <p className="text-xs text-slate-500 dark:text-slate-400">{name(e.cardId)}</p>
                <p lang={LANG.code} className="mt-1 font-medium">
                  {finalPrompt(items[e.index]!)}
                </p>
                {e.given && (
                  <p lang={LANG.code} className="mt-1 text-red-700 dark:text-red-300">
                    <span className="sr-only">Deine Antwort: </span>
                    <span aria-hidden>✗ </span>
                    {e.given}
                  </p>
                )}
                <p lang={LANG.code} className="font-medium text-emerald-800 dark:text-emerald-300">
                  <span className="sr-only">Richtig: </span>
                  <span aria-hidden>✓ </span>
                  {e.expected}
                </p>
                {e.why && <p className="mt-1 text-sm text-slate-600 dark:text-slate-300">Warum: {e.why}</p>}
              </li>
            ))}
          </ul>
        </section>
      )}

      <div className="flex flex-col gap-3">
        <Button onClick={onAgain}>Neuer Test</Button>
        <Button variant="secondary" onClick={onDone}>
          Zurück zum Kapitel
        </Button>
      </div>
    </div>
  );
}
