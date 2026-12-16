/**
 * Anfrage- und Antwortformate der KI-Endpunkte. Wird auch vom Frontend
 * (nur als Typen) genutzt – daher hier nur zod, keine Server-Abhängigkeiten.
 */
import { z } from 'zod';

const text = (max: number) => z.string().trim().min(1).max(max);
const words = z.array(text(200)).min(1).max(20);
/** Englischer Name der Fremdsprache, z. B. „French“ (Standard: English) */
const language = z.string().trim().min(1).max(40).optional();

export const vocabGradeRequestSchema = z
  .object({
    /** en→para: Wort in der Fremdsprache gezeigt, nur die Umschreibung wird bewertet */
    direction: z.enum(['de→en', 'en→de', 'en→para']),
    /** Fremdsprache des Stapels; „en“ in direction steht für sie */
    language,
    /** Gezeigtes Wort (alle Formen der Fragenseite) */
    prompt: words,
    /** Hinterlegte richtige Übersetzungen */
    accepted: words,
    /** Getippte Übersetzung – nur wenn sie lokal nicht als richtig erkannt wurde */
    answer: text(200).optional(),
    referenceParaphrase: text(1000).optional(),
    paraphrase: text(1500).optional(),
  })
  .refine((r) => r.answer !== undefined || (r.paraphrase !== undefined && r.referenceParaphrase !== undefined), {
    message: 'Nichts zu bewerten',
  })
  .refine((r) => r.direction !== 'en→para' || (r.answer === undefined && r.paraphrase !== undefined && r.referenceParaphrase !== undefined), {
    message: 'Bei „Wort → Umschreibung“ wird nur die Umschreibung bewertet',
  });
export type VocabGradeRequest = z.infer<typeof vocabGradeRequestSchema>;

export interface VocabGradeResponse {
  /** null, wenn die Übersetzung nicht geprüft werden sollte */
  translation: {
    /** Sinngemäß richtig UND richtig geschrieben */
    correct: boolean;
    /** Sinngemäß richtig (evtl. falsch geschrieben) */
    meaningCorrect: boolean;
    /** Richtige Schreibweise des gemeinten Worts, falls nur die Schreibung falsch ist */
    correction: string | null;
  } | null;
  /** 0–10; null, wenn keine Paraphrase bewertet wurde */
  paraphraseScore: number | null;
  /** Kurzes Feedback auf Deutsch */
  feedback: string;
}

export const termGradeRequestSchema = z.object({
  term: text(300),
  aliases: z.array(text(200)).max(10).optional(),
  reference: text(4000),
  answer: text(4000),
});
export type TermGradeRequest = z.infer<typeof termGradeRequestSchema>;

/** Grammatik: deutscher Satz → Übersetzung in der Fremdsprache mit der geübten Regel */
export const grammarGradeRequestSchema = z.object({
  language,
  /** Name der Regel, z. B. „Present Perfect“ */
  topic: text(200),
  use: text(2000),
  form: text(2000),
  /** Deutscher Satz */
  prompt: text(1000),
  /** Hinterlegte richtige Übersetzung(en) */
  reference: z.array(text(1000)).min(1).max(10),
  answer: text(1000),
  /** Strenges Thema (Kommas, Großschreibung, Zahlen): Zeichensetzung zählt zur Regel */
  strict: z.boolean().optional(),
});
export type GrammarGradeRequest = z.infer<typeof grammarGradeRequestSchema>;

export interface GrammarGradeResponse {
  /** 0–10 */
  score: number;
  /** Wurde die geübte Regel richtig angewendet? */
  ruleCorrect: boolean;
  /** Verbesserte Fassung der Antwort (null, wenn sie schon stimmt) */
  correction: string | null;
  feedback: string;
}

export interface TermGradeResponse {
  /** 0–10 */
  score: number;
  feedback: string;
  /** Wichtige Punkte, die fehlen */
  missing: string[];
  /** Falsche oder ungenaue Aussagen */
  wrong: string[];
}

// ─── Assistent: Vorschläge im Kartenformular ───────────────────────────────

const optionalWords = z.array(z.string().trim().max(200)).max(20).transform((l) => l.filter(Boolean));

export const suggestRequestSchema = z.discriminatedUnion('mode', [
  z
    .object({
      mode: z.literal('vocab'),
      language,
      en: optionalWords,
      de: optionalWords,
      enParaphrase: z.string().trim().max(1000).optional(),
      deParaphrase: z.string().trim().max(1000).optional(),
    })
    .refine((r) => r.en.length > 0 || r.de.length > 0, { message: 'Englisch oder Deutsch angeben' }),
  z.object({
    mode: z.literal('term'),
    term: text(300),
    explanation: z.string().trim().max(4000).optional(),
    aliases: optionalWords.optional(),
  }),
]);
export type SuggestRequest = z.infer<typeof suggestRequestSchema>;

