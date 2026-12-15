import type { GrammarCard } from '@/domain/types';

/** Rückseite eines Grammatik-Themas: Wofür, Bildung, Signalwörter, Beispiele, typische Fehler, Merksatz. */
export function GrammarDetails({ card, lang, compact = false }: { card: GrammarCard; lang?: string; compact?: boolean }) {
  const examples = compact ? card.examples?.slice(0, 1) : card.examples;
  // Typische Fehler nur ohne Umform-Anweisung; kompakt höchstens zwei
  const mistakes = card.fixes?.filter((f) => !f.task).slice(0, compact ? 2 : 4);
  return (
    <div className="space-y-4 text-left">
      <section>
        <h3 className="text-xs font-semibold tracking-wide text-slate-500 uppercase dark:text-slate-400">Wofür?</h3>
        <p className="mt-1 whitespace-pre-wrap">{card.use}</p>
      </section>
      <section>
        <h3 className="text-xs font-semibold tracking-wide text-slate-500 uppercase dark:text-slate-400">So wird es gebildet</h3>
        <p className="mt-1 font-medium whitespace-pre-wrap">{card.form}</p>
      </section>
      {card.signalWords && card.signalWords.length > 0 && (
        <section>
          <h3 className="text-xs font-semibold tracking-wide text-slate-500 uppercase dark:text-slate-400">Signalwörter</h3>
          <ul className="mt-1.5 flex flex-wrap gap-1.5">
            {card.signalWords.map((w) => (
              <li key={w} lang={lang} className="rounded-full bg-white px-2.5 py-0.5 text-sm ring-1 ring-slate-200 dark:bg-slate-900 dark:ring-slate-700">
                {w}
              </li>
            ))}
          </ul>
        </section>
      )}
      {examples && examples.length > 0 && (
        <section>
          <h3 className="text-xs font-semibold tracking-wide text-slate-500 uppercase dark:text-slate-400">
            {examples.length === 1 ? 'Beispiel' : 'Beispiele'}
          </h3>
          <ul className="mt-1 space-y-2">
            {examples.map((e) => (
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
      {mistakes && mistakes.length > 0 && (
        <section>
          <h3 className="text-xs font-semibold tracking-wide text-slate-500 uppercase dark:text-slate-400">Typische Fehler</h3>
          <ul className="mt-1 space-y-2">
            {mistakes.map((f) => (
              <li key={f.wrong} lang={lang}>
                <p className="text-red-700 line-through decoration-red-400 dark:text-red-300">{f.wrong}</p>
                <p className="font-medium text-emerald-800 dark:text-emerald-300">{f.correct[0]}</p>
                {f.why && <p className="text-sm text-slate-500 dark:text-slate-400">{f.why}</p>}
              </li>
            ))}
          </ul>
        </section>
      )}
      {card.note && (
        <section>
          <h3 className="text-xs font-semibold tracking-wide text-slate-500 uppercase dark:text-slate-400">Merke</h3>
          <p lang={lang} className="mt-1 whitespace-pre-wrap">
            {card.note}
          </p>
        </section>
      )}
    </div>
  );
}
