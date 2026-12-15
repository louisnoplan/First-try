import { useEffect, useState, type FormEvent } from 'react';
import { Sheet } from '@/components/Sheet';
import { Button } from '@/components/Button';
import { TextArea, TextField } from '@/components/Field';
import { Icon } from '@/components/Icon';
import { decks } from '@/data/repositories';
import { DEFAULT_NEW_PER_DAY } from '@/data/repositories/dexie';
import { NEW_PER_DAY_MAX, NEW_PER_DAY_MIN, validateDeckForm, type DeckFormErrors } from '@/domain/deckForm';
import { daysUntil, formatCountdown, toLocalDateString } from '@/domain/dates';
import type { Deck, Mode } from '@/domain/types';
import { DEFAULT_LANGUAGE, deckLanguage, sameLanguage } from '@/domain/languages';
import { useLanguages } from '@/data/languages';

interface Props {
  open: boolean;
  onClose: () => void;
  mode: Mode;
  /** Gesetzt ⇒ Bearbeiten, sonst Anlegen */
  deck?: Deck;
  /** Sprache für neue Vokabel-/Grammatik-Stapel */
  language?: string;
  onSaved?: (deck: Deck) => void;
}

const placeholders: Record<Mode, string> = {
  vocab: 'z. B. Business-Vokabeln',
  terms: 'z. B. Modul Finance',
  grammar: 'z. B. Zeitformen',
};

