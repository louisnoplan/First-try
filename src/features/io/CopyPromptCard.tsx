import { useId, useMemo, useState } from 'react';
import { Button } from '@/components/Button';
import { useToast } from '@/components/Toast';
import { useLanguages } from '@/data/languages';
import { buildClaudePrompt } from '@/domain/io/claudePrompt';
import { DEFAULT_LANGUAGE, LANGUAGE_SUGGESTIONS, sameLanguage } from '@/domain/languages';

/**
 * „Prompt kopieren“: fertiger Prompt für den normalen Claude-Chat, der aus
 * angehängtem Material Importdateien für alle Bereiche erstellt.
 */
export function CopyPromptCard({ defaultLanguage = DEFAULT_LANGUAGE }: { defaultLanguage?: string }) {
  const toast = useToast();
  const id = useId();
  const languages = useLanguages();
  const [language, setLanguage] = useState(defaultLanguage);
  const [fallback, setFallback] = useState<string>();

  const options = useMemo(() => {
    const out: string[] = [];
    for (const n of [defaultLanguage, ...(languages?.map((l) => l.name) ?? []), ...LANGUAGE_SUGGESTIONS]) {
      if (!out.some((o) => sameLanguage(o, n))) out.push(n);
    }
    return out;
  }, [languages, defaultLanguage]);

  const copy = async () => {
    const text = buildClaudePrompt(language);
    try {
      await navigator.clipboard.writeText(text);
      setFallback(undefined);
      toast({ message: 'Prompt kopiert – jetzt in Claude einfügen' });
    } catch {
      // Zwischenablage nicht erlaubt (z. B. ältere Browser): Text zum Markieren zeigen
      setFallback(text);
    }
  };

  return (
    <section className="flex flex-col gap-3 rounded-2xl bg-white p-4 ring-1 ring-slate-200 dark:bg-slate-900 dark:ring-slate-800">
      <div>
        <h2 className="font-semibold">Dateien mit Claude erstellen</h2>
        <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
          Prompt kopieren, in einen normalen Claude-Chat einfügen und dein Material (PDF, Fotos, Notizen) anhängen. Claude erstellt Datei für Datei – die
          importierst du hier alle auf einmal.
        </p>
      </div>
      <div className="flex flex-col gap-1.5">
        <label htmlFor={id} className="text-sm font-medium text-slate-700 dark:text-slate-300">
          Fremdsprache im Material
        </label>
        <select
          id={id}
          value={language}
          onChange={(e) => setLanguage(e.target.value)}
          className="min-h-12 w-full rounded-xl bg-white px-3 ring-1 ring-slate-300 dark:bg-slate-950 dark:ring-slate-700"
        >
          {options.map((n) => (
            <option key={n} value={n}>
              {n}
            </option>
          ))}
        </select>
      </div>
      <Button variant="secondary" block onClick={() => void copy()}>
        Prompt kopieren
      </Button>
      {fallback && (
        <div className="flex flex-col gap-1.5">
          <p className="text-sm text-slate-600 dark:text-slate-300">Kopieren ging nicht automatisch – markiere den Text und kopiere ihn selbst:</p>
          <textarea
            readOnly
            aria-label="Prompt"
            value={fallback}
            rows={8}
            onFocus={(e) => e.target.select()}
            className="w-full rounded-xl bg-slate-50 p-3 font-mono text-xs ring-1 ring-slate-300 dark:bg-slate-950 dark:ring-slate-700"
          />
        </div>
      )}
    </section>
  );
}
