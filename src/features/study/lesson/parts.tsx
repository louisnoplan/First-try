import { useEffect, useRef, type ReactNode } from 'react';
import { Icon } from '@/components/Icon';
import type { Bi, GrammarCard, GrammarStep, TaskHelp } from '@/domain/types';
import type { HelpLevel } from '@/domain/grammar/lesson';

/**
 * Bausteine der Grammatik-Lektion: Text in der eingestellten Sprache, Schritt-Balken,
 * Regel-Karte, markierte Sätze und der Hilfe-Button (Tipp → Regel-Karte, nie die Lösung).
 */

/** Text in der eingestellten Sprache */
export const pick = (b: Bi | undefined, de: boolean): string => (b ? (de ? b.de : b.en) : '');

/** Regel-Karte für die Hilfe: die verknüpfte Erklär-Karte, sonst die Bildung */
export function ruleFor(card: GrammarCard, help: TaskHelp | undefined, de: boolean): { title: string; text: string; example?: string } | null {
  const step = help?.step !== undefined ? card.steps?.[help.step] : undefined;
  if (step) return { title: pick(step.title, de), text: pick(step.text, de), example: step.example };
  if (card.build) return { title: buildLabel(card), text: pick(card.build.text, de), example: card.build.example };
  return null;
}

/** Überschrift des Bildungs-Schritts je Lerntyp */
export function buildLabel(card: GrammarCard): string {
  switch (card.learnType) {
    case 'rule':
      return 'Die Regel';
    case 'memo':
      return 'Das Muster';
    default:
      return 'So wird es gebildet';
  }
}

/** Fortschritt innerhalb der Lektion: ein Balken pro Schritt */
export function StepBar({ steps, current, label }: { steps: number; current: number; label: string }) {
  return (
    <div className="mb-4">
      <div
        className="flex gap-1.5"
        role="progressbar"
        aria-label={`Schritt ${current + 1} von ${steps}: ${label}`}
        aria-valuemin={1}
        aria-valuemax={steps}
        aria-valuenow={current + 1}
      >
        {Array.from({ length: steps }, (_, i) => (
          <span
            key={i}
            className={`h-1.5 flex-1 rounded-full transition-colors ${
              i < current ? 'bg-primary-600' : i === current ? 'bg-primary-600/45 dark:bg-primary-500/50' : 'bg-slate-200 dark:bg-slate-800'
            }`}
          />
        ))}
      </div>
      <p className="mt-3 text-xs font-semibold tracking-wider text-slate-500 uppercase dark:text-slate-400">{label}</p>
    </div>
  );
}

/** Satz mit hervorgehobenen Stellen */
export function Marked({ sentence, marks, tone }: { sentence: string; marks: string[]; tone: 'good' | 'bad' }) {
  const parts: { text: string; hit: boolean }[] = [];
  let rest = sentence;
  while (rest) {
    let best: { i: number; m: string } | null = null;
    for (const m of marks) {
      const i = rest.indexOf(m);
      if (i >= 0 && m && (!best || i < best.i)) best = { i, m };
    }
    if (!best) {
      parts.push({ text: rest, hit: false });
      break;
    }
    if (best.i > 0) parts.push({ text: rest.slice(0, best.i), hit: false });
    parts.push({ text: best.m, hit: true });
    rest = rest.slice(best.i + best.m.length);
  }
  const hit = tone === 'good' ? 'bg-emerald-200/80 dark:bg-emerald-800/70' : 'bg-red-200/80 dark:bg-red-900/80';
  return (
    <p lang="en" className="text-xl leading-snug font-semibold">
      {parts.map((p, i) =>
        p.hit ? (
          <mark key={i} className={`rounded-md px-1 text-inherit ${hit}`}>
            {p.text}
          </mark>
        ) : (
          <span key={i}>{p.text}</span>
        ),
      )}
    </p>
  );
}

