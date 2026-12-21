import { z } from 'zod';
import { isValidDateString } from '../dates';
import { NEW_PER_DAY_MAX, NEW_PER_DAY_MIN } from '../deckForm';
import type { Card, CardProgress, Deck, Mode, Stage } from '../types';
import { strictSentence } from '../grammar/tasks';

/**
 * JSON-Format für Import/Export eines Stapels („karteikarten-deck“, Version 1).
 * Dokumentation: docs/IMPORT.md · JSON-Schema: docs/deck.schema.json
 *
 * Der Import ist bewusst tolerant (z. B. für KI-erzeugte Dateien):
 * - Übersetzungen als String oder Liste; „;“ trennt Alternativen in einem String
 * - optionale Felder dürfen fehlen, null oder leer sein
 * - unbekannte Felder werden ignoriert
 * - fehlerhafte Karten werden übersprungen (mit Meldung), der Rest importiert
 */

export const FILE_FORMAT = 'karteikarten-deck';
/** Grammatik-Dateien (Themen statt Karten): docs/GRAMMATIK.md */
export const GRAMMAR_FORMAT = 'explain-it-grammar';
/** Ebenfalls akzeptiert (gleicher Aufbau wie FILE_FORMAT) */
const FORMAT_ALIASES = [FILE_FORMAT, 'explain-it-deck', GRAMMAR_FORMAT];
export const FILE_VERSION = 1;

/** Grammatik-Dateien werden nicht mehr importiert (eigene Grammatik entfällt) */
export const GRAMMAR_IMPORT_REMOVED =
  'Grammatik-Dateien lassen sich nicht mehr importieren. Die englische Grammatik lädst du in der App unter Englisch → Grammatik.';

// ---------- Bausteine ----------

const dedupe = (list: string[]) => [...new Set(list)];

/** String oder Liste von Strings → bereinigte, nicht-leere Liste */
const textList = z.preprocess(
  (v) => (typeof v === 'string' ? v.split(';') : v),
  z
    .array(z.string())
    .transform((a) => dedupe(a.map((s) => s.trim().replace(/\s+/g, ' ')).filter(Boolean)))
    .refine((a) => a.length > 0, 'ist leer'),
);

/** Wie textList, aber optional (fehlend/leer ⇒ undefined) */
const optionalTextList = z.preprocess(
  (v) => (typeof v === 'string' ? v.split(';') : v),
  z
    .array(z.string())
    .nullish()
    .transform((a) => {
      const r = dedupe((a ?? []).map((s) => s.trim()).filter(Boolean));
      return r.length ? r : undefined;
    }),
);

const optionalText = z
  .string()
  .nullish()
  .transform((s) => s?.trim() || undefined);

const requiredText = z
  .string()
  .transform((s) => s.trim())
  .refine((s) => s.length > 0, 'ist leer');

const STAGES = ['new', 'mc', 'write', 'review'] as const satisfies readonly Stage[];

const isoDate = z.string().refine((s) => !Number.isNaN(Date.parse(s)), 'ist kein gültiger Zeitpunkt');

export const progressSchema = z.object({
  stage: z.enum(STAGES),
  mcStreak: z.number().int().min(0).default(0),
  writeCorrect: z.number().int().min(0).default(0),
  writeWrongStreak: z.number().int().min(0).default(0),
  askCount: z.number().int().min(0).default(0),
  ease: z.number().min(1).max(5).default(2.3),
  intervalDays: z.number().min(0).default(0),
  reps: z.number().int().min(0).default(0),
  lapses: z.number().int().min(0).default(0),
  reviewFailStreak: z.number().int().min(0).default(0),
  dueAt: isoDate,
  lastReviewedAt: isoDate.optional(),
  lastScore: z.number().min(0).max(10).optional(),
});

export type ProgressData = z.output<typeof progressSchema>;

const common = {
  id: z.string().optional(),
  tags: optionalTextList,
  note: optionalText,
  progress: z.unknown().optional(),
};

export const vocabCardSchema = z
  .object({
    ...common,
    en: textList,
    /** Darf fehlen, wenn es eine Umschreibung gibt (dann nur „Wort → Umschreibung“) */
    de: optionalTextList.transform((a) => a ?? []),
    enParaphrase: optionalText,
    deParaphrase: optionalText,
  })
  .refine((c) => c.de.length > 0 || !!c.enParaphrase, { path: ['de'], message: 'fehlt (ohne Deutsch braucht die Karte eine Umschreibung „enParaphrase“)' });

