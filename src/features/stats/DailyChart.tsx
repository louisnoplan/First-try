import { useState } from 'react';
import { parseLocalDate } from '@/domain/dates';
import type { DayCount } from '@/domain/stats';

/** Schöne Obergrenze für die y-Achse (5, 10, 15, 20, 25, 30, 40, 50, 60, 80, 100 …). */
export function niceMax(n: number): number {
  if (n <= 5) return 5;
  const p = 10 ** Math.floor(Math.log10(n));
  for (const m of [1, 1.5, 2, 2.5, 3, 4, 5, 6, 8, 10]) if (m * p >= n) return m * p;
  return 10 * p;
}

const weekday = (d: string) => parseLocalDate(d).toLocaleDateString('de-DE', { weekday: 'short' }).replace('.', '').slice(0, 2);
const shortDate = (d: string) => parseLocalDate(d).toLocaleDateString('de-DE', { day: 'numeric', month: 'numeric' });
const longDate = (d: string) => parseLocalDate(d).toLocaleDateString('de-DE', { weekday: 'short', day: 'numeric', month: 'short' });

function describe(d: DayCount): string {
  if (!d.answered) return 'nicht gelernt';
  const pct = Math.round((d.correct / d.answered) * 100);
  return `${d.answered} ${d.answered === 1 ? 'Antwort' : 'Antworten'} · ${d.correct} richtig (${pct} %)`;
}

/**
 * Säulendiagramm „Antworten pro Tag“. Eine Reihe ⇒ keine Legende.
 * Antippen/Überfahren zeigt den Tag in der Zeile über dem Diagramm.
 */
export function DailyChart({ data }: { data: DayCount[] }) {
  const [active, setActive] = useState(data.length - 1);
  const shown = data[Math.min(active, data.length - 1)]!;
  const max = niceMax(Math.max(...data.map((d) => d.answered)));
  const dense = data.length > 14;
  const total = data.reduce((n, d) => n + d.answered, 0);

  return (
    <div>
      <p className="min-h-10 text-sm" aria-live="polite">
        <span className="font-medium">{longDate(shown.date)}</span>
        <span className="text-slate-500 dark:text-slate-400"> · {describe(shown)}</span>
      </p>
      <div className="relative mt-1 flex">
        {/* recessive Achse: nur Obergrenze und Null */}
        <div className="flex h-36 w-7 shrink-0 flex-col justify-between pr-1.5 text-right text-xs text-slate-500 dark:text-slate-400 tabular-nums" aria-hidden>
          <span className="-translate-y-1/2">{max}</span>
          <span className="translate-y-1/2">0</span>
        </div>
        <div className="relative h-36 flex-1">
          <div className="absolute inset-x-0 top-0 border-t border-dashed border-slate-200 dark:border-slate-800" aria-hidden />
          <div className="absolute inset-x-0 bottom-0 border-t border-slate-300 dark:border-slate-700" aria-hidden />
          <div
            role="group"
            aria-label={`Antworten pro Tag, letzte ${data.length} Tage, insgesamt ${total}`}
            className="absolute inset-0 flex items-end"
            onPointerLeave={() => setActive(data.length - 1)}
          >
            {data.map((d, i) => (
              <button
                key={d.date}
                type="button"
                aria-label={`${longDate(d.date)}: ${describe(d)}`}
                aria-pressed={i === active}
                onPointerEnter={() => setActive(i)}
                onFocus={() => setActive(i)}
                onClick={() => setActive(i)}
                className="group flex h-full min-w-0 flex-1 items-end justify-center px-px outline-none"
              >
                {d.answered > 0 && (
                  <span
                    className={`block w-full max-w-6 rounded-t bg-[#257de0] transition-opacity dark:bg-[#338ced] ${
                      i === active ? 'opacity-100' : 'opacity-80 group-hover:opacity-100'
                    } group-focus-visible:ring-2 group-focus-visible:ring-primary-300`}
                    style={{ height: `${(d.answered / max) * 100}%` }}
                  />
                )}
              </button>
            ))}
          </div>
        </div>
      </div>
      <div className="ml-7 flex text-[0.7rem] text-slate-500 dark:text-slate-400" aria-hidden>
        {data.map((d, i) => (
          <span key={d.date} className={`flex-1 overflow-visible text-center whitespace-nowrap ${i === active ? 'font-semibold text-slate-700 dark:text-slate-200' : ''}`}>
            {dense ? ((data.length - 1 - i) % 7 === 0 ? shortDate(d.date) : '') : weekday(d.date)}
          </span>
        ))}
      </div>
      <details className="mt-3 text-sm">
        <summary className="cursor-pointer text-primary-600 dark:text-primary-400">Als Tabelle anzeigen</summary>
        <table className="mt-2 w-full tabular-nums">
          <thead className="text-left text-slate-500 dark:text-slate-400">
            <tr>
              <th className="py-1 font-medium">Tag</th>
              <th className="py-1 text-right font-medium">Antworten</th>
              <th className="py-1 text-right font-medium">richtig</th>
            </tr>
          </thead>
          <tbody>
            {[...data].reverse().map((d) => (
              <tr key={d.date} className="border-t border-slate-100 dark:border-slate-800">
                <td className="py-1">{longDate(d.date)}</td>
                <td className="py-1 text-right">{d.answered}</td>
                <td className="py-1 text-right">{d.correct}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </details>
    </div>
  );
}