export function DeckFormSheet({ open, onClose, mode, deck, language, onSaved }: Props) {
  const languages = useLanguages();
  const [lang, setLang] = useState(DEFAULT_LANGUAGE);
  const hasLanguage = mode !== 'terms';
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [targetDate, setTargetDate] = useState('');
  const [newPerDay, setNewPerDay] = useState(String(DEFAULT_NEW_PER_DAY));
  const [errors, setErrors] = useState<DeckFormErrors>({});
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState('');

  // Beim Öffnen mit aktuellen Werten füllen
  useEffect(() => {
    if (!open) return;
    setName(deck?.name ?? '');
    setDescription(deck?.description ?? '');
    setTargetDate(deck?.targetDate ?? '');
    setNewPerDay(String(deck?.newPerDay ?? DEFAULT_NEW_PER_DAY));
    setLang(deck ? deckLanguage(deck) : (language ?? DEFAULT_LANGUAGE));
    setErrors({});
    setSaveError('');
  }, [open, deck, language]);

  const submit = async (e?: FormEvent) => {
    e?.preventDefault();
    const result = validateDeckForm({ name, description, targetDate, newPerDay: Number(newPerDay) });
    if (!result.ok) {
      setErrors(result.errors);
      return;
    }
    setErrors({});
    setSaving(true);
    setSaveError('');
    try {
      const values = {
        name: result.data.name,
        description: result.data.description || undefined,
        targetDate: result.data.targetDate || undefined,
        newPerDay: result.data.newPerDay,
        ...(hasLanguage && { language: lang }),
      };
      const saved = deck ? await decks.update(deck.id, values) : await decks.create({ mode, ...values });
      onSaved?.(saved);
      onClose();
    } catch (err) {
      setSaveError(err instanceof Error ? err.message : 'Speichern fehlgeschlagen.');
    } finally {
      setSaving(false);
    }
  };

  const days = targetDate ? daysUntil(targetDate) : null;
  /** Setzt einen Wert und blendet die Fehlermeldung des Feldes aus. */
  const change =
    <K extends keyof DeckFormErrors>(key: K, set: (v: string) => void) =>
    (v: string) => {
      set(v);
      if (errors[key]) setErrors((e) => ({ ...e, [key]: undefined }));
    };
  const step = (delta: number) =>
    setNewPerDay((v) => String(Math.min(NEW_PER_DAY_MAX, Math.max(NEW_PER_DAY_MIN, (Number(v) || 0) + delta))));

  return (
    <Sheet
      open={open}
      onClose={onClose}
      title={deck ? 'Stapel bearbeiten' : 'Neuer Stapel'}
      footer={
        <Button block loading={saving} onClick={() => void submit()}>
          {deck ? 'Speichern' : 'Stapel anlegen'}
        </Button>
      }
    >
      <form className="flex flex-col gap-5 pt-1" onSubmit={(e) => void submit(e)} noValidate>
        <TextField
          label="Name"
          value={name}
          onChange={(e) => change('name', setName)(e.target.value)}
          placeholder={placeholders[mode]}
          error={errors.name}
          maxLength={100}
          autoFocus={!deck}
          enterKeyHint="done"
        />
        {hasLanguage && (languages?.length ?? 0) > 1 && (
          <label className="flex flex-col gap-1.5">
            <span className="text-sm font-medium text-slate-700 dark:text-slate-300">Sprache</span>
            <select
              value={lang}
              onChange={(e) => setLang(e.target.value)}
              className="min-h-12 w-full rounded-xl bg-white px-3 ring-1 ring-slate-300 dark:bg-slate-950 dark:ring-slate-700"
            >
              {languages!.some((l) => sameLanguage(l.name, lang)) ? null : <option value={lang}>{lang}</option>}
              {languages!.map((l) => (
                <option key={l.name} value={l.name}>
                  {l.name}
                </option>
              ))}
            </select>
          </label>
        )}
        <TextArea
          label="Beschreibung (optional)"
          value={description}
          onChange={(e) => change('description', setDescription)(e.target.value)}
          error={errors.description}
          maxLength={500}
          rows={2}
        />
        <div className="flex flex-col gap-1">
          <TextField
            label="Zieldatum (optional)"
            type="date"
            value={targetDate}
            min={deck ? undefined : toLocalDateString(new Date())}
            onChange={(e) => change('targetDate', setTargetDate)(e.target.value)}
            error={errors.targetDate}
            hint={
              days === null
                ? 'z. B. Klausurtermin – die App plant die Wiederholungen dann so, dass bis dahin alles sitzt.'
                : days < 0
                  ? `Liegt in der Vergangenheit (${formatCountdown(days)}).`
                  : `Ziel ${formatCountdown(days)}.`
            }
          />
          {targetDate && (
            <button
              type="button"
              onClick={() => setTargetDate('')}
              className="flex min-h-11 items-center gap-1 self-start rounded-lg px-1 text-sm font-medium text-primary-600 dark:text-primary-400"
            >
              <Icon name="x" className="size-4" />
              Zieldatum entfernen
            </button>
          )}
        </div>
        <div className="flex flex-col gap-1.5">
          <span id="npd-label" className="text-sm font-medium text-slate-700 dark:text-slate-300">
            Neue Karten pro Tag
          </span>
          <div className="flex items-center gap-2" role="group" aria-labelledby="npd-label">
            <button
              type="button"
              aria-label="Weniger"
              onClick={() => step(-5)}
              className="grid size-12 place-items-center rounded-xl ring-1 ring-slate-300 hover:bg-slate-100 dark:ring-slate-700 dark:hover:bg-slate-800"
            >
              <Icon name="minus" className="size-5" />
            </button>
            <input
              type="number"
              inputMode="numeric"
              aria-labelledby="npd-label"
              aria-invalid={!!errors.newPerDay || undefined}
              value={newPerDay}
              min={NEW_PER_DAY_MIN}
              max={NEW_PER_DAY_MAX}
              onChange={(e) => change('newPerDay', setNewPerDay)(e.target.value)}
              className="h-12 w-20 rounded-xl bg-white text-center text-lg font-semibold tabular-nums ring-1 ring-slate-300 focus:ring-2 focus:ring-primary-500 focus:outline-none aria-invalid:ring-red-500 dark:bg-slate-950 dark:ring-slate-700"
            />
            <button
              type="button"
              aria-label="Mehr"
              onClick={() => step(5)}
              className="grid size-12 place-items-center rounded-xl ring-1 ring-slate-300 hover:bg-slate-100 dark:ring-slate-700 dark:hover:bg-slate-800"
            >
              <Icon name="plus" className="size-5" />
            </button>
          </div>
          <p className={`text-sm ${errors.newPerDay ? 'text-red-600 dark:text-red-400' : 'text-slate-500 dark:text-slate-400'}`}>
            {errors.newPerDay ?? 'Mit Zieldatum erhöht die App das bei Bedarf automatisch.'}
          </p>
        </div>
        {saveError && (
          <p role="alert" className="rounded-xl bg-red-50 p-3 text-sm text-red-700 dark:bg-red-950 dark:text-red-300">
            {saveError}
          </p>
        )}
        {/* Enter im Namensfeld speichert */}
        <button type="submit" hidden />
      </form>
    </Sheet>
  );
}
