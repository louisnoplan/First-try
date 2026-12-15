import { useLiveQuery } from 'dexie-react-hooks';
import { db as defaultDb, type AppDatabase } from './db';
import { computeDeckStats, type DeckStats } from '@/domain/deckStats';
import { DEFAULT_LANGUAGE, deckLanguage, normalizeLanguageName, sameLanguage } from '@/domain/languages';
import type { LanguageMode } from '@/domain/types';
import { nowIso } from '@/lib/ids';

/** Selbst angelegte Sprachen (auch ohne Stapel). Sprachen mit Stapeln erscheinen immer. */
const KEY = 'languages';

async function storedLanguages(db: AppDatabase): Promise<string[]> {
  const entry = await db.settings.get(KEY);
  return Array.isArray(entry?.value) ? (entry.value as string[]) : [DEFAULT_LANGUAGE];
}

/** Liste ohne Dubletten (Groß/Klein egal), Reihenfolge bleibt */
function uniqueNames(names: string[]): string[] {
  const out: string[] = [];
  for (const raw of names) {
    const n = normalizeLanguageName(raw);
    if (n && !out.some((o) => sameLanguage(o, n))) out.push(n);
  }
  return out;
}

export interface LanguageSummary {
  name: string;
  vocabDecks: number;
  grammarDecks: number;
  /** Lernstand über alle Stapel der Sprache, getrennt nach Modus */
  stats: Record<LanguageMode, Pick<DeckStats, 'total' | 'due' | 'fresh'>>;
}

export async function listLanguages(db: AppDatabase = defaultDb): Promise<LanguageSummary[]> {
  const [stored, decks] = await Promise.all([storedLanguages(db), db.decks.toArray()]);
  const langDecks = decks.filter((d) => !d.deletedAt && d.mode !== 'terms');
  const names = uniqueNames([...stored, ...langDecks.map(deckLanguage)]);
  const ids = langDecks.map((d) => d.id);
  const [cardIds, progress] = await Promise.all([
    db.cards.where('deckId').anyOf(ids).filter((c) => !c.deletedAt).primaryKeys(),
    db.progress.where('deckId').anyOf(ids).toArray(),
  ]);
  const active = new Set(cardIds as string[]);
  const now = new Date();
  return names.map((name) => {
    const of = (mode: LanguageMode) => langDecks.filter((d) => d.mode === mode && sameLanguage(deckLanguage(d), name));
    const stat = (mode: LanguageMode) => {
      const deckIds = new Set(of(mode).map((d) => d.id));
      const s = computeDeckStats(progress.filter((p) => deckIds.has(p.deckId)), active, now);
      return { total: s.total, due: s.due, fresh: s.fresh };
    };
    return { name, vocabDecks: of('vocab').length, grammarDecks: of('grammar').length, stats: { vocab: stat('vocab'), grammar: stat('grammar') } };
  });
}

export const useLanguages = (): LanguageSummary[] | undefined => useLiveQuery(() => listLanguages(), []);

export async function addLanguage(name: string, db: AppDatabase = defaultDb): Promise<string> {
  const n = normalizeLanguageName(name);
  if (!n) throw new Error('Bitte einen Namen eingeben.');
  if (n.length > 40) throw new Error('Der Name ist zu lang.');
  const stored = await storedLanguages(db);
  await db.settings.put({ key: KEY, value: uniqueNames([...stored, n]) });
  return stored.find((s) => sameLanguage(s, n)) ?? n;
}

/** Benennt eine Sprache um – inkl. aller ihrer Stapel. */
export async function renameLanguage(from: string, to: string, db: AppDatabase = defaultDb): Promise<string> {
  const n = normalizeLanguageName(to);
  if (!n) throw new Error('Bitte einen Namen eingeben.');
  if (n.length > 40) throw new Error('Der Name ist zu lang.');
  await db.transaction('rw', db.settings, db.decks, async () => {
    const stored = await storedLanguages(db);
    const list = stored.some((s) => sameLanguage(s, from)) ? stored.map((s) => (sameLanguage(s, from) ? n : s)) : [...stored, n];
    await db.settings.put({ key: KEY, value: uniqueNames(list) });
    const now = nowIso();
    await db.decks
      .filter((d) => d.mode !== 'terms' && sameLanguage(deckLanguage(d), from))
      .modify({ language: n, updatedAt: now });
  });
  return n;
}

/** Entfernt eine Sprache aus der Liste (nur möglich, wenn sie keine Stapel mehr hat). */
export async function removeLanguage(name: string, db: AppDatabase = defaultDb): Promise<void> {
  const hasDecks = (await db.decks.toArray()).some((d) => !d.deletedAt && d.mode !== 'terms' && sameLanguage(deckLanguage(d), name));
  if (hasDecks) throw new Error('Lösche oder verschiebe zuerst die Stapel dieser Sprache.');
  const stored = await storedLanguages(db);
  await db.settings.put({ key: KEY, value: stored.filter((s) => !sameLanguage(s, name)) });
}
