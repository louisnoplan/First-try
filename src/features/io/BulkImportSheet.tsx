import { useEffect, useId, useRef, useState } from 'react';
import { Link } from 'react-router';
import { useLiveQuery } from 'dexie-react-hooks';
import { Sheet } from '@/components/Sheet';
import { Button } from '@/components/Button';
import { TextField } from '@/components/Field';
import { ConfirmDialog } from '@/components/ConfirmDialog';
import { Icon } from '@/components/Icon';
import { useToast } from '@/components/Toast';
import { db } from '@/data/db';
import { restoreBackup } from '@/data/backup';
import { useLanguages } from '@/data/languages';
import {
  decksInArea,
  defaultTarget,
  findDeckByName,
  MAX_IMPORT_BYTES,
  previewTarget,
  readImportFile,
  runBulkImport,
  type BulkResult,
  type ImportSource,
  type ImportTarget,
} from '@/data/bulkImport';
import type { ImportPlan } from '@/domain/io/importPlan';
import { DEFAULT_LANGUAGE, sameLanguage } from '@/domain/languages';
import { MODE_LABELS, type Deck, type Mode } from '@/domain/types';
import { CopyPromptCard } from './CopyPromptCard';

interface Entry {
  key: string;
  source: ImportSource;
  selected: boolean;
  target?: ImportTarget;
  plan?: ImportPlan;
}

const dateTime = (iso: string) =>
  new Date(iso).toLocaleString('de-DE', { day: 'numeric', month: 'long', year: 'numeric', hour: '2-digit', minute: '2-digit' });

const itemWord = (mode: Mode, n: number) => (mode === 'grammar' ? (n === 1 ? 'Thema' : 'Themen') : n === 1 ? 'Karte' : 'Karten');

/** „Englisch → Grammatik → Present Tenses (neu)“ */
export function targetLabel(mode: Mode, target: ImportTarget, isNew: boolean): string {
  const parts = mode === 'terms' ? [MODE_LABELS.terms] : [target.language ?? DEFAULT_LANGUAGE, MODE_LABELS[mode]];
  return `${[...parts, target.name].join(' → ')}${isNew ? ' (neu)' : ''}`;
}

