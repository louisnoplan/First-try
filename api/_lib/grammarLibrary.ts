import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { ApiError } from './http.js';

/**
 * Grammatik-Bibliothek: Inhalte liegen als JSON unter api/_content/grammar/
 * (catalog.json + eine Datei pro Kapitel). Sie werden nur über die Function
 * ausgeliefert, nie über public/ oder das Client-Bundle.
 *
 * Vercel bündelt die Dateien über „includeFiles“ in vercel.json.
 */
export const CONTENT_DIR = join(process.cwd(), 'api', '_content', 'grammar');

export type LibrarySection = 'course' | 'extra';
export type LibraryMode = 'grammar' | 'vocab';

export interface CatalogEntry {
  id: string;
  title: string;
  order: number;
  section: LibrarySection;
  mode: LibraryMode;
}

export interface CatalogFile {
  chapters: CatalogEntry[];
}

/** Antwort von GET /api/grammar/catalog */
export interface CatalogChapter extends CatalogEntry {
  /** Anzahl Themen (Grammatik) bzw. Karten (Vokabeln) */
  topicCount: number;
  version: number;
}

interface ChapterFileHead {
  id: string;
  version: number;
  topics?: unknown[];
  cards?: unknown[];
}

/** Kapitel-ids: nur Kleinbuchstaben, Ziffern, Bindestrich – und nur, wenn sie im Katalog stehen */
export const CHAPTER_ID = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

export interface GrammarLibrary {
  catalog(): CatalogChapter[];
  /** Ganzes Kapitel als JSON-Objekt; unbekannte id ⇒ null */
  chapter(id: string): unknown;
}

export function fileLibrary(dir = CONTENT_DIR): GrammarLibrary {
  let entries: CatalogEntry[] | undefined;
  const chapters = new Map<string, ChapterFileHead>();

  const readJson = (file: string): unknown => {
    try {
      return JSON.parse(readFileSync(join(dir, file), 'utf8'));
    } catch (e) {
      console.error('Grammatik-Inhalt nicht lesbar', file, e);
      throw new ApiError('not_configured', 'Die Grammatik-Inhalte fehlen auf dem Server.');
    }
  };
  const catalogEntries = () => (entries ??= (readJson('catalog.json') as CatalogFile).chapters);
  const load = (entry: CatalogEntry) => {
    let c = chapters.get(entry.id);
    if (!c) {
      // Der Dateiname kommt aus dem Katalog, nie aus der Anfrage
      c = readJson(`${entry.id}.json`) as ChapterFileHead;
      chapters.set(entry.id, c);
    }
    return c;
  };

  return {
    catalog: () =>
      catalogEntries()
        .map((e) => {
          const c = load(e);
          return { ...e, topicCount: (e.mode === 'vocab' ? c.cards : c.topics)?.length ?? 0, version: c.version };
        })
        .sort((a, b) => (a.section === b.section ? a.order - b.order : a.section === 'course' ? -1 : 1)),
    chapter: (id) => {
      if (!CHAPTER_ID.test(id)) return null;
      const entry = catalogEntries().find((e) => e.id === id);
      return entry ? load(entry) : null;
    },
  };
}

let shared: GrammarLibrary | undefined;
export const libraryFromEnv = () => (shared ??= fileLibrary());
