/** Auswahl aus wenigen Optionen als Knopfleiste. */
export function Segmented<T extends string | number>({
  label,
  hint,
  hideLabel,
  value,
  options,
  onChange,
}: {
  label: string;
  hint?: string;
  /** Überschrift ausblenden (nur für Screenreader) */
  hideLabel?: boolean;
  value: T;
  options: { value: T; label: string }[];
  onChange: (v: T) => void;
}) {
  return (
    <div>
      {!hideLabel && <p className="font-medium">{label}</p>}
      {hint && <p className="text-sm text-slate-500 dark:text-slate-400">{hint}</p>}
      <div role="radiogroup" aria-label={label} className={`grid gap-2 ${hideLabel ? '' : 'mt-3'}`} style={{ gridTemplateColumns: `repeat(${options.length}, minmax(0, 1fr))` }}>
        {options.map((o) => (
          <button
            key={o.value}
            type="button"
            role="radio"
            aria-checked={value === o.value}
            onClick={() => onChange(o.value)}
            className={`min-h-11 rounded-xl text-sm font-medium ring-1 transition ${
              value === o.value
                ? 'bg-primary-50 text-primary-700 ring-primary-500 dark:bg-slate-800 dark:text-primary-400'
                : 'ring-slate-200 hover:bg-slate-50 dark:ring-slate-700 dark:hover:bg-slate-800'
            }`}
          >
            {o.label}
          </button>
        ))}
      </div>
    </div>
  );
}
