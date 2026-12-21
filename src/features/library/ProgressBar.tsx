/** Balken: sichere Themen (kräftig) und Themen in Arbeit (hell) */
export function ProgressBar({
  value,
  secondary = 0,
  total,
  className = 'h-2',
  label,
}: {
  value: number;
  secondary?: number;
  total: number;
  className?: string;
  /** Vorlesetext; Standard: „3 von 9“ */
  label?: string;
}) {
  const pct = (n: number) => (total > 0 ? `${(n / total) * 100}%` : '0%');
  return (
    <div
      className={`flex overflow-hidden rounded-full bg-slate-100 dark:bg-slate-800 ${className}`}
      role="progressbar"
      aria-valuemin={0}
      aria-valuemax={total}
      aria-valuenow={value}
      aria-label={label ?? `${value} von ${total}`}
    >
      <div className="bg-primary-600 dark:bg-primary-400" style={{ width: pct(value) }} />
      <div className="bg-primary-200 dark:bg-blue-900" style={{ width: pct(secondary) }} />
    </div>
  );
}
