import type { ReactNode } from 'react';
import { useNavigate } from 'react-router';
import { Icon } from './Icon';

export function PageHeader({ title, back, actions }: { title: string; back?: boolean; actions?: ReactNode }) {
  const navigate = useNavigate();
  return (
    <header className="pt-safe sticky top-0 z-10 bg-slate-50/90 backdrop-blur dark:bg-slate-950/90">
      <div className="mx-auto flex h-14 max-w-xl items-center gap-2 px-4">
        {back && (
          <button
            type="button"
            onClick={() => navigate(-1)}
            aria-label="Zurück"
            className="-ml-2 grid size-12 place-items-center rounded-xl hover:bg-slate-200/60 dark:hover:bg-slate-800"
          >
            <Icon name="chevronLeft" />
          </button>
        )}
        <h1 className="flex-1 truncate text-xl font-semibold">{title}</h1>
        {actions}
      </div>
    </header>
  );
}
