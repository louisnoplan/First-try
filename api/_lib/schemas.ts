/**
 * Anfrage- und Antwortformate der KI-Endpunkte. Wird auch vom Frontend
 * (nur als Typen) genutzt – daher hier nur zod, keine Server-Abhängigkeiten.
 */
import { z } from 'zod';

const text = (max: number) => z.string().trim().min(1).max(max);
const words = z.array(text(200)).min(1).max(20);

export const vocabGradeRequestSchema = z
  .object({
    direction: z.enum(['de→en', 'en→de']),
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

export interface TermGradeResponse {
  /** 0–10 */
  score: number;
  feedback: string;
  /** Wichtige Punkte, die fehlen */
  missing: string[];
  /** Falsche oder ungenaue Aussagen */
  wrong: string[];
}

export type ApiErrorCode = 'unauthorized' | 'rate_limited' | 'bad_request' | 'refused' | 'upstream' | 'not_configured';

export interface ApiErrorBody {
  error: ApiErrorCode;
  message: string;
}
