import type { ReactNode } from 'react';
import { Icon } from '@/components/Icon';

export type Tone = 'good' | 'bad' | 'warn';

const tones: Record<Tone, string> = {
  good: 'bg-emerald-50 text-emerald-900 ring-emerald-200 dark:bg-emerald-950/50 dark:text-emerald-100 dark:ring-emerald-900',
  bad: 'bg-red-50 text-red-900 ring-red-200 dark:bg-red-950/50 dark:text-red-100 dark:ring-red-900',
  warn: 'bg-amber-50 text-amber-900 ring-amber-200 dark:bg-amber-950/50 dark:text-amber-100 dark:ring-amber-900',
};

export function Feedback({ tone, title, children }: { tone: Tone; title: string; children?: ReactNode }) {
  return (
    <div role="status" className={`rounded-2xl p-4 ring-1 ${tones[tone]}`}>
      <p className="flex items-center gap-2 font-semibold">
        <Icon name={tone === 'good' ? 'check' : 'x'} className="size-5 shrink-0" />
        {title}
      </p>
      {children && <div className="mt-2 space-y-1 text-[0.95rem]">{children}</div>}
    </div>
  );
}
