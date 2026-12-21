/**
 * Zentraler Import: mehrere Dateien auf einmal, Ziel wird pro Datei erkannt
 * (Vokabeln → Sprache aus der Datei, Begriffe; Grammatik-Dateien werden abgelehnt). Gleichnamige Stapel
 * im selben Bereich werden ergänzt (Duplikate übersprungen, Lernstand bleibt).
 */
import { db as defaultDb, type AppDatabase } from './db';
import { BACKUP_FORMAT, BackupError, parseBackup, type Backup, type BackupSummary } from './backup';
import { addLanguage } from './languages';
import { runImport } from './importExport';
import { parseDeckFile, type ParsedDeckFile } from '@/domain/io/deckFile';
import { planImport, type ImportPlan } from '@/domain/io/importPlan';
import { DEFAULT_LANGUAGE, deckLanguage, normalizeLanguageName, sameLanguage } from '@/domain/languages';
import type { Card, Deck, Mode } from '@/domain/types';

export const MAX_IMPORT_BYTES = 20 * 1024 * 1024;

export type ImportSource =
  | { kind: 'deck'; fileName: string; parsed: ParsedDeckFile; /** Datei nennt keine Sprache ⇒ Englisch angenommen */ languageMissing: boolean }
  | { kind: 'backup'; fileName: string; backup: Backup; summary: BackupSummary }
  | { kind: 'error'; fileName: string; error: string };

/** Erkennt, was in einer Datei steckt: Stapel (Vokabeln/Begriffe), Sicherung oder Fehler. */
export function readImportFile(fileName: string, text: string): ImportSource {
  let format: unknown;
  try {
    format = (JSON.parse(text) as { format?: unknown } | null)?.format;
  } catch {
    return { kind: 'error', fileName, error: 'Die Datei ist kein gültiges JSON.' };
  }
  if (format === BACKUP_FORMAT) {
    try {
      return { kind: 'backup', fileName, ...parseBackup(text) };
    } catch (e) {
      return { kind: 'error', fileName, error: e instanceof BackupError ? e.message : 'Die Sicherung konnte nicht gelesen werden.' };
    }
  }
  const r = parseDeckFile(text);
  if (!r.ok) return { kind: 'error', fileName, error: r.error };
  return { kind: 'deck', fileName, parsed: r.file, languageMissing: r.file.deck.mode !== 'terms' && !r.file.deck.language?.trim() };
}

/** Ziel einer Datei: Sprache (nicht bei Begriffen) und Stapel – bestehender (deckId) oder neuer (name) */
export interface ImportTarget {
  language?: string;
  deckId?: string;
  name: string;
}

const norm = (s: string) => s.toLocaleLowerCase('de-DE').replace(/\s+/g, ' ').trim();

/** Stapel im selben Bereich (Modus + Sprache) */
export function decksInArea(decks: readonly Deck[], mode: Mode, language?: string): Deck[] {
  return decks.filter((d) => !d.deletedAt && d.mode === mode && (mode === 'terms' || sameLanguage(deckLanguage(d), language ?? DEFAULT_LANGUAGE)));
}

export function findDeckByName(decks: readonly Deck[], mode: Mode, language: string | undefined, name: string): Deck | undefined {
  return decksInArea(decks, mode, language).find((d) => norm(d.name) === norm(name));
}

/** Standardziel: Sprache aus der Datei (sonst Englisch), gleichnamiger Stapel falls vorhanden */
export function defaultTarget(parsed: ParsedDeckFile, decks: readonly Deck[]): ImportTarget {
  const mode = parsed.deck.mode;
  const language = mode === 'terms' ? undefined : normalizeLanguageName(parsed.deck.language || DEFAULT_LANGUAGE);
  const existing = findDeckByName(decks, mode, language, parsed.deck.name);
  return { language: existing && mode !== 'terms' ? deckLanguage(existing) : language, deckId: existing?.id, name: existing?.name ?? parsed.deck.name };
}

async function activeCards(db: AppDatabase, deckId: string): Promise<Card[]> {
  return (await db.cards.where('deckId').equals(deckId).toArray()).filter((c) => !c.deletedAt);
}

/** Vorschau für eine Datei (Duplikate werden übersprungen) */
export async function previewTarget(parsed: ParsedDeckFile, target: ImportTarget, db: AppDatabase = defaultDb): Promise<ImportPlan> {
  return planImport(parsed.cards, target.deckId ? await activeCards(db, target.deckId) : [], 'skip');
}

export interface BulkResult {
  fileName: string;
  deckId: string;
  deckName: string;
  mode: Mode;
  language?: string;
  /** Stapel wurde neu angelegt */
  isNew: boolean;
  created: number;
  skipped: number;
  /** fehlerhafte Einträge in der Datei */
  invalid: number;
}

/**
 * Importiert nacheinander. Dateien mit gleichem neuen Stapelnamen (z. B. „-teil1“, „-teil2“)
 * landen im selben Stapel, weil das Ziel erst beim Import aufgelöst wird.
 */
export async function runBulkImport(
  entries: readonly { fileName: string; parsed: ParsedDeckFile; target: ImportTarget }[],
  db: AppDatabase = defaultDb,
): Promise<BulkResult[]> {
  const results: BulkResult[] = [];
  for (const { fileName, parsed, target } of entries) {
    const mode = parsed.deck.mode;
    const language = mode === 'terms' ? undefined : await addLanguage(target.language || DEFAULT_LANGUAGE, db);
    const decks = await db.decks.toArray();
    const chosen = target.deckId ? decks.find((d) => d.id === target.deckId && !d.deletedAt) : undefined;
    const existing = chosen ?? findDeckByName(decks, mode, language, target.name);
    const name = target.name.trim() || parsed.deck.name;
    const res = await runImport(
      parsed,
      {
        target: existing ? { kind: 'existing', deckId: existing.id } : { kind: 'new', name, language },
        duplicates: 'skip',
        takeProgress: true,
      },
      db,
    );
    results.push({
      fileName,
      deckId: res.deckId,
      deckName: existing?.name ?? name,
      mode,
      language,
      isNew: !existing,
      created: res.created,
      skipped: res.skipped,
      invalid: parsed.errors.length,
    });
  }
  return results;
}
