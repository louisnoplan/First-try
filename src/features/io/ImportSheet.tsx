import { useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router';
import { Sheet } from '@/components/Sheet';
import { Button } from '@/components/Button';
import { TextField } from '@/components/Field';
import { Icon } from '@/components/Icon';
import { useToast } from '@/components/Toast';
import { useDecks } from '@/data/hooks';
import { previewImport, runImport, type ImportOptions } from '@/data/importExport';
import { parseDeckFile, type ParsedDeckFile } from '@/domain/io/deckFile';
import type { DuplicateStrategy, ImportPlan } from '@/domain/io/importPlan';
import { MODE_LABELS, type Deck, type Mode } from '@/domain/types';
import { downloadFile } from '@/lib/download';
import vocabExample from '../../../docs/examples/vokabeln-beispiel.json?raw';
import termsExample from '../../../docs/examples/begriffe-beispiel.json?raw';
import grammarExample from '../../../docs/examples/grammatik-beispiel.json?raw';
import grammarStrictExample from '../../../docs/examples/grammatik-streng-beispiel.json?raw';
import { deckLanguage } from '@/domain/languages';

const MAX_BYTES = 20 * 1024 * 1024;

interface Props {
  open: boolean;
  onClose: () => void;
  /** Modus der Seite, von der aus importiert wird */
  mode: Mode;
  /** Gesetzt ⇒ Import standardmäßig in diesen Stapel */
  deck?: Deck;
  /** Sprache der Seite (neue Vokabel-/Grammatik-Stapel landen hier) */
  language?: string;
}

function Radio({ checked, onChange, label, hint }: { checked: boolean; onChange: () => void; label: string; hint?: string }) {
  return (
    <label className="flex min-h-12 cursor-pointer items-center gap-3 rounded-xl px-1">
      <input type="radio" checked={checked} onChange={onChange} className="size-5 accent-primary-600" />
      <span>
        <span className="block">{label}</span>
        {hint && <span className="block text-sm text-slate-500 dark:text-slate-400">{hint}</span>}
      </span>
    </label>
  );
}

export function ImportSheet({ open, onClose, mode, deck, language: pageLanguage }: Props) {
  const inputRef = useRef<HTMLInputElement>(null);
  const navigate = useNavigate();
  const toast = useToast();

  const [fileName, setFileName] = useState('');
  const [parsed, setParsed] = useState<ParsedDeckFile | null>(null);
  const [fileError, setFileError] = useState('');
  const [targetKind, setTargetKind] = useState<'new' | 'existing'>(deck ? 'existing' : 'new');
  const [newName, setNewName] = useState('');
  const [existingId, setExistingId] = useState(deck?.id ?? '');
  const [duplicates, setDuplicates] = useState<DuplicateStrategy>('skip');
  const [takeProgress, setTakeProgress] = useState(true);
  const [plan, setPlan] = useState<ImportPlan | null>(null);
  const [showErrors, setShowErrors] = useState(false);
  const [importing, setImporting] = useState(false);

  const fileMode = parsed?.deck.mode;
  // Sprache für neue Stapel: Seite > Stapel > Datei
  const language = pageLanguage ?? (deck && deck.mode !== 'terms' ? deckLanguage(deck) : undefined) ?? parsed?.deck.language;
  const decksOfMode = useDecks(fileMode ?? mode, (fileMode ?? mode) === 'terms' ? undefined : language);
  const items = fileMode === 'grammar' ? (n: number) => (n === 1 ? 'Thema' : 'Themen') : (n: number) => (n === 1 ? 'Karte' : 'Karten');

  useEffect(() => {
    if (!open) return;
    setFileName('');
    setParsed(null);
    setFileError('');
    setTargetKind(deck ? 'existing' : 'new');
    setExistingId(deck?.id ?? '');
    setDuplicates('skip');
    setTakeProgress(true);
    setShowErrors(false);
  }, [open, deck]);

  // Wenn der gewählte Stapel nicht zum Datei-Modus passt: auf „neuer Stapel“ wechseln
  useEffect(() => {
    if (!parsed || targetKind !== 'existing' || !decksOfMode) return;
    if (!decksOfMode.some((d) => d.id === existingId)) {
      if (decksOfMode[0] && !deck) setExistingId(decksOfMode[0].id);
      else setTargetKind('new');
    }
  }, [parsed, targetKind, decksOfMode, existingId, deck]);

  const options: ImportOptions | null = parsed
    ? {
        target: targetKind === 'new' ? { kind: 'new', name: newName, language } : { kind: 'existing', deckId: existingId },
        duplicates,
        takeProgress: parsed.hasProgress && takeProgress,
      }
    : null;

  // Live-Vorschau: neu / aktualisiert / übersprungen
  useEffect(() => {
    let cancelled = false;
    if (!parsed || !options || (options.target.kind === 'existing' && !existingId)) {
      setPlan(null);
      return;
    }
    void previewImport(parsed, options).then((p) => !cancelled && setPlan(p));
    return () => {
      cancelled = true;
    };
  }, [parsed, targetKind, existingId, duplicates, takeProgress]);

  const pick = async (file: File | undefined) => {
    if (!file) return;
    setFileName(file.name);
    setParsed(null);
    setFileError('');
    if (file.size > MAX_BYTES) {
      setFileError('Die Datei ist zu groß (maximal 20 MB).');
      return;
    }
    const result = parseDeckFile(await file.text());
    if (!result.ok) {
      setFileError(result.error);
      return;
    }
    if (deck && result.file.deck.mode !== deck.mode) {
      setTargetKind('new');
    }
    setParsed(result.file);
    setNewName(result.file.deck.name);
  };

  const submit = async () => {
    if (!parsed || !options) return;
    setImporting(true);
    try {
      const res = await runImport(parsed, options);
      const parts = [`${res.created} ${items(res.created)} importiert`];
      if (res.updated) parts.push(`${res.updated} aktualisiert`);
      if (res.skipped) parts.push(`${res.skipped} übersprungen`);
      toast({ message: parts.join(', ') });
      onClose();
      if (res.deckId !== deck?.id) void navigate(`/stapel/${res.deckId}`);
    } catch (e) {
      toast({ message: e instanceof Error ? e.message : 'Import fehlgeschlagen.' });
    } finally {
      setImporting(false);
    }
  };

  const importCount = plan ? plan.create.length + plan.update.length : 0;
  const modeMismatch = !!deck && !!parsed && parsed.deck.mode !== deck.mode;

  return (
    <Sheet
      open={open}
      onClose={onClose}
      title={mode === 'grammar' ? 'Grammatik importieren' : 'Karten importieren'}
      footer={
        parsed ? (
          <Button
            block
            loading={importing}
            disabled={!plan || (targetKind === 'new' ? !newName.trim() : importCount === 0)}
            onClick={() => void submit()}
          >
            {importCount === 0 && targetKind === 'new'
              ? 'Leeren Stapel anlegen'
              : `${importCount} ${items(importCount)} importieren`}
          </Button>
        ) : undefined
      }
    >
      <input
        ref={inputRef}
        type="file"
        accept=".json,application/json"
        className="hidden"
        onChange={(e) => {
          void pick(e.target.files?.[0]);
          e.target.value = '';
        }}
      />

      {!parsed && (
        <div className="flex flex-col gap-4">
          <p className="text-slate-600 dark:text-slate-300">
            {mode === 'grammar'
              ? 'Wähle eine JSON-Datei mit deinen Grammatik-Themen – z. B. eine, die du dir von Claude aus deinen Regeln hast erstellen lassen. Aus jedem Thema werden automatisch die Übungen.'
              : 'Wähle eine JSON-Datei mit Karten – z. B. einen früheren Export oder eine Datei, die du dir von Claude aus Vorlesungsfolien hast erstellen lassen.'}
          </p>
          <Button block onClick={() => inputRef.current?.click()}>
            Datei auswählen
          </Button>
          {fileError && (
            <div role="alert" className="rounded-xl bg-red-50 p-3 text-sm text-red-700 dark:bg-red-950 dark:text-red-300">
              <p className="font-medium">{fileName} konnte nicht gelesen werden</p>
              <p className="mt-1">{fileError}</p>
            </div>
          )}
          <div className="rounded-xl bg-slate-50 p-3 text-sm text-slate-600 dark:bg-slate-950 dark:text-slate-400">
            <p>Beispieldateien zum Nachbauen:</p>
            <div className="mt-1 flex flex-wrap gap-x-4">
              {(
                (mode === 'grammar'
                  ? [
                      ['grammatik-beispiel.json', grammarExample],
                      ['grammatik-streng-beispiel.json', grammarStrictExample],
                    ]
                  : [
                      ['vokabeln-beispiel.json', vocabExample],
                      ['begriffe-beispiel.json', termsExample],
                    ]) as [string, string][]
              ).map(([name, content]) => (
                <button
                  key={name}
                  type="button"
                  onClick={() => downloadFile(new File([content], name, { type: 'application/json' }))}
                  className="min-h-11 font-medium text-primary-600 underline-offset-2 hover:underline dark:text-primary-400"
                >
                  {name}
                </button>
              ))}
            </div>
          </div>
        </div>
      )}

      {parsed && (
        <div className="flex flex-col gap-5">
          <div className="flex items-start gap-3 rounded-xl bg-slate-50 p-3 dark:bg-slate-950">
            <Icon name="layers" className="mt-0.5 size-5 shrink-0 text-primary-600 dark:text-primary-400" />
            <div className="min-w-0 flex-1">
              <p className="truncate font-medium">{fileName}</p>
              <p className="text-sm text-slate-500 dark:text-slate-400">
                {MODE_LABELS[parsed.deck.mode]}
                {parsed.deck.mode !== 'terms' && language && ` · ${language}`} · {parsed.cards.length} gültige {items(parsed.cards.length)}
                {parsed.hasProgress && ' · mit Lernfortschritt'}
              </p>
            </div>
            <button
              type="button"
              onClick={() => inputRef.current?.click()}
              className="min-h-11 shrink-0 rounded-lg px-2 text-sm font-medium text-primary-600 dark:text-primary-400"
            >
              Ändern
            </button>
          </div>

          {modeMismatch && (
            <p className="rounded-xl bg-amber-50 p-3 text-sm text-amber-800 dark:bg-amber-950 dark:text-amber-300">
              Die Datei enthält {MODE_LABELS[parsed.deck.mode]}, dieser Stapel ist aber ein {MODE_LABELS[deck!.mode]}-Stapel.
              Sie wird deshalb als neuer {MODE_LABELS[parsed.deck.mode]}-Stapel angelegt.
            </p>
          )}

          {parsed.errors.length > 0 && (
            <div className="rounded-xl bg-red-50 p-3 text-sm text-red-800 dark:bg-red-950 dark:text-red-300">
              <button type="button" className="flex w-full items-center justify-between text-left font-medium" onClick={() => setShowErrors((s) => !s)}>
                {parsed.errors.length} {parsed.errors.length === 1 ? `${items(1)} ist fehlerhaft` : `${items(2)} sind fehlerhaft`} und{' '}
                {parsed.errors.length === 1 ? 'wird' : 'werden'} übersprungen
                <span className="ml-2 shrink-0 underline">{showErrors ? 'Ausblenden' : 'Details'}</span>
              </button>
              {showErrors && (
                <ul className="mt-2 max-h-40 list-disc overflow-y-auto pl-5">
                  {parsed.errors.map((e, i) => (
                    <li key={i}>{e}</li>
                  ))}
                </ul>
              )}
            </div>
          )}
          {parsed.warnings.map((w) => (
            <p key={w} className="text-sm text-slate-500 dark:text-slate-400">
              ℹ️ {w}
            </p>
          ))}

          <fieldset className="flex flex-col gap-1">
            <legend className="mb-1 text-sm font-medium text-slate-700 dark:text-slate-300">Ziel</legend>
            <Radio checked={targetKind === 'new'} onChange={() => setTargetKind('new')} label="Als neuer Stapel" />
            {targetKind === 'new' && (
              <div className="pb-2 pl-9">
                <TextField label="Name des Stapels" value={newName} onChange={(e) => setNewName(e.target.value)} maxLength={100} />
              </div>
            )}
            {(decksOfMode?.length ?? 0) > 0 && (
              <Radio
                checked={targetKind === 'existing'}
                onChange={() => {
                  setTargetKind('existing');
                  if (!decksOfMode!.some((d) => d.id === existingId)) setExistingId(decksOfMode![0]!.id);
                }}
                label={deck && !modeMismatch ? `In „${deck.name}“` : 'Zu bestehendem Stapel hinzufügen'}
              />
            )}
            {targetKind === 'existing' && !(deck && !modeMismatch) && (
              <div className="pb-2 pl-9">
                <select
                  aria-label="Zielstapel"
                  value={existingId}
                  onChange={(e) => setExistingId(e.target.value)}
                  className="min-h-12 w-full rounded-xl bg-white px-3 ring-1 ring-slate-300 dark:bg-slate-950 dark:ring-slate-700"
                >
                  {decksOfMode?.map((d) => (
                    <option key={d.id} value={d.id}>
                      {d.name}
                    </option>
                  ))}
                </select>
              </div>
            )}
          </fieldset>

          {targetKind === 'existing' && (
            <fieldset className="flex flex-col gap-1">
              <legend className="mb-1 text-sm font-medium text-slate-700 dark:text-slate-300">{items(2)}, die es schon gibt</legend>
              <Radio checked={duplicates === 'skip'} onChange={() => setDuplicates('skip')} label="Überspringen" />
              <Radio
                checked={duplicates === 'update'}
                onChange={() => setDuplicates('update')}
                label="Mit Inhalt aus der Datei aktualisieren"
              />
            </fieldset>
          )}

          {parsed.hasProgress && (
            <label className="flex min-h-12 cursor-pointer items-center gap-3 rounded-xl px-1">
              <input
                type="checkbox"
                checked={takeProgress}
                onChange={(e) => setTakeProgress(e.target.checked)}
                className="size-5 accent-primary-600"
              />
              Lernfortschritt aus der Datei übernehmen
            </label>
          )}

          {plan && (
            <p className="text-sm text-slate-600 dark:text-slate-300">
              <strong>{plan.create.length}</strong> neu
              {plan.update.length > 0 && (
                <>
                  {' · '}
                  <strong>{plan.update.length}</strong> aktualisiert
                </>
              )}
              {plan.skippedExisting + plan.skippedInFile > 0 && (
                <>
                  {' · '}
                  <strong>{plan.skippedExisting + plan.skippedInFile}</strong> übersprungen (doppelt)
                </>
              )}
            </p>
          )}
        </div>
      )}
    </Sheet>
  );
}