/** Eine kleine Regel-Karte (Erklärung, Hilfe, Regel nachschlagen) */
export function RuleCard({ title, text, example, compact = false }: { title: string; text: string; example?: string; compact?: boolean }) {
  return (
    <div className={`rounded-2xl border-l-4 border-primary-500 bg-white ring-1 ring-slate-200 dark:bg-slate-900 dark:ring-slate-800 ${compact ? 'p-3.5' : 'p-4'}`}>
      <p className={`font-semibold ${compact ? '' : 'text-lg'}`}>{title}</p>
      <p className={`mt-1 whitespace-pre-line text-slate-600 dark:text-slate-300 ${compact ? 'text-sm' : ''}`}>{text}</p>
      {example && (
        <p lang="en" className={`mt-2 font-medium ${compact ? 'text-sm' : ''}`}>
          {example}
        </p>
      )}
    </div>
  );
}

/** Große Erklär-Karte (Bildung, Erklärung) */
export function BiteCard({ kicker, title, text, example, exampleDe }: { kicker?: string; title: string; text: string; example?: string; exampleDe?: string }) {
  return (
    <div className="flex min-h-64 flex-col gap-3 rounded-3xl bg-white p-6 shadow-sm ring-1 ring-slate-200 dark:bg-slate-900 dark:ring-slate-800">
      {kicker && <p className="text-xs font-semibold tracking-wider text-primary-700 uppercase dark:text-primary-300">{kicker}</p>}
      <h2 className="text-xl leading-snug font-bold">{title}</h2>
      <p className="text-[1.05rem] leading-relaxed whitespace-pre-line text-slate-700 dark:text-slate-200">{text}</p>
      {example && (
        <div className="mt-auto rounded-xl bg-slate-100 px-4 py-3 dark:bg-slate-800">
          <p lang="en" className="font-semibold">
            {example}
          </p>
          {exampleDe && <p className="mt-0.5 text-sm text-slate-500 dark:text-slate-400">{exampleDe}</p>}
        </div>
      )}
    </div>
  );
}

/**
 * Hilfe-Button: 1× Tipp, 2× die passende Regel-Karte. Die Lösung zeigt er nie.
 * Ohne Tipp zeigt schon das erste Tippen die Regel-Karte.
 */
export function HelpBox({
  card,
  help,
  de,
  level,
  onLevel,
  note,
}: {
  card: GrammarCard;
  help: TaskHelp | undefined;
  de: boolean;
  level: HelpLevel;
  onLevel: (l: HelpLevel) => void;
  /** Hinweis zur Wertung (beim Schreiben) */
  note?: string;
}) {
  const rule = ruleFor(card, help, de);
  const tip = pick(help?.tip, de);
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (level > 0) ref.current?.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
  }, [level]);
  if (!tip && !rule) return null;
  const nextLevel: HelpLevel = level === 0 && tip ? 1 : 2;
  const canMore = level === 1 && !!rule;
  return (
    <div ref={ref} className="flex flex-col gap-3" aria-live="polite">
      {level >= 1 && tip && (
        <div className="rounded-2xl bg-amber-50 p-4 text-amber-950 ring-1 ring-amber-200 dark:bg-amber-950/40 dark:text-amber-100 dark:ring-amber-900">
          <p className="text-xs font-semibold tracking-wider uppercase">Tipp</p>
          <p className="mt-1">{tip}</p>
        </div>
      )}
      {level === 2 && rule && <RuleCard {...rule} compact />}
      {(level === 0 || canMore) && (
        <button
          type="button"
          onClick={() => onLevel(nextLevel)}
          className="inline-flex min-h-11 items-center gap-2 self-start rounded-full bg-primary-50 px-4 text-[0.95rem] font-semibold text-primary-700 hover:bg-primary-100 dark:bg-blue-950 dark:text-primary-300 dark:hover:bg-primary-900"
        >
          <Icon name="bulb" className="size-5" />
          {level === 0 ? 'Hilfe' : 'Regel zeigen'}
        </button>
      )}
      {note && level > 0 && <p className="text-sm text-slate-500 dark:text-slate-400">{note}</p>}
    </div>
  );
}

