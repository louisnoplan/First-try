/**
 * „Satz ordnen“: gemischte Wörter antippen, sie wandern in den Satz. Antippen im Satz
 * legt ein Wort zurück. `picked` sind die Indizes in `tokens`, in der gewählten Reihenfolge.
 */
export function OrderBoard({
  tokens,
  picked,
  onChange,
  disabled = false,
  lang,
}: {
  tokens: readonly string[];
  picked: readonly number[];
  onChange: (picked: number[]) => void;
  disabled?: boolean;
  lang?: string;
}) {
  const chip =
    'min-h-11 rounded-xl px-3 py-2 text-[1.05rem] ring-1 transition-colors disabled:cursor-default';
  return (
    <div className="flex flex-col gap-3">
      <div
        aria-label="Dein Satz"
        className="flex min-h-16 flex-wrap content-start gap-2 rounded-2xl bg-white p-3 ring-1 ring-slate-300 dark:bg-slate-950 dark:ring-slate-700"
      >
        {picked.length === 0 && <span className="self-center px-1 text-sm text-slate-400">Tippe die Wörter in der richtigen Reihenfolge an.</span>}
        {picked.map((i, pos) => (
          <button
            key={`${i}-${pos}`}
            type="button"
            lang={lang}
            disabled={disabled}
            aria-label={`${tokens[i]} zurücklegen`}
            onClick={() => onChange(picked.filter((_, p) => p !== pos))}
            className={`${chip} bg-primary-50 font-medium text-primary-900 ring-primary-200 dark:bg-slate-800 dark:text-primary-100 dark:ring-slate-700`}
          >
            {tokens[i]}
          </button>
        ))}
      </div>
      <ul aria-label="Wörter" className="flex flex-wrap gap-2">
        {tokens.map((t, i) =>
          picked.includes(i) ? null : (
            <li key={i}>
              <button
                type="button"
                lang={lang}
                disabled={disabled}
                onClick={() => onChange([...picked, i])}
                className={`${chip} bg-white ring-slate-200 hover:bg-primary-50 dark:bg-slate-900 dark:ring-slate-700 dark:hover:bg-slate-800`}
              >
                {t}
              </button>
            </li>
          ),
        )}
      </ul>
    </div>
  );
}