/** Zentraler Import: mehrere Dateien, Ziel wird automatisch erkannt. */
export function BulkImportSheet({ open, onClose }: { open: boolean; onClose: () => void }) {
  const inputRef = useRef<HTMLInputElement>(null);
  const toast = useToast();
  const decks = useLiveQuery(() => db.decks.toArray(), []) ?? [];
  const languages = useLanguages();
  const [entries, setEntries] = useState<Entry[]>([]);
  const [results, setResults] = useState<BulkResult[] | null>(null);
  const [importing, setImporting] = useState(false);
  const [editing, setEditing] = useState<string>();
  const [restore, setRestore] = useState<Extract<ImportSource, { kind: 'backup' }>>();

  useEffect(() => {
    if (!open) return;
    setEntries([]);
    setResults(null);
    setEditing(undefined);
  }, [open]);

  const pick = async (files: File[]) => {
    if (!files.length) return;
    const all = await db.decks.toArray();
    const read: Entry[] = [];
    for (const [i, file] of files.entries()) {
      const source: ImportSource =
        file.size > MAX_IMPORT_BYTES ? { kind: 'error', fileName: file.name, error: 'Die Datei ist zu groß (maximal 20 MB).' } : readImportFile(file.name, await file.text());
      read.push({
        key: `${Date.now()}-${i}-${file.name}`,
        source,
        selected: source.kind === 'deck',
        target: source.kind === 'deck' ? defaultTarget(source.parsed, all) : undefined,
      });
    }
    setEntries((prev) => [...prev, ...read]);
  };

  // Vorschau neu berechnen, wenn sich Ziele ändern
  const planKey = entries.map((e) => `${e.key}:${e.target?.deckId ?? ''}:${e.target?.language ?? ''}`).join('|');
  useEffect(() => {
    let cancelled = false;
    void Promise.all(
      entries.map(async (e) => [e.key, e.source.kind === 'deck' && e.target ? await previewTarget(e.source.parsed, e.target) : undefined] as const),
    ).then((plans) => {
      const byKey = new Map(plans);
      if (!cancelled) setEntries((list) => list.map((e) => (byKey.has(e.key) ? { ...e, plan: byKey.get(e.key) } : e)));
    });
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [planKey]);

  const update = (key: string, patch: Partial<Entry>) => setEntries((list) => list.map((e) => (e.key === key ? { ...e, ...patch } : e)));

  const selected = entries.filter((e) => e.selected && e.source.kind === 'deck' && e.target);

  const submit = async () => {
    setImporting(true);
    try {
      const res = await runBulkImport(
        selected.map((e) => ({ fileName: e.source.fileName, parsed: (e.source as Extract<ImportSource, { kind: 'deck' }>).parsed, target: e.target! })),
      );
      setResults(res);
    } catch (e) {
      toast({ message: e instanceof Error ? e.message : 'Import fehlgeschlagen.' });
    } finally {
      setImporting(false);
    }
  };

  const doRestore = async () => {
    if (!restore) return;
    try {
      await restoreBackup(restore.backup);
      toast({ message: 'Sicherung wiederhergestellt' });
      setRestore(undefined);
      onClose();
    } catch (e) {
      setRestore(undefined);
      toast({ message: e instanceof Error ? e.message : 'Wiederherstellen fehlgeschlagen.' });
    }
  };

  /** Wird ein neuer Stapel schon von einer Datei weiter oben angelegt? */
  const sharedNewDeck = (entry: Entry, index: number) =>
    !entry.target?.deckId &&
    entries.slice(0, index).some((o) => {
      if (!o.selected || o.source.kind !== 'deck' || entry.source.kind !== 'deck' || !o.target || o.target.deckId) return false;
      return (
        o.source.parsed.deck.mode === entry.source.parsed.deck.mode &&
        (o.source.parsed.deck.mode === 'terms' || sameLanguage(o.target.language ?? '', entry.target!.language ?? '')) &&
        o.target.name.trim().toLocaleLowerCase() === entry.target!.name.trim().toLocaleLowerCase()
      );
    });

  const footer = results ? (
    <Button block onClick={onClose}>
      Fertig
    </Button>
  ) : selected.length ? (
    <Button block loading={importing} onClick={() => void submit()}>
      {selected.length === 1 ? '1 Datei importieren' : `${selected.length} Dateien importieren`}
    </Button>
  ) : undefined;

  return (
    <>
      <Sheet open={open} onClose={onClose} title="Dateien importieren" footer={footer}>
        <input
          ref={inputRef}
          type="file"
          multiple
          accept=".json,application/json"
          className="hidden"
          aria-label="Dateien wählen"
          onChange={(e) => {
            // Erst kopieren: Leeren des Felds leert auch die FileList
            const files = [...(e.target.files ?? [])];
            e.target.value = '';
            void pick(files);
          }}
        />

        {results ? (
          <Summary results={results} onNavigate={onClose} />
        ) : (
          <div className="flex flex-col gap-4">
            {entries.length === 0 && (
              <p className="text-slate-600 dark:text-slate-300">
                Wähle eine oder mehrere Dateien – Grammatik, Vokabeln, Begriffe oder eine Sicherung. Die App erkennt selbst, wohin sie gehören, und zeigt dir vorher eine
                Vorschau.
              </p>
            )}

            {entries.map((e, i) => (
              <FileRow
                key={e.key}
                entry={e}
                shared={sharedNewDeck(e, i)}
                decks={decks}
                languages={languages?.map((l) => l.name) ?? []}
                editing={editing === e.key}
                onEdit={() => setEditing(editing === e.key ? undefined : e.key)}
                onToggle={(selected) => update(e.key, { selected })}
                onTarget={(target) => update(e.key, { target })}
                onRemove={() => setEntries((list) => list.filter((x) => x.key !== e.key))}
                onRestore={() => e.source.kind === 'backup' && setRestore(e.source)}
              />
            ))}

            <Button variant={entries.length ? 'secondary' : 'primary'} block onClick={() => inputRef.current?.click()}>
              {entries.length ? 'Weitere Dateien hinzufügen' : 'Dateien auswählen'}
            </Button>

            {entries.length === 0 && <CopyPromptCard />}
          </div>
        )}
      </Sheet>
      <ConfirmDialog
        open={!!restore}
        title="Sicherung wiederherstellen?"
        confirmLabel="Ersetzen"
        danger
        onConfirm={() => void doRestore()}
        onCancel={() => setRestore(undefined)}
      >
        {restore && (
          <>
            Sicherung vom {dateTime(restore.summary.exportedAt)}: {restore.summary.decks} Stapel, {restore.summary.cards} Karten, {restore.summary.answers} Antworten.
            <br />
            <strong>Alle Daten auf diesem Gerät werden dadurch ersetzt.</strong>
          </>
        )}
      </ConfirmDialog>
    </>
  );
}

function FileRow({
  entry,
  shared,
  decks,
  languages,
  editing,
  onEdit,
  onToggle,
  onTarget,
  onRemove,
  onRestore,
}: {
  entry: Entry;
  shared: boolean;
  decks: Deck[];
  languages: string[];
  editing: boolean;
  onEdit: () => void;
  onToggle: (v: boolean) => void;
  onTarget: (t: ImportTarget) => void;
  onRemove: () => void;
  onRestore: () => void;
}) {
  const id = useId();
  const { source } = entry;
  const box = 'rounded-xl bg-slate-50 p-3 dark:bg-slate-950';

  if (source.kind === 'error') {
    return (
      <div role="alert" className="flex items-start gap-3 rounded-xl bg-red-50 p-3 text-sm text-red-800 dark:bg-red-950 dark:text-red-300">
        <Icon name="x" className="mt-0.5 size-5 shrink-0" />
        <div className="min-w-0 flex-1">
          <p className="truncate font-medium">{source.fileName}</p>
          <p>{source.error}</p>
        </div>
        <RemoveButton onClick={onRemove} />
      </div>
    );
  }

  if (source.kind === 'backup') {
    return (
      <div className={`${box} flex flex-col gap-2`}>
        <div className="flex items-start gap-3">
          <Icon name="download" className="mt-0.5 size-5 shrink-0 text-primary-600 dark:text-primary-400" />
          <div className="min-w-0 flex-1">
            <p className="truncate font-medium">{source.fileName}</p>
            <p className="text-sm text-slate-500 dark:text-slate-400">
              Sicherung vom {dateTime(source.summary.exportedAt)} · {source.summary.decks} Stapel, {source.summary.cards} Karten. Wird nicht mit importiert.
            </p>
          </div>
          <RemoveButton onClick={onRemove} />
        </div>
        <Button variant="secondary" onClick={onRestore}>
          Wiederherstellen …
        </Button>
      </div>
    );
  }

  const { parsed } = source;
  const mode = parsed.deck.mode;
  const target = entry.target!;
  const isNew = !target.deckId;
  const plan = entry.plan;
  const area = decksInArea(decks, mode, target.language);
  const languageOptions = [...languages];
  if (target.language && !languageOptions.some((l) => sameLanguage(l, target.language!))) languageOptions.push(target.language);

  const setLanguage = (language: string) => {
    const existing = findDeckByName(decks, mode, language, parsed.deck.name);
    onTarget({ language, deckId: existing?.id, name: existing?.name ?? parsed.deck.name });
  };

  return (
    <div className={`${box} flex flex-col gap-2 ${entry.selected ? '' : 'opacity-60'}`}>
      <div className="flex items-start gap-3">
        <input
          id={id}
          type="checkbox"
          checked={entry.selected}
          onChange={(e) => onToggle(e.target.checked)}
          className="mt-1 size-5 shrink-0 accent-primary-600"
          aria-label={`${source.fileName} importieren`}
        />
        <div className="min-w-0 flex-1">
          <label htmlFor={id} className="block truncate font-medium">
            {source.fileName}
          </label>
          <p className="text-sm font-medium text-primary-700 dark:text-primary-300">
            {targetLabel(mode, target, isNew && !shared)}
            {shared && ' (mit Datei oben)'}
          </p>
          <p className="text-sm text-slate-500 dark:text-slate-400">
            {plan ? (
              <>
                {plan.create.length} neu
                {plan.skippedExisting + plan.skippedInFile > 0 && ` · ${plan.skippedExisting + plan.skippedInFile} übersprungen`}
              </>
            ) : (
              `${parsed.cards.length} ${itemWord(mode, parsed.cards.length)}`
            )}
            {parsed.errors.length > 0 && <span className="text-red-700 dark:text-red-400"> · {parsed.errors.length} fehlerhaft</span>}
          </p>
          {source.languageMissing && (
            <p className="text-sm text-amber-700 dark:text-amber-400">Die Datei nennt keine Sprache – {target.language} angenommen. Unter „Ziel ändern“ anpassen.</p>
          )}
        </div>
        <button type="button" onClick={onEdit} aria-expanded={editing} className="min-h-11 shrink-0 rounded-lg px-2 text-sm font-medium text-primary-600 dark:text-primary-400">
          Ziel ändern
        </button>
      </div>

      {editing && (
        <div className="flex flex-col gap-3 border-t border-slate-200 pt-3 dark:border-slate-800">
          {mode !== 'terms' && (
            <label className="flex flex-col gap-1.5 text-sm font-medium text-slate-700 dark:text-slate-300">
              Sprache
              <select
                value={languageOptions.find((l) => sameLanguage(l, target.language ?? '')) ?? target.language}
                onChange={(e) => setLanguage(e.target.value)}
                className="min-h-12 w-full rounded-xl bg-white px-3 font-normal ring-1 ring-slate-300 dark:bg-slate-900 dark:ring-slate-700"
              >
                {languageOptions.map((l) => (
                  <option key={l} value={l}>
                    {l}
                  </option>
                ))}
              </select>
            </label>
          )}
          <label className="flex flex-col gap-1.5 text-sm font-medium text-slate-700 dark:text-slate-300">
            Stapel
            <select
              value={target.deckId ?? ''}
              onChange={(e) => {
                const d = area.find((x) => x.id === e.target.value);
                onTarget(d ? { ...target, deckId: d.id, name: d.name } : { ...target, deckId: undefined, name: parsed.deck.name });
              }}
              className="min-h-12 w-full rounded-xl bg-white px-3 font-normal ring-1 ring-slate-300 dark:bg-slate-900 dark:ring-slate-700"
            >
              <option value="">Neuer Stapel</option>
              {area.map((d) => (
                <option key={d.id} value={d.id}>
                  {d.name}
                </option>
              ))}
            </select>
          </label>
          {isNew && <TextField label="Name des neuen Stapels" value={target.name} maxLength={100} onChange={(e) => onTarget({ ...target, name: e.target.value })} />}
          {parsed.errors.length > 0 && (
            <ul className="max-h-32 list-disc overflow-y-auto pl-5 text-sm text-red-800 dark:text-red-300">
              {parsed.errors.map((err, i) => (
                <li key={i}>{err}</li>
              ))}
            </ul>
          )}
        </div>
      )}
    </div>
  );
}

function RemoveButton({ onClick }: { onClick: () => void }) {
  return (
    <button type="button" onClick={onClick} aria-label="Datei entfernen" className="grid size-11 shrink-0 place-items-center rounded-lg text-slate-500 dark:text-slate-400">
      <Icon name="x" className="size-5" />
    </button>
  );
}

function Summary({ results, onNavigate }: { results: BulkResult[]; onNavigate: () => void }) {
  const created = results.reduce((n, r) => n + r.created, 0);
  return (
    <div className="flex flex-col gap-3">
      <p className="font-medium">
        {created} {created === 1 ? 'Eintrag' : 'Einträge'} aus {results.length} {results.length === 1 ? 'Datei' : 'Dateien'} importiert
      </p>
      <ul className="flex flex-col gap-2">
        {results.map((r, i) => (
          <li key={i}>
            <Link
              to={`/stapel/${r.deckId}`}
              onClick={onNavigate}
              className="flex items-center gap-3 rounded-xl bg-slate-50 p-3 ring-1 ring-transparent hover:ring-primary-500 dark:bg-slate-950"
            >
              <Icon name={r.mode === 'grammar' ? 'grammar' : r.mode === 'terms' ? 'book' : 'language'} className="size-5 shrink-0 text-primary-600 dark:text-primary-400" />
              <span className="min-w-0 flex-1">
                <span className="block truncate font-medium">{targetLabel(r.mode, { language: r.language, name: r.deckName }, r.isNew)}</span>
                <span className="block text-sm text-slate-500 dark:text-slate-400">
                  {r.created} neu{r.skipped > 0 && ` · ${r.skipped} übersprungen`}
                  {r.invalid > 0 && ` · ${r.invalid} fehlerhaft`} · {r.fileName}
                </span>
              </span>
              <Icon name="chevronRight" className="size-5 shrink-0 text-slate-400" />
            </Link>
          </li>
        ))}
      </ul>
    </div>
  );
}