export const termCardSchema = z.object({
  ...common,
  term: requiredText,
  explanation: requiredText,
  aliases: optionalTextList,
  /** Falsche, aber plausible Erklärungen für Multiple Choice */
  distractors: optionalTextList,
});

/** Erklärtext in beiden Sprachen */
const biSchema = z.object({ en: requiredText, de: requiredText });
/** Hilfe zu einer Aufgabe: Tipp (ohne Lösung) und Verweis auf eine Regel-Karte */
const help = {
  tip: biSchema.optional(),
  step: z.number().int().min(0).optional(),
};
const stepSchema = z.object({ title: biSchema, text: biSchema, example: optionalText });
const contrastSide = z.object({ sentence: requiredText, mark: textList, why: biSchema });

/** „Satz | Übersetzung“ als String oder Objekt */
const exampleSchema = z.preprocess(
  (v) => {
    if (typeof v !== 'string') return v;
    const [sentence, translation] = v.split('|');
    return { sentence, translation };
  },
  z.object({ sentence: requiredText, translation: optionalText }),
);

const gapSchema = z
  .object({
    sentence: requiredText.refine((s) => /_{2,}/.test(s), 'braucht eine Lücke „___“'),
    answer: textList,
    options: optionalTextList,
    hint: optionalText,
    ...help,
  })
  .transform((g) => {
    // Nur exakt gleiche Optionen entfernen: „monday“ bleibt als falsche Option zu „Monday“ erhalten
    const wrong = g.options?.filter((o) => !g.answer.some((a) => strictSentence(a) === strictSentence(o)));
    return { ...g, options: wrong?.length ? wrong : undefined };
  });

/** Fehler korrigieren / umformen: falscher Satz → richtige Fassung(en) */
const fixSchema = z
  .object({
    wrong: requiredText,
    correct: textList,
    why: optionalText,
    whyDe: optionalText,
    task: optionalText,
    ...help,
  })
  .transform((f) => {
    const correct = f.correct.filter((c) => strictSentence(c) !== strictSentence(f.wrong));
    return { ...f, correct };
  })
  .refine((f) => f.correct.length > 0, 'die richtige Fassung fehlt oder ist gleich dem falschen Satz');

const translateSchema = z.object({
  de: requiredText,
  answer: textList,
  ...help,
});

/** „A oder B?“: genau zwei verschiedene Möglichkeiten, die Lösung ist eine davon */
const choiceSchema = z
  .object({
    sentence: requiredText,
    options: z.tuple([requiredText, requiredText]),
    answer: requiredText,
    why: requiredText,
    reasons: optionalTextList,
    whyDe: optionalText,
    reasonsDe: optionalTextList,
    ...help,
  })
  .refine((c) => strictSentence(c.options[0]) !== strictSentence(c.options[1]), 'die beiden Möglichkeiten sind gleich')
  .refine((c) => c.options.some((o) => strictSentence(o) === strictSentence(c.answer)), 'die Lösung ist keine der beiden Möglichkeiten')
  .transform((c) => {
    // Deutsche Gründe bleiben parallel zu den englischen
    const keep = (c.reasons ?? []).map((r) => r !== c.why);
    return { ...c, reasons: c.reasons?.filter((_, i) => keep[i]), reasonsDe: c.reasonsDe?.filter((_, i) => keep[i] ?? true) };
  });

/** Satz ordnen: mindestens drei Wörter; Alternativen müssen dieselben Wörter haben */
const orderWords = (s: string) => s.trim().split(/\s+/).sort().join(' ');
const orderSchema = z
  .object({ sentence: requiredText, alternatives: optionalTextList, de: optionalText, ...help })
  .refine((o) => o.sentence.trim().split(/\s+/).length >= 3, 'braucht mindestens drei Wörter')
  .transform((o) => ({ ...o, alternatives: o.alternatives?.filter((a) => orderWords(a) === orderWords(o.sentence) && a.trim() !== o.sentence.trim()) }));

const pairSchema = z.object({ front: requiredText, back: requiredText, ...help });
const compareSide = z.object({ label: requiredText, sentence: requiredText, translation: optionalText });
const compareSchema = z.object({ a: compareSide, b: compareSide, difference: requiredText });
const groupSchema = z.object({ title: requiredText, items: textList });

