import { useState } from 'react';
import { Icon } from '@/components/Icon';
import { useAiAvailability, useGuestAccess } from '@/data/aiGrading';
import { AiRequestError } from '@/lib/aiClient';

/**
 * „Vorschlag“-Knopf im Kartenformular. `run` holt den Vorschlag, übernimmt ihn
 * in die leeren Felder und liefert die Namen der ergänzten Felder (oder null,
 * wenn das Formular inzwischen gewechselt hat).
 */
export function SuggestBar({ enabled, run }: { enabled: boolean; run: () => Promise<string[] | null> }) {
  const ai = useAiAvailability();
  const guest = useGuestAccess();
  const [busy, setBusy] = useState(false);
  const [status, setStatus] = useState<{ tone: 'ok' | 'error'; text: string }>();

  if (ai === 'off') return null;
  if (guest)
    return <p className="-mt-2 text-xs text-slate-500 dark:text-slate-400">KI-Vorschläge gibt es nur mit dem Hauptzugang, nicht mit einem Gast-Code.</p>;

  const click = async () => {
    setBusy(true);
    setStatus(undefined);
    try {
      const filled = await run();
      if (filled === null) return;
      setStatus(
        filled.length
          ? { tone: 'ok', text: `Ergänzt: ${filled.join(', ')} – bitte kurz prüfen.` }
          : { tone: 'ok', text: 'Die KI hatte nichts zu ergänzen.' },
      );
    } catch (e) {
      setStatus({ tone: 'error', text: e instanceof AiRequestError ? e.message : 'Vorschlag fehlgeschlagen.' });
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="-mt-2 flex flex-col gap-1.5">
      <button
        type="button"
        onClick={() => void click()}
        disabled={!enabled || busy || ai !== 'ready'}
        className="inline-flex min-h-10 items-center gap-2 self-start rounded-full bg-primary-50 px-4 text-sm font-medium text-primary-700 transition-colors hover:bg-primary-100 disabled:cursor-not-allowed disabled:opacity-50 dark:bg-slate-800 dark:text-primary-300 dark:hover:bg-slate-700"
      >
        {busy ? (
          <span className="size-4 animate-spin rounded-full border-2 border-current border-t-transparent" />
        ) : (
          <Icon name="sparkles" className="size-4" />
        )}
        {busy ? 'KI überlegt …' : 'Leere Felder vorschlagen'}
      </button>
      {ai === 'offline' && <p className="text-xs text-slate-500 dark:text-slate-400">Vorschläge gibt es nur mit Internet.</p>}
      {status && (
        <p
          role="status"
          className={`text-sm ${status.tone === 'error' ? 'text-red-600 dark:text-red-400' : 'text-slate-600 dark:text-slate-300'}`}
        >
          {status.text}
        </p>
      )}
    </div>
  );
}
