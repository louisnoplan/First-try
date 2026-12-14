import { Icon } from '@/components/Icon';

/** Punktzahl 0–10 mit Ampelfarbe */
export function ScoreBadge({ score, label }: { score: number; label: string }) {
  const tone =
    score >= 7
      ? 'bg-emerald-100 text-emerald-900 dark:bg-emerald-950 dark:text-emerald-100'
      : score >= 4
        ? 'bg-amber-100 text-amber-900 dark:bg-amber-950 dark:text-amber-100'
        : 'bg-red-100 text-red-900 dark:bg-red-950 dark:text-red-100';
  const shown = Number.isInteger(score) ? score : score.toLocaleString('de-DE', { maximumFractionDigits: 1 });
  return (
    <span className={`inline-flex shrink-0 items-baseline gap-1 rounded-full whitespace-nowrap px-3 py-1 font-semibold tabular-nums ${tone}`} aria-label={`${label}: ${shown} von 10 Punkten`}>
      {shown}
      <span className="text-xs font-normal opacity-70">/ 10</span>
    </span>
  );
}

export function AiFeedback({ text }: { text: string }) {
  if (!text) return null;
  return (
    <p className="flex gap-2 rounded-2xl bg-primary-50 p-4 text-[0.95rem] text-primary-900 dark:bg-slate-800 dark:text-primary-100">
      <Icon name="sparkles" className="mt-0.5 size-5 shrink-0" />
      <span>{text}</span>
    </p>
  );
}

export function GradingSpinner() {
  return (
    <div role="status" className="flex items-center justify-center gap-3 py-6 text-slate-500 dark:text-slate-400">
      <span className="size-5 animate-spin rounded-full border-2 border-current border-t-transparent" />
      Die KI bewertet deine Antwort …
    </div>
  );
}

export function Note({ children }: { children: React.ReactNode }) {
  return <p className="rounded-xl bg-amber-50 px-4 py-2 text-sm text-amber-900 dark:bg-amber-950/50 dark:text-amber-100">{children}</p>;
}