/** Listen, in denen einzelne fehlerhafte Einträge übersprungen werden (statt das ganze Thema zu verwerfen) */
function lenientList<T extends z.ZodType>(item: T) {
  return z
    .array(z.unknown())
    .nullish()
    .transform((list) => {
      const out: z.output<T>[] = [];
      for (const raw of list ?? []) {
        const r = item.safeParse(raw);
        if (r.success) out.push(r.data);
      }
      return out.length ? out : undefined;
    });
}

export const grammarCardSchema = z.object({
  ...common,
  name: requiredText,
  use: requiredText,
  form: requiredText,
  signalWords: optionalTextList,
  examples: lenientList(exampleSchema),
  gaps: lenientList(gapSchema),
  translate: lenientList(translateSchema),
  fixes: lenientList(fixSchema),
  choices: lenientList(choiceSchema),
  order: lenientList(orderSchema),
  pairs: lenientList(pairSchema),
  compare: compareSchema.nullish().transform((v) => v ?? undefined),
  exceptions: optionalTextList,
  groups: lenientList(groupSchema),
  // Lektion in kleinen Schritten (Bibliothek)
  intro: biSchema.optional(),
  build: z.object({ text: biSchema, example: requiredText }).optional(),
  steps: lenientList(stepSchema),
  contrast: z.object({ right: contrastSide, wrong: contrastSide }).optional(),
  summary: lenientList(biSchema),
  strict: z
    .union([z.boolean(), z.literal('true'), z.literal('false')])
    .nullish()
    .transform((v) => (v === true || v === 'true' ? true : undefined)),
});

const deckSchema = z.object({
  name: requiredText.pipe(z.string().max(100, 'ist länger als 100 Zeichen')),
  mode: z.enum(['vocab', 'terms', 'grammar'], { error: 'muss "vocab", "terms" oder "grammar" sein' }),
  /** Sprache bei Vokabeln/Grammatik, z. B. „Englisch“ */
  language: optionalText.pipe(z.string().max(40, 'ist länger als 40 Zeichen').optional()),
  description: optionalText,
  targetDate: z
    .string()
    .nullish()
    .transform((s) => s?.trim() || undefined)
    .refine((s) => s === undefined || isValidDateString(s), 'muss im Format JJJJ-MM-TT sein'),
  newPerDay: z.number().int().min(NEW_PER_DAY_MIN).max(NEW_PER_DAY_MAX).optional(),
});

// ---------- Ergebnis-Typen ----------

/** Felder, die `undefined` sein können, auch wirklich optional machen */
type Optionalize<T> = { [K in keyof T as undefined extends T[K] ? K : never]?: T[K] } & {
  [K in keyof T as undefined extends T[K] ? never : K]: T[K];
};

export type ParsedVocab = Optionalize<Omit<z.output<typeof vocabCardSchema>, 'progress'>> & {
  kind: 'vocab';
  progress?: ProgressData;
};
export type ParsedTerm = Optionalize<Omit<z.output<typeof termCardSchema>, 'progress'>> & {
  kind: 'term';
  progress?: ProgressData;
};
export type ParsedGrammar = Optionalize<Omit<z.output<typeof grammarCardSchema>, 'progress'>> & {
  kind: 'grammar';
  progress?: ProgressData;
};
export type ParsedCard = ParsedVocab | ParsedTerm | ParsedGrammar;

export interface ParsedDeckFile {
  deck: z.output<typeof deckSchema>;
  cards: ParsedCard[];
  /** Karten, die nicht importiert werden können */
  errors: string[];
  /** Hinweise, die den Import nicht verhindern */
  warnings: string[];
  /** Mindestens eine Karte bringt Lernfortschritt mit */
  hasProgress: boolean;
}

export type ParseResult = { ok: true; file: ParsedDeckFile } | { ok: false; error: string };

// ---------- Parser ----------

const FIELD_NAMES: Record<string, string> = {
  en: 'en (Englisch)',
  de: 'de (Deutsch)',
  term: 'term (Begriff)',
  explanation: 'explanation (Erklärung)',
  name: 'name (Name des Themas)',
  use: 'use (Wofür)',
  form: 'form (Bildung)',
};

