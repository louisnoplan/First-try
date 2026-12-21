import type { ReactNode } from 'react';
import type { GrammarCard } from '@/domain/types';
import { GrammarDetails } from './GrammarDetails';

const H = ({ children }: { children: ReactNode }) => (
  <h3 className="text-xs font-semibold tracking-wide text-slate-500 uppercase dark:text-slate-400">{children}</h3>
);

/**
 * „Verstehen“: die Regel passend zum Lerntyp zeigen.
 * - form: Erklärung, Bauplan, Signalwörter, Beispiele (wie bisher)
 * - compare: zwei Sätze nebeneinander, der Unterschied, danach die Regel
 * - rule: kurze Regel, richtig/falsch, Ausnahmen
 * - memo: kleine Gruppen und Merksatz
 */
export function GrammarUnderstand({ card, lang }: { card: GrammarCard; lang?: string }) {
  switch (card.learnType) {
    case 'compare':
      return (
        <div className="space-y-4 text-left">
          {card.compare && (
            <section>
              <div className="grid grid-cols-2 gap-2">
                {[card.compare.a, card.compare.b].map((side, i) => (
                  <div key={i} className="rounded-xl bg-white p-3 ring-1 ring-slate-200 dark:bg-slate-950 dark:ring-slate-700">
                    <p className="text-xs font-semibold text-primary-700 dark:text-primary-300">{side.label}</p>
                    <p lang={lang} className="mt-1 font-medium">
                      {side.sentence}
                    </p>
                    {side.translation && <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">{side.translation}</p>}
                  </div>
                ))}
              </div>
              <p className="mt-3 rounded-xl bg-amber-50 p-3 text-[0.95rem] text-amber-950 ring-1 ring-amber-200 dark:bg-amber-950/40 dark:text-amber-100 dark:ring-amber-900">
                <span className="font-semibold">Der Unterschied: </span>
                {card.compare.difference}
              </p>
            </section>
          )}
          <GrammarDetails card={card} lang={lang} />
        </div>
      );
    case 'rule':
      return (
        <div className="space-y-4 text-left">
          <section>
            <H>Die Regel</H>
            <p className="mt-1 font-medium whitespace-pre-wrap">{card.form}</p>
            <p className="mt-1 text-[0.95rem] whitespace-pre-wrap text-slate-600 dark:text-slate-300">{card.use}</p>
          </section>
          <RightWrong card={card} lang={lang} />
          {card.exceptions && card.exceptions.length > 0 && (
            <section>
              <H>Ausnahmen</H>
              <ul className="mt-1 list-disc space-y-1 pl-5">
                {card.exceptions.map((x) => (
                  <li key={x}>{x}</li>
                ))}
              </ul>
            </section>
          )}
          {card.examples && card.examples.length > 0 && (
            <section>
              <H>Beispiele</H>
              <ul className="mt-1 space-y-2">
                {card.examples.map((e) => (
                  <li key={e.sentence}>
                    <p lang={lang} className="font-medium">
                      {e.sentence}
                    </p>
                    {e.translation && <p className="text-sm text-slate-500 dark:text-slate-400">{e.translation}</p>}
                  </li>
                ))}
              </ul>
            </section>
          )}
          {card.note && <Memo text={card.note} lang={lang} />}
        </div>
      );
    case 'memo':
      return (
        <div className="space-y-4 text-left">
          <section>
            <H>Worum geht es?</H>
            <p className="mt-1 whitespace-pre-wrap">{card.use}</p>
            <p className="mt-1 font-medium whitespace-pre-wrap">{card.form}</p>
          </section>
          {card.groups?.map((g) => (
            <section key={g.title}>
              <H>{g.title}</H>
              <ul className="mt-1.5 flex flex-wrap gap-1.5">
                {g.items.map((w) => (
                  <li key={w} lang={lang} className="rounded-full bg-white px-2.5 py-0.5 text-sm ring-1 ring-slate-200 dark:bg-slate-900 dark:ring-slate-700">
                    {w}
                  </li>
                ))}
              </ul>
            </section>
          ))}
          {card.note && <Memo text={card.note} lang={lang} />}
          {card.examples && card.examples.length > 0 && (
            <section>
              <H>Beispiele</H>
              <ul className="mt-1 space-y-1">
                {card.examples.map((e) => (
                  <li key={e.sentence} lang={lang} className="font-medium">
                    {e.sentence}
                  </li>
                ))}
              </ul>
            </section>
          )}
        </div>
      );
    default:
      return <GrammarDetails card={card} lang={lang} />;
  }
}

function Memo({ text, lang }: { text: string; lang?: string }) {
  return (
    <section className="rounded-xl bg-primary-50 p-3 ring-1 ring-primary-100 dark:bg-slate-800 dark:ring-slate-700">
      <H>Merksatz</H>
      <p lang={lang} className="mt-1 font-medium whitespace-pre-wrap">
        {text}
      </p>
    </section>
  );
}

function RightWrong({ card, lang }: { card: GrammarCard; lang?: string }) {
  const pairs = (card.fixes ?? []).filter((f) => !f.task).slice(0, 4);
  if (!pairs.length) return null;
  return (
    <section>
      <H>Richtig oder falsch?</H>
      <ul className="mt-1 space-y-2">
        {pairs.map((f) => (
          <li key={f.wrong} lang={lang}>
            <p className="text-red-700 dark:text-red-300">
              <span aria-hidden>✗ </span>
              <span className="sr-only">Falsch: </span>
              {f.wrong}
            </p>
            <p className="font-medium text-emerald-800 dark:text-emerald-300">
              <span aria-hidden>✓ </span>
              <span className="sr-only">Richtig: </span>
              {f.correct[0]}
            </p>
            {f.why && <p className="text-sm text-slate-500 dark:text-slate-400">{f.why}</p>}
          </li>
        ))}
      </ul>
    </section>
  );
}
