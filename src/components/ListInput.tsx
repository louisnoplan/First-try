import { useId } from 'react';
import { Icon } from './Icon';

/**
 * Mehrere Werte (Hauptform + Alternativen), z. B. Übersetzungen.
 * Eingaben ohne Autokorrektur und automatische Großschreibung –
 * die Schreibweise zählt beim Abfragen.
 */
export function ListInput({
  label,
  values,
  onChange,
  addLabel,
  placeholder,
  error,
  hint,
  autoFocus,
  lang,
}: {
  label: string;
  values: string[];
  onChange: (v: string[]) => void;
  addLabel: string;
  placeholder?: string;
  error?: string;
  hint?: string;
  autoFocus?: boolean;
  lang?: string;
}) {
  const id = useId();
  const set = (i: number, v: string) => onChange(values.map((x, j) => (j === i ? v : x)));
  return (
    <div className="flex flex-col gap-1.5">
      <label htmlFor={`${id}-0`} className="text-sm font-medium text-slate-700 dark:text-slate-300">
        {label}
      </label>
      {values.map((v, i) => (
        <div key={i} className="flex gap-2">
          <input
            id={`${id}-${i}`}
            value={v}
            lang={lang}
            onChange={(e) => set(i, e.target.value)}
            placeholder={i === 0 ? placeholder : 'Alternative'}
            aria-label={i === 0 ? undefined : `${label}: Alternative ${i}`}
            aria-invalid={(i === 0 && !!error) || undefined}
            autoFocus={autoFocus && i === 0}
            autoCapitalize="none"
            autoCorrect="off"
            autoComplete="off"
            spellCheck={false}
            enterKeyHint="next"
            className="w-full min-w-0 rounded-xl bg-white px-4 py-3 text-base ring-1 ring-slate-300 placeholder:text-slate-400 focus:ring-2 focus:ring-primary-500 focus:outline-none aria-invalid:ring-red-500 dark:bg-slate-950 dark:ring-slate-700"
          />
          {i > 0 && (
            <button
              type="button"
              aria-label={`Alternative „${v}“ entfernen`}
              onClick={() => onChange(values.filter((_, j) => j !== i))}
              className="grid size-12 shrink-0 place-items-center rounded-xl text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800"
            >
              <Icon name="x" className="size-5" />
            </button>
          )}
        </div>
      ))}
      {error ? (
        <p className="text-sm text-red-600 dark:text-red-400">{error}</p>
      ) : (
        hint && <p className="text-sm text-slate-500 dark:text-slate-400">{hint}</p>
      )}
      <button
        type="button"
        onClick={() => onChange([...values, ''])}
        className="flex min-h-11 items-center gap-1 self-start rounded-lg px-1 text-sm font-medium text-primary-600 dark:text-primary-400"
      >
        <Icon name="plus" className="size-4" />
        {addLabel}
      </button>
    </div>
  );
}