function describeIssue(raw: unknown, issue: z.core.$ZodIssue, prefix: string): string {
  const path = issue.path.map(String);
  let value: unknown = raw;
  for (const key of path) value = value && typeof value === 'object' ? (value as Record<string, unknown>)[key] : undefined;
  const field = path[0] ? `Feld „${FIELD_NAMES[path[0]] ?? path.join('.')}“` : 'Eintrag';
  if (value === undefined || value === null) return issue.code === 'custom' ? `${prefix}: ${field} ${issue.message}` : `${prefix}: ${field} fehlt`;
  if (issue.code === 'custom' || issue.message.startsWith('ist') || issue.message.startsWith('muss'))
    return `${prefix}: ${field} ${issue.message}`;
  return `${prefix}: ${field} ist ungültig`;
}

const cardLabel = (raw: unknown, index: number): string => {
  const r = (raw ?? {}) as Record<string, unknown>;
  const name = [r.en, r.term, r.name].find((v) => typeof v === 'string' || Array.isArray(v));
  const text = Array.isArray(name) ? name[0] : name;
  const what = r.name !== undefined || r.use !== undefined ? 'Thema' : 'Karte';
  return typeof text === 'string' && text.trim() ? `${what} ${index + 1} („${text.trim().slice(0, 40)}“)` : `${what} ${index + 1}`;
};

/** Liest den Inhalt einer Stapel-Datei. */
export function parseDeckFile(text: string): ParseResult {
  let data: unknown;
  try {
    data = JSON.parse(text.replace(/^﻿/, ''));
  } catch (e) {
    return {
      ok: false,
      error: `Die Datei ist kein gültiges JSON – oft fehlt ein Komma, eine Klammer oder ein Anführungszeichen. (Details: ${e instanceof Error ? e.message : 'Syntaxfehler'})`,
    };
  }
  if (!data || typeof data !== 'object' || Array.isArray(data)) {
    return { ok: false, error: 'Die Datei muss ein JSON-Objekt mit „deck“ und „cards“ (bzw. „topics“) enthalten.' };
  }
  const root = { ...(data as Record<string, unknown>) };
  const warnings: string[] = [];

  if (root.format === 'explain-it-grammar-library') return { ok: false, error: GRAMMAR_IMPORT_REMOVED };
  if (root.format !== undefined && !FORMAT_ALIASES.includes(String(root.format))) {
    return { ok: false, error: `Unbekanntes Format „${String(root.format)}“ – erwartet wird „${FILE_FORMAT}“ oder „${GRAMMAR_FORMAT}“.` };
  }
  // Grammatik: „topics“ statt „cards“, Modus darf fehlen
  const isGrammarFile = root.format === GRAMMAR_FORMAT || (root.cards === undefined && Array.isArray(root.topics));
  if (root.cards === undefined && Array.isArray(root.topics)) root.cards = root.topics;
  if (isGrammarFile && root.deck && typeof root.deck === 'object' && !Array.isArray(root.deck)) {
    root.deck = { mode: 'grammar', ...(root.deck as object) };
  }
  if (root.format === undefined) warnings.push(`Feld „format“ fehlt – Datei wird als „${isGrammarFile ? GRAMMAR_FORMAT : FILE_FORMAT}“ gelesen.`);
  if (typeof root.version === 'number' && root.version > FILE_VERSION) {
    return { ok: false, error: `Die Datei hat Version ${root.version}, diese App kann nur bis Version ${FILE_VERSION} lesen. Bitte App aktualisieren.` };
  }

  const deckResult = deckSchema.safeParse(root.deck);
  if (!deckResult.success) {
    const first = deckResult.error.issues[0]!;
    return { ok: false, error: describeIssue(root.deck, first, 'Stapel').replace('Stapel: Eintrag fehlt', 'Feld „deck“ fehlt') };
  }
  const deck = deckResult.data;
  // Eigene Grammatik gibt es nicht mehr – sie kommt aus der Bibliothek
  if (deck.mode === 'grammar') return { ok: false, error: GRAMMAR_IMPORT_REMOVED };

  if (!Array.isArray(root.cards)) {
    return { ok: false, error: 'Feld „cards“ fehlt oder ist keine Liste.' };
  }

  const cards: ParsedCard[] = [];
  const errors: string[] = [];
  let progressIgnored = 0;
  const schema = deck.mode === 'vocab' ? vocabCardSchema : termCardSchema;
  const kind = deck.mode === 'vocab' ? 'vocab' : 'term';
  const itemLabel = 'Karte';

  root.cards.forEach((raw, i) => {
    if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
      errors.push(`${itemLabel} ${i + 1}: ist kein Objekt`);
      return;
    }
    const r = schema.safeParse(raw);
    if (!r.success) {
      errors.push(describeIssue(raw, r.error.issues[0]!, cardLabel(raw, i)));
      return;
    }
    let progress: ProgressData | undefined;
    if (r.data.progress !== undefined && r.data.progress !== null) {
      const p = progressSchema.safeParse(r.data.progress);
      if (p.success) progress = p.data;
      else progressIgnored++;
    }
    cards.push({ ...r.data, kind, progress } as ParsedCard);
  });

  if (progressIgnored) warnings.push(`Bei ${progressIgnored} Karte(n) war der Lernfortschritt ungültig und wird ignoriert.`);
  if (root.cards.length === 0) warnings.push('Die Datei enthält keine Karten.');

  return { ok: true, file: { deck, cards, errors, warnings, hasProgress: cards.some((c) => c.progress) } };
}

