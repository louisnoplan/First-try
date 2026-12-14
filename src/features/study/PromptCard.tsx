import type { ReactNode } from 'react';

export function PromptCard({ label, badge, text, lang, extra }: { label: string; badge: string; text: string; lang?: string; extra?: ReactNode }) {
  return (
    <div className="rounded-3xl bg-white p-6 text-center shadow-sm ring-1 ring-slate-200 dark:bg-slate-900 dark:ring-slate-800">
      <div className="flex items-center justify-between text-sm text-slate-500 dark:text-slate-400">
        <span>{label}</span>
        <span className="rounded-full bg-primary-50 px-2 py-0.5 text-xs font-medium text-primary-700 dark:bg-slate-800 dark:text-primary-300">
          {badge}
        </span>
      </div>
      <p lang={lang} className="mt-5 mb-3 text-3xl leading-tight font-semibold break-words">
        {text}
      </p>
      {extra}
    </div>
  );
}
