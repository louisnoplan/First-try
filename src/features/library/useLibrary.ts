import { useCallback, useEffect, useRef, useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { db } from '@/data/db';
import { settings } from '@/data/repositories';
import { useAppSetting } from '@/data/appSettings';
import { downloadAll, downloadChapter, fetchCatalog, isLibraryForbidden, libraryErrorMessage } from '@/data/library';
import { useOnline } from '@/lib/useOnline';
import { useToast } from '@/components/Toast';
import { chapterProgress, type ChapterProgress } from '@/domain/library/status';
import type { CatalogChapter } from '@/domain/library/chapter';
import type { CardProgress, Deck } from '@/domain/types';

const CATALOG_KEY = 'libraryCatalog';

export interface LoadedChapter {
  deck: Deck;
  progress: ChapterProgress;
  /** Veraltete Themen (in der aktuellen Version weggefallen) */
  obsolete: number;
}

/** Lokal gespeicherte Kapitel (live) nach Kapitel-id */
export function useLoadedChapters(): Map<string, LoadedChapter> | undefined {
  return useLiveQuery(async () => {
    const decks = (await db.decks.where('libraryId').above('').toArray()).filter((d) => !d.deletedAt);
    const ids = decks.map((d) => d.id);
    const [cards, progress] = await Promise.all([
      db.cards.where('deckId').anyOf(ids).toArray(),
      db.progress.where('deckId').anyOf(ids).toArray(),
    ]);
    const pMap = new Map<string, CardProgress>(progress.map((p) => [p.cardId, p]));
    const out = new Map<string, LoadedChapter>();
    for (const deck of decks) {
      const own = cards.filter((c) => c.deckId === deck.id && !c.deletedAt);
      out.set(deck.libraryId!, {
        deck,
        progress: chapterProgress(own, pMap),
        obsolete: own.filter((c) => c.kind === 'grammar' && c.obsolete).length,
      });
    }
    return out;
  }, []);
}

export type CatalogState =
  | { status: 'loading' }
  | { status: 'ready'; chapters: CatalogChapter[]; fromCache: boolean; error?: string; guest?: boolean }
  /** guest: der Code ist ein Gast-Code, der Server gibt die Bibliothek nicht frei */
  | { status: 'unavailable'; error?: string; guest?: boolean };

/**
 * Katalog: zuerst der zuletzt geladene (offline), dann frisch vom Server,
 * sobald ein Zugangscode da ist und Internet besteht.
 */
export function useCatalog(): { state: CatalogState; reload: () => void; hasCode: boolean } {
  const code = useAppSetting('accessCode');
  const online = useOnline();
  const [state, setState] = useState<CatalogState>({ status: 'loading' });
  const [tick, setTick] = useState(0);

  useEffect(() => {
    let cancelled = false;
    void (async () => {
      const cached = await settings.get<CatalogChapter[] | null>(CATALOG_KEY, null);
      if (cancelled) return;
      if (cached) setState({ status: 'ready', chapters: cached, fromCache: true });
      if (!code || !online) {
        if (!cached) setState({ status: 'unavailable' });
        return;
      }
      try {
        const fresh = await fetchCatalog(code);
        if (cancelled) return;
        await settings.set(CATALOG_KEY, fresh);
        setState({ status: 'ready', chapters: fresh, fromCache: false });
      } catch (e) {
        if (cancelled) return;
        const error = libraryErrorMessage(e);
        const guest = isLibraryForbidden(e);
        setState(cached ? { status: 'ready', chapters: cached, fromCache: true, error, guest } : { status: 'unavailable', error, guest });
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [code, online, tick]);

  return { state, reload: useCallback(() => setTick((t) => t + 1), []), hasCode: !!code };
}

/** Einzelnes Kapitel laden/aktualisieren mit Ladezustand und Meldung */
export function useChapterDownload() {
  const toast = useToast();
  const [busy, setBusy] = useState<Set<string>>(new Set());
  const run = useCallback(
    async (entry: CatalogChapter, update: boolean) => {
      setBusy((b) => new Set(b).add(entry.id));
      try {
        const r = await downloadChapter(entry);
        toast({
          message: update
            ? `„${entry.title}“ aktualisiert${r.added ? ` · ${r.added} neu` : ''}${r.obsolete ? ` · ${r.obsolete} veraltet` : ''}`
            : `„${entry.title}“ geladen – auch offline nutzbar`,
        });
      } catch (e) {
        toast({ message: libraryErrorMessage(e) });
      } finally {
        setBusy((b) => {
          const n = new Set(b);
          n.delete(entry.id);
          return n;
        });
      }
    },
    [toast],
  );
  return { busy, run };
}

/** „Alle Kapitel laden“ mit Fortschritt und Abbrechen */
export function useDownloadAll() {
  const toast = useToast();
  const [progress, setProgress] = useState<{ done: number; total: number } | null>(null);
  const abort = useRef<AbortController | null>(null);
  const start = useCallback(
    async (entries: CatalogChapter[]) => {
      abort.current = new AbortController();
      try {
        const r = await downloadAll(entries, (done, total) => setProgress({ done, total }), abort.current.signal);
        toast({
          message: r.failed.length
            ? `${r.done} Kapitel geladen, ${r.failed.length} nicht: ${r.failed.join(', ')}`
            : abort.current.signal.aborted
              ? `Abgebrochen – ${r.done} Kapitel sind gespeichert.`
              : `${r.done} Kapitel geladen – auch offline nutzbar`,
        });
      } catch (e) {
        toast({ message: libraryErrorMessage(e) });
      } finally {
        setProgress(null);
        abort.current = null;
      }
    },
    [toast],
  );
  return { progress, start, cancel: () => abort.current?.abort() };
}
