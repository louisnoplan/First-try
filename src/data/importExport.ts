import { db as defaultDb, type AppDatabase } from './db';
import { DEFAULT_NEW_PER_DAY } from './repositories/dexie';
import { buildDeckFile, exportFileName, type ParsedCard, type ParsedDeckFile } from '@/domain/io/deckFile';
import { planImport, type DuplicateStrategy, type ImportPlan } from '@/domain/io/importPlan';
import { initialProgress } from '@/domain/progress';
import type { Card, CardProgress, Deck } from '@/domain/types';
import { newId, nowIso } from '@/lib/ids';
import { DEFAULT_LANGUAGE } from '@/domain/languages';

export interface ImportOptions {
  /** Ziel: neuer Stapel (mit diesem Namen) oder bestehender Stapel */
  target: { kind: 'new'; name: string; language?: string } | { kind: 'existing'; deckId: string };
  duplicates: DuplicateStrategy;
  /** Lernfortschritt aus der Datei übernehmen (falls vorhanden) */
  takeProgress: boolean;
}

export interface ImportResult {
  deckId: string;
  created: number;
  updated: number;
  skipped: number;
}

async function activeCards(db: AppDatabase, deckId: string): Promise<Card[]> {
  return (await db.cards.where('deckId').equals(deckId).toArray()).filter((c) => !c.deletedAt);
}

/** Vorschau: was würde der Import tun? */
export async function previewImport(
  file: ParsedDeckFile,
  options: ImportOptions,
  db: AppDatabase = defaultDb,
): Promise<ImportPlan> {
  const existing = options.target.kind === 'existing' ? await activeCards(db, options.target.deckId) : [];
  return planImport(file.cards, existing, options.duplicates);
}

function contentOf(c: ParsedCard) {
  const shared = { tags: c.tags, note: c.note };
  if (c.kind === 'vocab') return { ...shared, en: c.en, de: c.de, enParaphrase: c.enParaphrase, deParaphrase: c.deParaphrase };
  if (c.kind === 'grammar')
    return { ...shared, name: c.name, use: c.use, form: c.form, signalWords: c.signalWords, examples: c.examples, gaps: c.gaps, translate: c.translate, fixes: c.fixes, strict: c.strict };
  return { ...shared, term: c.term, explanation: c.explanation, aliases: c.aliases, distractors: c.distractors };
}

function progressFor(card: ParsedCard, cardId: string, deckId: string, take: boolean, now: string): CardProgress {
  const base = initialProgress(cardId, deckId, now);
  return take && card.progress ? { ...base, ...card.progress, cardId, deckId, updatedAt: now } : base;
}

/** Führt den Import in einer Transaktion aus (alles oder nichts). */
export async function runImport(
  file: ParsedDeckFile,
  options: ImportOptions,
  db: AppDatabase = defaultDb,
): Promise<ImportResult> {
  return db.transaction('rw', db.decks, db.cards, db.progress, async () => {
    const now = nowIso();
    let deckId: string;

    if (options.target.kind === 'new') {
      const name = options.target.name.trim() || file.deck.name;
      const count = await db.decks.where('mode').equals(file.deck.mode).count();
      const deck: Deck = {
        id: newId(),
        mode: file.deck.mode,
        name,
        ...(file.deck.mode !== 'terms' && { language: options.target.language || file.deck.language || DEFAULT_LANGUAGE }),
        description: file.deck.description,
        targetDate: file.deck.targetDate,
        newPerDay: file.deck.newPerDay ?? DEFAULT_NEW_PER_DAY,
        sortIndex: count,
        createdAt: now,
        updatedAt: now,
      };
      await db.decks.add(deck);
      deckId = deck.id;
    } else {
      const deck = await db.decks.get(options.target.deckId);
      if (deck?.libraryId) throw new Error('In Kapitel der Grammatik-Bibliothek kann man nichts importieren.');
      if (!deck || deck.deletedAt) throw new Error('Zielstapel nicht gefunden.');
      if (deck.mode !== file.deck.mode) throw new Error('Die Datei passt nicht zum Modus des Stapels.');
      deckId = deck.id;
    }

    const plan = planImport(file.cards, await activeCards(db, deckId), options.duplicates);

    const created: Card[] = plan.create.map(
      (c) => ({ ...contentOf(c), kind: c.kind, id: newId(), deckId, createdAt: now, updatedAt: now }) as Card,
    );
    await db.cards.bulkAdd(created);
    await db.progress.bulkPut(created.map((c, i) => progressFor(plan.create[i]!, c.id, deckId, options.takeProgress, now)));

    for (const { existing, incoming } of plan.update) {
      await db.cards.put({ ...existing, ...contentOf(incoming), updatedAt: now } as Card);
      if (options.takeProgress && incoming.progress) {
        await db.progress.put(progressFor(incoming, existing.id, deckId, true, now));
      }
    }

    return {
      deckId,
      created: created.length,
      updated: plan.update.length,
      skipped: plan.skippedExisting + plan.skippedInFile,
    };
  });
}

/** Erzeugt die Exportdatei eines Stapels. */
export async function exportDeck(
  deckId: string,
  includeProgress: boolean,
  appVersion: string,
  db: AppDatabase = defaultDb,
): Promise<File> {
  const deck = await db.decks.get(deckId);
  if (!deck || deck.deletedAt) throw new Error('Stapel nicht gefunden.');
  if (deck.libraryId) throw new Error('Kapitel aus der Grammatik-Bibliothek lassen sich nicht exportieren.');
  const cards = (await activeCards(db, deckId)).sort((a, b) => a.createdAt.localeCompare(b.createdAt));
  const progress = includeProgress
    ? new Map((await db.progress.where('deckId').equals(deckId).toArray()).map((p) => [p.cardId, p]))
    : null;
  const content = buildDeckFile(deck, cards, progress, appVersion);
  return new File([JSON.stringify(content, null, 2)], exportFileName(deck), { type: 'application/json' });
}