/** Vorschläge – der Client übernimmt sie nur in leere Felder. */
export interface VocabSuggestion {
  mode: 'vocab';
  en: string[];
  de: string[];
  enParaphrase: string;
  deParaphrase: string;
}
export interface TermSuggestion {
  mode: 'term';
  explanation: string;
  aliases: string[];
}
export type SuggestResponse = VocabSuggestion | TermSuggestion;

// ─── Assistent: Karten aus Datei/Text ──────────────────────────────────────

/** Vercel nimmt höchstens ~4,5 MB pro Anfrage an. */
export const MAX_FILE_REQUEST_BYTES = 4_400_000;
export const MAX_SOURCE_TEXT_CHARS = 200_000;

export const FILE_MEDIA_TYPES = ['application/pdf', 'image/jpeg', 'image/png', 'image/webp', 'image/gif'] as const;

export const cardsFromSourceRequestSchema = z
  .object({
    mode: z.enum(['vocab', 'term', 'grammar']),
    /** Fremdsprache (Vokabeln/Grammatik) */
    language,
    /** Datei als Base64 (PDF ohne Textebene oder Bild) */
    file: z
      .object({
        mediaType: z.enum(FILE_MEDIA_TYPES),
        data: z.string().min(1).max(MAX_FILE_REQUEST_BYTES).regex(/^[A-Za-z0-9+/=]+$/),
        name: z.string().max(200).optional(),
      })
      .optional(),
    /** Bereits extrahierter Text (z. B. aus einem PDF) oder eingefügter Text */
    text: z.string().trim().min(1).max(MAX_SOURCE_TEXT_CHARS).optional(),
    /** Optionaler Hinweis, z. B. „nur Kapitel 3“ */
    focus: z.string().trim().max(500).optional(),
    maxCards: z.number().int().min(1).max(60),
    /** Karten, die es im Zielstapel schon gibt (nur die Vorderseite) */
    existing: z.array(z.string().max(200)).max(400).optional(),
  })
  .refine((r) => r.file !== undefined || r.text !== undefined, { message: 'Datei oder Text angeben' });
export type CardsFromSourceRequest = z.infer<typeof cardsFromSourceRequestSchema>;

export interface GeneratedGrammar {
  kind: 'grammar';
  name: string;
  use: string;
  form: string;
  signalWords?: string[];
  examples?: { sentence: string; translation?: string }[];
  gaps?: { sentence: string; answer: string[]; options?: string[]; hint?: string }[];
  translate?: { de: string; answer: string[] }[];
}

export type GeneratedCard =
  | { kind: 'vocab'; en: string[]; de: string[]; enParaphrase?: string; deParaphrase?: string }
  | { kind: 'term'; term: string; explanation: string; aliases?: string[] }
  | GeneratedGrammar;

export interface CardsFromSourceResponse {
  cards: GeneratedCard[];
  /** Kurzer Hinweis der KI auf Deutsch (z. B. „Kaum Fachbegriffe gefunden“) */
  note: string;
}

// ─── Erinnerungen (Web Push) ───────────────────────────────────────────────

const pushEndpoint = z
  .string()
  .max(1000)
  .refine((u) => {
    try {
      return new URL(u).protocol === 'https:';
    } catch {
      return false;
    }
  }, 'Ungültiger Push-Endpunkt');

const reminderTime = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/);
const localDate = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);

export const deviceStateSchema = z.object({
  studiedOn: localDate.optional(),
  streak: z.number().int().min(0).max(100_000).optional(),
  due: z.number().int().min(0).max(1_000_000).optional(),
});
export type DeviceStateInput = z.infer<typeof deviceStateSchema>;

export const reminderSubscribeSchema = z.object({
  subscription: z.object({
    endpoint: pushEndpoint,
    keys: z.object({ p256dh: z.string().min(1).max(200), auth: z.string().min(1).max(100) }),
  }),
  time: reminderTime,
  timeZone: z.string().min(1).max(64),
  state: deviceStateSchema.optional(),
});
export type ReminderSubscribeRequest = z.infer<typeof reminderSubscribeSchema>;

export const reminderUpdateSchema = z.object({
  endpoint: pushEndpoint,
  time: reminderTime.optional(),
  timeZone: z.string().min(1).max(64).optional(),
  state: deviceStateSchema.optional(),
});
export type ReminderUpdateRequest = z.infer<typeof reminderUpdateSchema>;

export const reminderEndpointSchema = z.object({ endpoint: pushEndpoint });

export type ApiErrorCode = 'unauthorized' | 'forbidden' | 'rate_limited' | 'bad_request' | 'refused' | 'upstream' | 'not_configured';

export interface ApiErrorBody {
  error: ApiErrorCode;
  message: string;
}
