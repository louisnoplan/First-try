import { useEffect, useMemo, useRef, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router';
import { v4 as uuid } from 'uuid';
import { PageHeader } from '@/components/PageHeader';
import { CopyPromptCard } from '@/features/io/CopyPromptCard';
import { EmptyState } from '@/components/EmptyState';
import { Button } from '@/components/Button';
import { Icon } from '@/components/Icon';
import { Segmented } from '@/components/Segmented';
import { TextArea, TextField } from '@/components/Field';
import { ConfirmDialog } from '@/components/ConfirmDialog';
import { useToast } from '@/components/Toast';
import { useAiAvailability, useGuestAccess } from '@/data/aiGrading';
import { BulkImportSheet } from '@/features/io/BulkImportSheet';
import { cardsFromSource } from '@/data/assistant';
import { useDeckCards, useDecks } from '@/data/hooks';
import { cards as cardRepo, decks as deckRepo } from '@/data/repositories';
import { db } from '@/data/db';
import { AiRequestError } from '@/lib/aiClient';
import type { Mode } from '@/domain/types';
import { apiMode, draftFromGenerated, draftToNewCards, frontOf, itemNoun, loadDraft, saveDraft, type Draft, type DraftCard, type DraftFields } from './draft';
import { useLanguages } from '@/data/languages';
import { DEFAULT_LANGUAGE, deckLanguage, languageInfo } from '@/domain/languages';
import { SourceError, imagePayload, isImage, isPdf, loadPdf, pdfPayload, type LoadedPdf, type SourcePayload } from './source';

const CARD_COUNTS = [10, 20, 40] as const;
type CardCount = (typeof CARD_COUNTS)[number];

export function AssistantPage() {
  const ai = useAiAvailability();
  const guest = useGuestAccess();
  const [importOpen, setImportOpen] = useState(false);
  const [draft, setDraftState] = useState<Draft | undefined>(loadDraft);
  const setDraft = (d: Draft | undefined) => {
    setDraftState(d);
    saveDraft(d);
  };

  return (
    <>
      <PageHeader title="Assistent" />
      <div className="mx-auto max-w-xl px-4">
        {draft ? (
          <ReviewView draft={draft} onChange={setDraft} />
        ) : guest ? (
          <EmptyState
            icon="sparkles"
            title="KI-Erstellung gesperrt"
            text="Mit einem Gast-Code ist die KI-Erstellung gesperrt. Du kannst aber den Prompt kopieren, in Claude Dateien erstellen lassen und sie hier importieren."
            action={
              <Button variant="secondary" onClick={() => setImportOpen(true)}>
                <Icon name="upload" className="size-5" />
                Dateien importieren
              </Button>
            }
          />
        ) : ai === 'off' ? (
          <EmptyState
            icon="sparkles"
            title="KI noch nicht eingerichtet"
            text="Gib in den Einstellungen deinen Zugangscode ein, dann kann der Assistent aus Vorlesungsfolien, Skripten oder Fotos Karten erstellen."
            action={
              <Link to="/einstellungen" className="font-medium text-primary-600 dark:text-primary-400">
                Zu den Einstellungen
              </Link>
            }
          />
        ) : (
          <SetupView offline={ai === 'offline'} onDraft={setDraft} />
        )}
        {/* Ohne Zugangscode oder für große Unterlagen: Dateien im normalen Claude-Chat erstellen lassen */}
        {!draft && (
          <div className="pb-8">
            <CopyPromptCard />
          </div>
        )}
      </div>
      {guest && <BulkImportSheet open={importOpen} onClose={() => setImportOpen(false)} />}
    </>
  );
}

// ─── Schritt 1: Unterlagen wählen ───────────────────────────────────────────

type PdfState = { status: 'loading' } | { status: 'ready'; pdf: LoadedPdf; from: number; to: number } | { status: 'error'; message: string };

function SetupView({ offline, onDraft }: { offline: boolean; onDraft: (d: Draft) => void }) {
  const [params] = useSearchParams();
  const initialMode = params.get('modus');
  const [mode, setMode] = useState<Mode>(initialMode === 'terms' || initialMode === 'grammar' ? initialMode : 'vocab');
  const languages = useLanguages();
  const [language, setLanguage] = useState(params.get('sprache') ?? DEFAULT_LANGUAGE);
  const hasLanguage = mode !== 'terms';
  const decksOfMode = useDecks(mode, hasLanguage ? language : undefined);
  const [targetId, setTargetId] = useState<string>(params.get('stapel') ?? '');
  const [newName, setNewName] = useState('');
  const [sourceKind, setSourceKind] = useState<'file' | 'text'>('file');
  const [file, setFile] = useState<File>();
  const [pdf, setPdf] = useState<PdfState>();
  const [preview, setPreview] = useState<string>();
  const [text, setText] = useState('');
  const [focus, setFocus] = useState('');
  const [count, setCount] = useState<CardCount>(20);
  const [busy, setBusy] = useState<string>();
  const [error, setError] = useState<string>();
  const fileInput = useRef<HTMLInputElement>(null);

  // Stapel aus dem Link übernehmen (inkl. Modus), sonst ersten Stapel vorwählen
  useEffect(() => {
    const id = params.get('stapel');
    if (!id) return;
    void db.decks.get(id).then((d) => {
      if (!d || d.deletedAt) return;
      setMode(d.mode);
      if (d.mode !== 'terms') setLanguage(deckLanguage(d));
    });
  }, [params]);
  useEffect(() => {
    if (!decksOfMode) return;
    if (targetId === 'new' || decksOfMode.some((d) => d.id === targetId)) return;
    const wanted = params.get('stapel');
    setTargetId(wanted && decksOfMode.some((d) => d.id === wanted) ? wanted : (decksOfMode[0]?.id ?? 'new'));
  }, [decksOfMode, targetId, params]);

  const target = targetId === 'new' ? undefined : decksOfMode?.find((d) => d.id === targetId);
  const existing = useDeckCards(target?.id);

  // PDF/Bild-Vorschau aufräumen
  const loadedPdf = pdf?.status === 'ready' ? pdf.pdf : undefined;
  useEffect(() => () => loadedPdf?.destroy(), [loadedPdf]);
  useEffect(() => () => (preview ? URL.revokeObjectURL(preview) : undefined), [preview]);

  const pick = async (f: File | undefined) => {
    setError(undefined);
    setPdf(undefined);
    setPreview(undefined);
    setFile(f);
    if (!f) return;
    if (!newName) setNewName(f.name.replace(/\.[^.]+$/, '').replace(/[_-]+/g, ' ').slice(0, 60));
    if (isImage(f)) {
      setPreview(URL.createObjectURL(f));
    } else if (isPdf(f)) {
      setPdf({ status: 'loading' });
      try {
        const loaded = await loadPdf(f);
        setPdf({ status: 'ready', pdf: loaded, from: 1, to: loaded.pages });
      } catch (e) {
        setPdf({ status: 'error', message: e instanceof SourceError ? e.message : 'Das PDF konnte nicht gelesen werden.' });
      }
    } else {
      setFile(undefined);
      setError('Bitte ein PDF oder ein Bild (JPG, PNG, WebP) wählen.');
    }
  };

  const pagesValid = pdf?.status !== 'ready' || (pdf.from >= 1 && pdf.to <= pdf.pdf.pages && pdf.from <= pdf.to);
  const hasSource = sourceKind === 'text' ? text.trim().length > 0 : !!file && (isImage(file) || pdf?.status === 'ready');
  const nameOk = targetId !== 'new' || newName.trim().length > 0;
  const canStart = !offline && hasSource && pagesValid && nameOk && !busy && (targetId === 'new' || existing !== undefined);

  const start = async () => {
    setError(undefined);
    try {
      setBusy('Unterlagen werden vorbereitet …');
      let source: SourcePayload;
      let label: string;
      if (sourceKind === 'text') {
        source = { text: text.trim() };
        label = 'Eingefügter Text';
      } else if (file && pdf?.status === 'ready') {
        source = await pdfPayload(file, pdf.pdf, pdf.from, pdf.to);
        label = pdf.from === 1 && pdf.to === pdf.pdf.pages ? file.name : `${file.name} (S. ${pdf.from}–${pdf.to})`;
      } else if (file) {
        source = await imagePayload(file);
        label = file.name;
      } else return;

      setBusy(`Die KI liest deine Unterlagen und erstellt ${itemNoun(mode, 2)} …`);
      const existingCards = existing?.cards ?? [];
      const english = languageInfo(language).english;
      const res = await cardsFromSource({
        mode: apiMode(mode),
        ...(hasLanguage && english !== 'English' && { language: english }),
        ...source,
        focus: focus.trim() || undefined,
        maxCards: count,
        existing: existingCards.length ? existingCards.slice(-400).map((c) => frontOf(c).slice(0, 200)) : undefined,
      });
      onDraft({
        mode,
        ...(hasLanguage && { language }),
        target: target ? { kind: 'existing', deckId: target.id } : { kind: 'new', name: newName.trim() },
        source: label,
        note: res.note,
        cards: draftFromGenerated(res.cards, existingCards, uuid),
      });
      window.scrollTo({ top: 0 });
    } catch (e) {
      if (e instanceof SourceError || e instanceof AiRequestError) setError(e.message);
      else {
        console.error(e);
        setError('Das hat leider nicht geklappt.');
      }
    } finally {
      setBusy(undefined);
    }
  };

  if (busy) {
    return (
      <div role="status" className="flex flex-col items-center gap-4 px-6 py-16 text-center">
        <span className="size-8 animate-spin rounded-full border-[3px] border-primary-600 border-t-transparent dark:border-primary-400 dark:border-t-transparent" />
        <p className="font-medium">{busy}</p>
        <p className="max-w-xs text-sm text-slate-500 dark:text-slate-400">Bei langen Unterlagen kann das bis zu einer Minute dauern. Lass die Seite bitte geöffnet.</p>
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-6 pb-8">
      <p className="text-slate-600 dark:text-slate-300">
        Lade Vorlesungsfolien, ein Skript, deine Grammatikregeln oder ein Foto hoch – die KI schlägt dir Karten bzw. Grammatik-Themen vor, die du vor dem Speichern prüfen und bearbeiten kannst.
      </p>

      <Segmented
        label="Art der Karten"
        value={mode}
        options={[
          { value: 'vocab', label: 'Vokabeln' },
          { value: 'grammar', label: 'Grammatik' },
          { value: 'terms', label: 'Begriffe' },
        ]}
        onChange={(m) => {
          setMode(m);
          setTargetId('');
        }}
      />

      {hasLanguage && (languages?.length ?? 0) > 1 && (
        <div className="flex flex-col gap-1.5">
          <label htmlFor="assistant-language" className="text-sm font-medium text-slate-700 dark:text-slate-300">
            Sprache
          </label>
          <select
            id="assistant-language"
            value={language}
            onChange={(e) => {
              setLanguage(e.target.value);
              setTargetId('');
            }}
            className="min-h-12 w-full rounded-xl bg-white px-3 ring-1 ring-slate-300 dark:bg-slate-900 dark:ring-slate-700"
          >
            {languages!.map((l) => (
              <option key={l.name} value={l.name}>
                {l.name}
              </option>
            ))}
          </select>
        </div>
      )}

      <div className="flex flex-col gap-1.5">
        <label htmlFor="assistant-target" className="text-sm font-medium text-slate-700 dark:text-slate-300">
          Zielstapel
        </label>
        <select
          id="assistant-target"
          value={targetId}
          onChange={(e) => setTargetId(e.target.value)}
          className="min-h-12 w-full rounded-xl bg-white px-3 ring-1 ring-slate-300 dark:bg-slate-900 dark:ring-slate-700"
        >
          {decksOfMode?.map((d) => (
            <option key={d.id} value={d.id}>
              {d.name}
            </option>
          ))}
          <option value="new">Neuer Stapel …</option>
        </select>
        {targetId === 'new' && (
          <TextField label="Name des neuen Stapels" value={newName} onChange={(e) => setNewName(e.target.value)} placeholder="z. B. Investition & Finanzierung" maxLength={80} />
        )}
      </div>

      <section className="flex flex-col gap-4 rounded-2xl bg-white p-4 ring-1 ring-slate-200 dark:bg-slate-900 dark:ring-slate-800">
        <Segmented
          label="Quelle"
          hideLabel
          value={sourceKind}
          options={[
            { value: 'file', label: 'Datei' },
            { value: 'text', label: 'Text einfügen' },
          ]}
          onChange={setSourceKind}
        />
        {sourceKind === 'file' ? (
          <>
            <input
              ref={fileInput}
              type="file"
              accept="application/pdf,.pdf,image/jpeg,image/png,image/webp,image/gif"
              className="sr-only"
              aria-label="Datei wählen"
              onChange={(e) => void pick(e.target.files?.[0])}
            />
            {file ? (
              <div className="flex items-center gap-3">
                {preview ? (
                  <img src={preview} alt="" className="size-14 shrink-0 rounded-lg object-cover ring-1 ring-slate-200 dark:ring-slate-700" />
                ) : (
                  <div className="grid size-14 shrink-0 place-items-center rounded-lg bg-primary-50 text-xs font-semibold text-primary-700 dark:bg-slate-800 dark:text-primary-300">PDF</div>
                )}
                <div className="min-w-0 flex-1">
                  <p className="truncate font-medium">{file.name}</p>
                  <p className="text-sm text-slate-500 dark:text-slate-400">
                    {file.size < 1024 * 1024
                      ? `${Math.max(1, Math.round(file.size / 1024))} KB`
                      : `${(file.size / 1024 / 1024).toLocaleString('de-DE', { maximumFractionDigits: 1 })} MB`}
                    {pdf?.status === 'ready' && ` · ${pdf.pdf.pages} ${pdf.pdf.pages === 1 ? 'Seite' : 'Seiten'}`}
                    {pdf?.status === 'loading' && ' · wird gelesen …'}
                  </p>
                </div>
                <Button variant="ghost" className="px-3!" onClick={() => fileInput.current?.click()}>
                  Ändern
                </Button>
              </div>
            ) : (
              <button
                type="button"
                onClick={() => fileInput.current?.click()}
                className="flex flex-col items-center gap-2 rounded-xl border-2 border-dashed border-slate-300 px-4 py-8 text-center hover:border-primary-400 hover:bg-primary-50/40 dark:border-slate-700 dark:hover:bg-slate-800/50"
              >
                <Icon name="upload" className="size-7 text-primary-600 dark:text-primary-400" />
                <span className="font-medium">PDF oder Bild wählen</span>
                <span className="text-sm text-slate-500 dark:text-slate-400">Folien, Skript, Vokabelliste, Foto einer Buchseite</span>
              </button>
            )}
            {pdf?.status === 'error' && <p className="text-sm text-red-600 dark:text-red-400">{pdf.message}</p>}
            {pdf?.status === 'ready' && pdf.pdf.pages > 1 && (
              <div>
                <p className="text-sm font-medium text-slate-700 dark:text-slate-300">Seiten</p>
                <div className="mt-1.5 flex items-center gap-2">
                  <PageInput label="Von Seite" value={pdf.from} max={pdf.pdf.pages} onChange={(from) => setPdf({ ...pdf, from })} />
                  <span className="text-slate-500 dark:text-slate-400">–</span>
                  <PageInput label="Bis Seite" value={pdf.to} max={pdf.pdf.pages} onChange={(to) => setPdf({ ...pdf, to })} />
                  <span className="text-sm text-slate-500 dark:text-slate-400">von {pdf.pdf.pages}</span>
                </div>
                {!pagesValid && <p className="mt-1 text-sm text-red-600 dark:text-red-400">Bitte einen gültigen Seitenbereich wählen.</p>}
              </div>
            )}
          </>
        ) : (
          <TextArea
            label="Text"
            value={text}
            onChange={(e) => setText(e.target.value)}
            rows={7}
            placeholder="Text aus einem Skript, einer Vokabelliste oder einem Artikel einfügen …"
            maxLength={200_000}
          />
        )}
      </section>

      <TextArea
        label="Hinweis für die KI (optional)"
        value={focus}
        onChange={(e) => setFocus(e.target.value)}
        rows={2}
        maxLength={500}
        placeholder={
          mode === 'vocab'
            ? 'z. B. nur Wirtschaftsvokabular, keine einfachen Wörter'
            : mode === 'grammar'
              ? 'z. B. nur die Zeitformen, mit vielen Übersetzungssätzen'
              : 'z. B. nur Kapitel 3, Fokus auf Definitionen'
        }
      />

      <Segmented<CardCount>
        label="Höchstens so viele Karten"
        value={count}
        options={CARD_COUNTS.map((n) => ({ value: n, label: String(n) }))}
        onChange={setCount}
      />

      {error && (
        <p role="alert" className="rounded-xl bg-red-50 px-4 py-3 text-sm text-red-800 dark:bg-red-950/60 dark:text-red-200">
          {error}
        </p>
      )}
      {offline && <p className="text-sm text-slate-500 dark:text-slate-400">Der Assistent braucht eine Internetverbindung.</p>}

      <Button block disabled={!canStart} onClick={() => void start()}>
        <Icon name="sparkles" className="size-5" />
        Karten erstellen
      </Button>
    </div>
  );
}

function PageInput({ label, value, max, onChange }: { label: string; value: number; max: number; onChange: (n: number) => void }) {
  return (
    <input
      type="number"
      inputMode="numeric"
      aria-label={label}
      min={1}
      max={max}
      value={Number.isNaN(value) ? '' : value}
      onChange={(e) => onChange(e.target.valueAsNumber)}
      className="min-h-11 w-20 rounded-xl bg-white px-3 text-center tabular-nums ring-1 ring-slate-300 dark:bg-slate-950 dark:ring-slate-700"
    />
  );
}

// ─── Schritt 2: Vorschläge prüfen und speichern ─────────────────────────────

function ReviewView({ draft, onChange }: { draft: Draft; onChange: (d: Draft | undefined) => void }) {
  const navigate = useNavigate();
  const toast = useToast();
  const decksOfMode = useDecks(draft.mode, draft.mode === 'terms' ? undefined : draft.language);
  const [invalid, setInvalid] = useState<Set<string>>(new Set());
  const [saving, setSaving] = useState(false);
  const [confirmDiscard, setConfirmDiscard] = useState(false);

  const targetDeck = draft.target.kind === 'existing' ? decksOfMode?.find((d) => d.id === (draft.target as { deckId: string }).deckId) : undefined;
  const targetMissing = draft.target.kind === 'existing' && decksOfMode !== undefined && !targetDeck;
  const targetName = draft.target.kind === 'new' ? draft.target.name : (targetDeck?.name ?? '…');
  const selected = draft.cards.filter((c) => c.selected).length;
  const allSelected = selected === draft.cards.length;
  const duplicates = useMemo(() => draft.cards.filter((c) => c.duplicate).length, [draft.cards]);

  const update = (id: string, patch: Partial<DraftCard>) => {
    onChange({ ...draft, cards: draft.cards.map((c) => (c.id === id ? { ...c, ...patch } : c)) });
    if (invalid.has(id)) setInvalid((s) => new Set([...s].filter((x) => x !== id)));
  };

  const save = async () => {
    setSaving(true);
    try {
      let deckId: string;
      if (draft.target.kind === 'existing' && targetDeck) deckId = targetDeck.id;
      else deckId = '';
      const { ok, invalid: bad } = draftToNewCards(draft.cards, deckId || 'neu');
      if (bad.length) {
        setInvalid(new Set(bad));
        document.getElementById(`entwurf-${bad[0]}`)?.scrollIntoView({ block: 'center', behavior: 'smooth' });
        toast({ message: `${bad.length} ${itemNoun(draft.mode, bad.length)} ${bad.length === 1 ? 'ist' : 'sind'} unvollständig – bitte ergänzen oder abwählen.` });
        return;
      }
      if (!deckId) {
        const name = draft.target.kind === 'new' ? draft.target.name : 'Assistent';
        deckId = (await deckRepo.create({ mode: draft.mode, name, language: draft.language })).id;
      }
      await cardRepo.createMany(ok.map((c) => ({ ...c, deckId })));
      onChange(undefined);
      toast({ message: `${ok.length} ${itemNoun(draft.mode, ok.length)} gespeichert` });
      void navigate(`/stapel/${deckId}`);
    } catch (e) {
      toast({ message: e instanceof Error ? e.message : 'Speichern fehlgeschlagen.' });
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="flex flex-col gap-4">
      <div>
        <h2 className="text-lg font-semibold">
          {draft.cards.length ? `${draft.cards.length} ${draft.cards.length === 1 ? 'Vorschlag' : 'Vorschläge'}` : 'Keine Vorschläge'}
        </h2>
        <p className="text-sm text-slate-500 dark:text-slate-400">
          aus {draft.source} · für {draft.target.kind === 'new' ? 'neuen Stapel ' : ''}„{targetName}“
        </p>
      </div>
      {draft.note && (
        <p className="flex gap-2 rounded-2xl bg-primary-50 p-4 text-[0.95rem] text-primary-900 dark:bg-slate-800 dark:text-primary-100">
          <Icon name="sparkles" className="mt-0.5 size-5 shrink-0" />
          <span>{draft.note}</span>
        </p>
      )}
      {duplicates > 0 && (
        <p className="rounded-xl bg-amber-50 px-4 py-2 text-sm text-amber-900 dark:bg-amber-950/50 dark:text-amber-100">
          {duplicates === 1 ? '1 Karte gibt' : `${duplicates} Karten gibt`} es im Stapel schon – {duplicates === 1 ? 'sie ist' : 'sie sind'} abgewählt.
        </p>
      )}
      {targetMissing && (
        <p className="rounded-xl bg-amber-50 px-4 py-2 text-sm text-amber-900 dark:bg-amber-950/50 dark:text-amber-100">
          Der Zielstapel wurde gelöscht. Beim Speichern wird ein neuer Stapel „Assistent“ angelegt.
        </p>
      )}

      {draft.cards.length > 0 && (
        <div className="flex items-center justify-between">
          <span className="text-sm text-slate-600 dark:text-slate-300">
            {selected} von {draft.cards.length} ausgewählt
          </span>
          <Button variant="ghost" className="min-h-10! px-3! text-sm" onClick={() => onChange({ ...draft, cards: draft.cards.map((c) => ({ ...c, selected: !allSelected })) })}>
            {allSelected ? 'Keine auswählen' : 'Alle auswählen'}
          </Button>
        </div>
      )}

      <ul className="flex flex-col gap-3">
        {draft.cards.map((c) => (
          <DraftItem key={c.id} card={c} lang={draft.language ? languageInfo(draft.language) : undefined} invalid={invalid.has(c.id)} onChange={(patch) => update(c.id, patch)} />
        ))}
      </ul>

      {/* bleibt über der Navigationsleiste sichtbar */}
      <div className="sticky bottom-[calc(4rem+env(safe-area-inset-bottom))] z-10 -mx-4 mt-2 border-t border-slate-200 bg-slate-50/95 backdrop-blur dark:border-slate-800 dark:bg-slate-950/95">
        <div className="grid grid-cols-[auto_1fr] gap-3 px-4 py-3">
          <Button variant="secondary" onClick={() => setConfirmDiscard(true)}>
            Verwerfen
          </Button>
          <Button loading={saving} disabled={selected === 0} onClick={() => void save()}>
            {selected === 0 ? 'Nichts ausgewählt' : `${selected} ${itemNoun(draft.mode, selected)} speichern`}
          </Button>
        </div>
      </div>

      <ConfirmDialog
        open={confirmDiscard}
        title="Vorschläge verwerfen?"
        confirmLabel="Verwerfen"
        danger
        onConfirm={() => {
          setConfirmDiscard(false);
          onChange(undefined);
        }}
        onCancel={() => setConfirmDiscard(false)}
      >
        Die Vorschläge werden gelöscht, ohne Karten zu speichern.
      </ConfirmDialog>
    </div>
  );
}

function DraftItem({
  card,
  lang,
  invalid,
  onChange,
}: {
  card: DraftCard;
  lang?: ReturnType<typeof languageInfo>;
  invalid: boolean;
  onChange: (patch: Partial<DraftCard>) => void;
}) {
  const code = lang?.code;
  const langName = lang?.name ?? 'Englisch';
  const [editing, setEditing] = useState(false);
  const open = editing || invalid;
  const f = card.fields;
  const set = (patch: Partial<DraftFields>) => onChange({ fields: { ...f, ...patch } as DraftFields });

  return (
    <li
      id={`entwurf-${card.id}`}
      className={`scroll-mt-20 rounded-2xl bg-white p-4 ring-1 transition dark:bg-slate-900 ${
        invalid ? 'ring-red-400 dark:ring-red-500' : card.selected ? 'ring-primary-300 dark:ring-primary-700' : 'ring-slate-200 opacity-70 dark:ring-slate-800'
      }`}
    >
      <div className="flex gap-3">
        <input
          type="checkbox"
          checked={card.selected}
          onChange={(e) => onChange({ selected: e.target.checked })}
          aria-label={`„${f.kind === 'vocab' ? f.en : f.kind === 'grammar' ? f.name : f.term}“ übernehmen`}
          className="mt-1 size-5 shrink-0 accent-primary-600"
        />
        <div className="min-w-0 flex-1">
          {!open ? (
            f.kind === 'grammar' ? (
              <>
                <p className="font-medium">{f.name}</p>
                <p className="mt-1 text-sm text-slate-700 dark:text-slate-300">{f.use}</p>
                <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">{f.form}</p>
                <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                  {[f.examples, f.gaps, f.translate].map((x) => x.split('\n').filter((l) => l.trim()).length).reduce((a, b) => a + b, 0)} Beispiel- und Übungssätze
                </p>
              </>
            ) : f.kind === 'vocab' ? (
              <>
                <p className="font-medium">
                  <span lang={code}>{f.en}</span>
                  <span className="px-1.5 text-slate-500 dark:text-slate-400">→</span>
                  <span lang="de">{f.de}</span>
                </p>
                {f.enParaphrase && (
                  <p lang={code} className="mt-1 text-sm text-slate-500 dark:text-slate-400">
                    {f.enParaphrase}
                  </p>
                )}
              </>
            ) : (
              <>
                <p className="font-medium">{f.term}</p>
                {f.aliases && <p className="text-sm text-slate-500 dark:text-slate-400">auch: {f.aliases}</p>}
                <p className="mt-1 text-sm whitespace-pre-line text-slate-700 dark:text-slate-300">{f.explanation}</p>
              </>
            )
          ) : (
            <div className="flex flex-col gap-3">
              {f.kind === 'grammar' ? (
                <>
                  <TextField label="Name" value={f.name} onChange={(e) => set({ name: e.target.value })} />
                  <TextArea label="Wofür?" value={f.use} onChange={(e) => set({ use: e.target.value })} rows={2} />
                  <TextArea label="Bildung" value={f.form} onChange={(e) => set({ form: e.target.value })} rows={2} />
                  <TextField label="Signalwörter" lang={code} value={f.signalWords} onChange={(e) => set({ signalWords: e.target.value })} hint="Mit Komma trennen" />
                  <TextArea label="Beispielsätze" lang={code} value={f.examples} onChange={(e) => set({ examples: e.target.value })} rows={3} hint="Satz | Übersetzung – eine Zeile pro Satz" spellCheck={false} />
                  <TextArea label="Lückensätze" lang={code} value={f.gaps} onChange={(e) => set({ gaps: e.target.value })} rows={3} hint="Satz mit ___ | Lösung | falsche Auswahl (;) | Hinweis" spellCheck={false} />
                  <TextArea label="Übersetzungssätze" value={f.translate} onChange={(e) => set({ translate: e.target.value })} rows={3} hint="Deutscher Satz | Lösung" spellCheck={false} />
                </>
              ) : f.kind === 'vocab' ? (
                <>
                  <TextField label={langName} lang={code} value={f.en} onChange={(e) => set({ en: e.target.value })} hint="Mehrere mit Komma trennen" autoCapitalize="off" autoCorrect="off" spellCheck={false} />
                  <TextField label="Deutsch" lang="de" value={f.de} onChange={(e) => set({ de: e.target.value })} autoCapitalize="off" autoCorrect="off" spellCheck={false} />
                  <TextArea label={`Umschreibung (${langName})`} lang={code} value={f.enParaphrase} onChange={(e) => set({ enParaphrase: e.target.value })} rows={2} />
                  <TextArea label="Deutsche Paraphrase" lang="de" value={f.deParaphrase} onChange={(e) => set({ deParaphrase: e.target.value })} rows={2} />
                </>
              ) : (
                <>
                  <TextField label="Begriff" value={f.term} onChange={(e) => set({ term: e.target.value })} />
                  <TextArea label="Erklärung" value={f.explanation} onChange={(e) => set({ explanation: e.target.value })} rows={4} />
                  <TextField label="Synonyme / Abkürzungen" value={f.aliases} onChange={(e) => set({ aliases: e.target.value })} hint="Mehrere mit Komma trennen" />
                </>
              )}
              {invalid && (
                <p className="text-sm text-red-600 dark:text-red-400">
                  {f.kind === 'grammar' ? 'Bitte Name, Wofür und Bildung ausfüllen und die Satzzeilen prüfen – oder das Thema abwählen.' : 'Bitte alle Pflichtfelder ausfüllen oder die Karte abwählen.'}
                </p>
              )}
            </div>
          )}
          <div className="mt-2 flex items-center gap-3">
            {card.duplicate && <span className="rounded-full bg-amber-100 px-2 py-0.5 text-xs text-amber-900 dark:bg-amber-950 dark:text-amber-200">schon im Stapel</span>}
            <button type="button" onClick={() => setEditing(!open)} className="ml-auto text-sm font-medium text-primary-600 dark:text-primary-400">
              {open ? 'Fertig' : 'Bearbeiten'}
            </button>
          </div>
        </div>
      </div>
    </li>
  );
}