// ---------- Export ----------

const single = (list: string[]): string | string[] => (list.length === 1 ? list[0]! : list);

function exportProgress(p: CardProgress): ProgressData {
  const { cardId: _c, deckId: _d, updatedAt: _u, ...rest } = p;
  return rest;
}

/** Erzeugt den Datei-Inhalt für einen Stapel. */
export function buildDeckFile(
  deck: Deck,
  cards: Card[],
  progressById: ReadonlyMap<string, CardProgress> | null,
  appVersion: string,
  now: Date = new Date(),
): object {
  const grammar = deck.mode === 'grammar';
  const items = cards.map((c) => {
    const progress = progressById?.get(c.id);
    let base: object;
    if (c.kind === 'vocab') {
      base = {
        en: single(c.en),
        ...(c.de.length && { de: single(c.de) }),
        ...(c.enParaphrase && { enParaphrase: c.enParaphrase }),
        ...(c.deParaphrase && { deParaphrase: c.deParaphrase }),
      };
    } else if (c.kind === 'grammar') {
      base = {
        name: c.name,
        use: c.use,
        form: c.form,
        ...(c.signalWords?.length && { signalWords: c.signalWords }),
        ...(c.examples?.length && { examples: c.examples }),
        ...(c.gaps?.length && { gaps: c.gaps.map((g) => ({ ...g, answer: single(g.answer) })) }),
        ...(c.translate?.length && { translate: c.translate.map((t) => ({ ...t, answer: single(t.answer) })) }),
        ...(c.fixes?.length && { fixes: c.fixes.map((f) => ({ ...f, correct: single(f.correct) })) }),
        ...(c.strict && { strict: true }),
      };
    } else {
      base = { term: c.term, explanation: c.explanation, ...(c.aliases?.length && { aliases: c.aliases }),
        ...(c.distractors?.length && { distractors: c.distractors }),
      };
    }
    return {
      id: c.id,
      ...base,
      ...(c.tags?.length && { tags: c.tags }),
      ...(c.note && { note: c.note }),
      ...(progress && { progress: exportProgress(progress) }),
    };
  });
  return {
    format: grammar ? GRAMMAR_FORMAT : FILE_FORMAT,
    version: FILE_VERSION,
    exportedAt: now.toISOString(),
    app: `Explain It ${appVersion}`,
    deck: {
      name: deck.name,
      mode: deck.mode,
      ...(deck.mode !== 'terms' && { language: deck.language || 'Englisch' }),
      ...(deck.description && { description: deck.description }),
      ...(deck.targetDate && { targetDate: deck.targetDate }),
      newPerDay: deck.newPerDay,
    },
    ...(grammar ? { topics: items } : { cards: items }),
  };
}

/** Dateiname aus dem Stapelnamen, z. B. „modul-finance.json“ */
export function exportFileName(deck: Pick<Deck, 'name'>): string {
  const slug = deck.name
    .toLowerCase()
    .replace(/ä/g, 'ae')
    .replace(/ö/g, 'oe')
    .replace(/ü/g, 'ue')
    .replace(/ß/g, 'ss')
    .normalize('NFD')
    .replace(/\p{Diacritic}/gu, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '')
    .slice(0, 60);
  return `${slug || 'stapel'}.json`;
}

export const modeOf = (kind: Card['kind']): Mode => (kind === 'vocab' ? 'vocab' : kind === 'grammar' ? 'grammar' : 'terms');
