import { useEffect, useState, type FormEvent } from 'react';
import { Sheet } from '@/components/Sheet';
import { Button } from '@/components/Button';
import { TextField } from '@/components/Field';
import { LANGUAGE_SUGGESTIONS, sameLanguage } from '@/domain/languages';

/** Sprache anlegen oder umbenennen. */
export function LanguageNameSheet({
  open,
  onClose,
  title,
  initial = '',
  existing,
  submitLabel,
  onSubmit,
}: {
  open: boolean;
  onClose: () => void;
  title: string;
  initial?: string;
  existing: string[];
  submitLabel: string;
  onSubmit: (name: string) => Promise<void>;
}) {
  const [name, setName] = useState(initial);
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (open) {
      setName(initial);
      setError('');
    }
  }, [open, initial]);

  const taken = (n: string) => existing.some((e) => sameLanguage(e, n) && !sameLanguage(e, initial));
  const suggestions = LANGUAGE_SUGGESTIONS.filter((s) => !existing.some((e) => sameLanguage(e, s)));

  const submit = async (e?: FormEvent, value = name) => {
    e?.preventDefault();
    const n = value.trim();
    if (!n) return setError('Bitte einen Namen eingeben.');
    if (taken(n)) return setError('Diese Sprache gibt es schon.');
    setSaving(true);
    try {
      await onSubmit(n);
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Speichern fehlgeschlagen.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <Sheet
      open={open}
      onClose={onClose}
      title={title}
      footer={
        <Button block loading={saving} onClick={() => void submit()}>
          {submitLabel}
        </Button>
      }
    >
      <form className="flex flex-col gap-4 pt-1" onSubmit={(e) => void submit(e)} noValidate>
        <TextField
          label="Sprache"
          value={name}
          onChange={(e) => {
            setName(e.target.value);
            setError('');
          }}
          placeholder="z. B. Französisch"
          maxLength={40}
          autoFocus
          error={error}
          enterKeyHint="done"
        />
        {!initial && suggestions.length > 0 && (
          <div className="flex flex-wrap gap-2" aria-label="Vorschläge">
            {suggestions.map((s) => (
              <button
                key={s}
                type="button"
                onClick={() => void submit(undefined, s)}
                className="min-h-11 rounded-full px-4 text-sm font-medium ring-1 ring-slate-300 hover:bg-primary-50 dark:ring-slate-700 dark:hover:bg-slate-800"
              >
                {s}
              </button>
            ))}
          </div>
        )}
        <button type="submit" hidden />
      </form>
    </Sheet>
  );
}
