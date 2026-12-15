/**
 * Komplette Sicherung aller Daten dieses Geräts (Stapel, Karten, Lernstand,
 * Lernprotokoll, Einstellungen) als JSON – zum Gerätewechsel oder als Backup,
 * solange es noch keine Synchronisierung gibt.
 */
import { db as defaultDb, type AppDatabase } from './db';
import { toLocalDateString } from '@/domain/dates';

export const BACKUP_FORMAT = 'karteikarten-backup';
export const BACKUP_VERSION = 1;

const TABLES = ['decks', 'cards', 'progress', 'reviewLog', 'pendingGradings', 'settings'] as const;
type TableName = (typeof TABLES)[number];

/** Gerätegebundene Einstellungen – nie in die Sicherung, beim Wiederherstellen behalten. */
const DEVICE_SETTINGS = new Set(['accessCode', 'reminderEndpoint']);

export interface Backup {
  format: typeof BACKUP_FORMAT;
  version: number;
  exportedAt: string;
  data: Record<TableName, unknown[]>;
}

export interface BackupSummary {
  exportedAt: string;
  decks: number;
  cards: number;
  answers: number;
}

export class BackupError extends Error {}

export async function createBackup(db: AppDatabase = defaultDb, now = new Date()): Promise<Backup> {
  const data = {} as Record<TableName, unknown[]>;
  await db.transaction('r', TABLES.map((t) => db.table(t)), async () => {
    for (const t of TABLES) data[t] = await db.table(t).toArray();
  });
  data.settings = (data.settings as { key: string }[]).filter((s) => !DEVICE_SETTINGS.has(s.key));
  return { format: BACKUP_FORMAT, version: BACKUP_VERSION, exportedAt: now.toISOString(), data };
}

export async function exportBackupFile(db: AppDatabase = defaultDb, now = new Date()): Promise<File> {
  const backup = await createBackup(db, now);
  return new File([JSON.stringify(backup)], `explain-it-sicherung-${toLocalDateString(now)}.json`, { type: 'application/json' });
}

const isRecordArray = (v: unknown, key: string) =>
  Array.isArray(v) && v.every((x) => typeof x === 'object' && x !== null && typeof (x as Record<string, unknown>)[key] === 'string');

const KEYS: Record<TableName, string> = {
  decks: 'id',
  cards: 'id',
  progress: 'cardId',
  reviewLog: 'id',
  pendingGradings: 'id',
  settings: 'key',
};

/** Prüft eine Sicherungsdatei (wirft BackupError mit verständlicher Meldung). */
export function parseBackup(text: string): { backup: Backup; summary: BackupSummary } {
  let raw: unknown;
  try {
    raw = JSON.parse(text);
  } catch {
    throw new BackupError('Die Datei ist kein gültiges JSON.');
  }
  const b = raw as Partial<Backup>;
  if (b?.format !== BACKUP_FORMAT) {
    throw new BackupError(
      ['karteikarten-deck', 'explain-it-deck', 'explain-it-grammar'].includes(String((raw as { format?: string })?.format))
        ? 'Das ist ein einzelner Stapel – den importierst du über „Stapel importieren“.'
        : 'Das ist keine Explain-It-Sicherung.',
    );
  }
  if (typeof b.version !== 'number' || b.version > BACKUP_VERSION) throw new BackupError('Diese Sicherung stammt aus einer neueren App-Version.');
  for (const t of TABLES) {
    if (!isRecordArray(b.data?.[t], KEYS[t])) throw new BackupError('Die Sicherung ist unvollständig oder beschädigt.');
  }
  const backup = b as Backup;
  const active = (l: unknown[]) => l.filter((x) => !(x as { deletedAt?: string }).deletedAt).length;
  return {
    backup,
    summary: {
      exportedAt: backup.exportedAt,
      decks: active(backup.data.decks),
      cards: active(backup.data.cards),
      answers: backup.data.reviewLog.length,
    },
  };
}

/** Ersetzt alle Daten dieses Geräts durch die Sicherung (Zugangscode und Erinnerung bleiben). */
export async function restoreBackup(backup: Backup, db: AppDatabase = defaultDb): Promise<void> {
  await db.transaction('rw', TABLES.map((t) => db.table(t)), async () => {
    const keep = (await db.settings.toArray()).filter((s) => DEVICE_SETTINGS.has(s.key));
    for (const t of TABLES) {
      await db.table(t).clear();
      const rows = t === 'settings' ? (backup.data.settings as { key: string }[]).filter((s) => !DEVICE_SETTINGS.has(s.key)) : backup.data[t];
      await db.table(t).bulkAdd(rows);
    }
    await db.settings.bulkPut(keep);
  });
}
