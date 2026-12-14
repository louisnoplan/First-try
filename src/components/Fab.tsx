import type { ButtonHTMLAttributes } from 'react';
import { Icon, type IconName } from './Icon';

/** Schwebender Aktionsknopf unten rechts – mit dem Daumen gut erreichbar. */
export function Fab({ icon = 'plus', label, ...rest }: { icon?: IconName; label: string } & ButtonHTMLAttributes<HTMLButtonElement>) {
  return (
    <button
      type="button"
      className="fixed right-4 bottom-24 z-10 flex min-h-14 items-center gap-2 rounded-2xl bg-primary-600 pr-5 pl-4 font-medium text-white shadow-lg shadow-primary-600/30 transition hover:bg-primary-700 active:scale-95 sm:right-[max(1rem,calc(50%-18rem))] dark:bg-primary-500"
      {...rest}
    >
      <Icon name={icon} />
      {label}
    </button>
  );
}
