import type { ReactNode } from 'react';
import { Icon, type IconName } from './Icon';

export function EmptyState({
  icon,
  title,
  text,
  action,
  level = 2,
}: {
  icon: IconName;
  title: string;
  text?: string;
  action?: ReactNode;
  /** 1 auf Seiten ohne eigene Überschrift (z. B. 404) */
  level?: 1 | 2;
}) {
  const Heading = level === 1 ? 'h1' : 'h2';
  return (
    <div className="flex flex-col items-center px-6 py-12 text-center">
      <div className="mb-4 grid size-16 place-items-center rounded-2xl bg-primary-50 text-primary-600 dark:bg-slate-900 dark:text-primary-400">
        <Icon name={icon} className="size-8" />
      </div>
      <Heading className="text-lg font-semibold">{title}</Heading>
      {text && <p className="mt-1 max-w-xs text-slate-500 dark:text-slate-400">{text}</p>}
      {action && <div className="mt-6">{action}</div>}
    </div>
  );
}
