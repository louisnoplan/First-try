import { Button } from '@/components/Button';
import { Icon } from '@/components/Icon';
import type { SessionSummary } from './useStudySession';

function Stat({ value, label }: { value: string | number; label: string }) {
  return (
    <div className="rounded-2xl bg-white p-4 text-center ring-1 ring-slate-200 dark:bg-slate-900 dark:ring-slate-800">
      <p className="text-2xl font-semibold tabular-nums">{value}</p>
      <p className="text-sm text-slate-500 dark:text-slate-400">{label}</p>
    </div>
  );
}

export function SessionSummaryView({
  summary,
  moreAvailable,
  onContinue,
  onDone,
}: {
  summary: SessionSummary;
  moreAvailable: boolean;
  onContinue: () => void;
  onDone: () => void;
}) {
  const rate = summary.answered ? Math.round((summary.correct / summary.answered) * 100) : 0;
  const headline = rate >= 90 ? 'Hervorragend!' : rate >= 70 ? 'Gut gemacht!' : rate >= 40 ? 'Weiter so!' : 'Dranbleiben lohnt sich!';
  return (
    <div className="flex flex-1 flex-col gap-6">
      <div className="pt-6 text-center">
        <div className="mx-auto mb-4 grid size-16 place-items-center rounded-2xl bg-primary-50 text-primary-600 dark:bg-slate-900 dark:text-primary-400">
          <Icon name="check" className="size-8" />
        </div>
        <h2 className="text-2xl font-semibold">Runde geschafft</h2>
        <p className="mt-1 text-slate-500 dark:text-slate-400">{headline}</p>
      </div>
      <div className="grid grid-cols-2 gap-3">
        <Stat value={summary.cards} label={summary.cards === 1 ? 'Karte' : 'Karten'} />
        <Stat value={summary.answered ? `${rate} %` : "–"} label="richtig" />
        <Stat value={summary.toWrite} label="jetzt zum Schreiben" />
        <Stat value={summary.toReview} label="in die Wiederholung" />
      </div>
      {summary.pending > 0 && (
        <p className="rounded-xl bg-primary-50 px-4 py-3 text-center text-sm text-primary-900 dark:bg-slate-800 dark:text-primary-100">
          {summary.pending === 1 ? '1 Antwort wird' : `${summary.pending} Antworten werden`} von der KI bewertet, sobald du wieder online bist.
        </p>
      )}
      {summary.backwards > 0 && (
        <p className="text-center text-sm text-slate-500 dark:text-slate-400">
          {summary.backwards === 1 ? '1 Karte ist eine Stufe zurückgegangen.' : `${summary.backwards} Karten sind eine Stufe zurückgegangen.`}
        </p>
      )}
      <div className="mt-auto flex flex-col gap-3">
        {moreAvailable && <Button onClick={onContinue}>Weiterlernen</Button>}
        <Button variant={moreAvailable ? 'secondary' : 'primary'} onClick={onDone} autoFocus>
          Fertig
        </Button>
      </div>
    </div>
  );
}