/** Regel nachschlagen (kurze Lektion, Auffrischen): alle Karten des Themas */
export function RuleSheet({ card, de, onClose }: { card: GrammarCard; de: boolean; onClose: () => void }) {
  const steps: GrammarStep[] = card.steps ?? [];
  const closeRef = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    closeRef.current?.focus();
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);
  return (
    <div role="dialog" aria-modal="true" aria-label="Regel" className="fixed inset-0 z-30 flex flex-col bg-slate-50 dark:bg-slate-950">
      <div className="pt-safe mx-auto flex w-full max-w-xl items-center gap-3 px-4 py-3">
        <h2 className="flex-1 text-lg font-semibold">{card.name}</h2>
        <button ref={closeRef} type="button" onClick={onClose} aria-label="Schließen" className="grid size-12 place-items-center rounded-xl hover:bg-slate-200/60 dark:hover:bg-slate-800">
          <Icon name="x" />
        </button>
      </div>
      <div className="mx-auto flex w-full max-w-xl flex-1 flex-col gap-3 overflow-y-auto px-4 pb-8">
        {card.intro && <p className="text-slate-600 dark:text-slate-300">{pick(card.intro, de)}</p>}
        {card.build && <RuleCard title={buildLabel(card)} text={pick(card.build.text, de)} example={card.build.example} compact />}
        {steps.map((s, i) => (
          <RuleCard key={i} title={pick(s.title, de)} text={pick(s.text, de)} example={s.example} compact />
        ))}
        {!card.build && !steps.length && <RuleCard title={card.name} text={card.form} compact />}
      </div>
    </div>
  );
}

/** Bildschirm-Gerüst: Inhalt oben, Knöpfe unten */
export function Screen({ children, footer }: { children: ReactNode; footer: ReactNode }) {
  return (
    <div className="flex flex-1 flex-col gap-4">
      <div className="flex flex-col gap-4">{children}</div>
      <div className="mt-auto flex flex-col gap-2 pt-2">{footer}</div>
    </div>
  );
}

/** Themenseite: alles zum Nachlesen, als kleine Karten statt eines Textblocks */
export function TopicOverview({ card, de }: { card: GrammarCard; de: boolean }) {
  const c = card.contrast;
  return (
    <div className="flex flex-col gap-3">
      {card.intro && <p className="text-[1.05rem] leading-relaxed text-slate-700 dark:text-slate-200">{pick(card.intro, de)}</p>}
      {card.build && <RuleCard title={buildLabel(card)} text={pick(card.build.text, de)} example={card.build.example} compact />}
      {(card.steps ?? []).map((s, i) => (
        <RuleCard key={i} title={pick(s.title, de)} text={pick(s.text, de)} example={s.example} compact />
      ))}
      {c && (
        <div className="grid gap-2 rounded-2xl bg-white p-3.5 ring-1 ring-slate-200 dark:bg-slate-900 dark:ring-slate-800">
          <div className="flex gap-2">
            <Icon name="check" className="mt-1 size-4 shrink-0 text-emerald-600" />
            <div>
              <Marked sentence={c.right.sentence} marks={c.right.mark} tone="good" />
              <p className="text-sm text-slate-500 dark:text-slate-400">{pick(c.right.why, de)}</p>
            </div>
          </div>
          <div className="flex gap-2">
            <Icon name="x" className="mt-1 size-4 shrink-0 text-red-600" />
            <div>
              <Marked sentence={c.wrong.sentence} marks={c.wrong.mark} tone="bad" />
              <p className="text-sm text-slate-500 dark:text-slate-400">{pick(c.wrong.why, de)}</p>
            </div>
          </div>
        </div>
      )}
      {card.summary && card.summary.length > 0 && (
        <div className="rounded-2xl bg-primary-50 p-4 ring-1 ring-primary-100 dark:bg-blue-950/40 dark:ring-primary-900">
          <p className="text-xs font-semibold tracking-wider text-primary-700 uppercase dark:text-primary-300">Das Wichtigste</p>
          <ul className="mt-2 list-disc space-y-1 pl-5">
            {card.summary.map((s, i) => (
              <li key={i}>{pick(s, de)}</li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}
