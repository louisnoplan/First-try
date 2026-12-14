/**
 * Zentrale Datentypen der App.
 *
 * Alle gespeicherten Entitäten sind sync-fähig aufgebaut:
 * - `id`: UUID v7 (clientseitig erzeugt, global eindeutig, zeitlich sortierbar)
 * - `createdAt` / `updatedAt`: ISO-Zeitstempel (Last-Write-Wins beim späteren Sync)
 * - `deletedAt`: Tombstone statt hartem Löschen
 * - `ownerId`: bleibt leer, bis es Login gibt
 */

export type Mode = 'vocab' | 'terms';

export const MODE_LABELS: Record<Mode, string> = {
  vocab: 'Vokabeln',
  terms: 'Begriffe',
};

export interface SyncMeta {
  id: string;
  createdAt: string;
  updatedAt: string;
  deletedAt?: string;
  ownerId?: string;
}

export interface Deck extends SyncMeta {
  mode: Mode;
  name: string;
  description?: string;
  /** Optionales Zieldatum (z. B. Klausur), Format YYYY-MM-DD */
  targetDate?: string;
  /** Wie viele neue Karten pro Tag eingeführt werden (ohne Zieldatum-Anpassung) */
  newPerDay: number;
  color?: string;
  sortIndex: number;
}

export interface VocabCard extends SyncMeta {
  kind: 'vocab';
  deckId: string;
  /** ≥ 1 Eintrag; [0] ist die Hauptform, weitere Einträge sind akzeptierte Alternativen */
  en: string[];
  /** ≥ 1 Eintrag; [0] ist die Hauptform, weitere Einträge sind akzeptierte Alternativen */
  de: string[];
  /** Englische Paraphrase – wird (falls vorhanden) mit abgefragt */
  enParaphrase?: string;
  /** Deutsche Paraphrase – wird vorerst nicht abgefragt */
  deParaphrase?: string;
  tags?: string[];
  note?: string;
}

export interface TermCard extends SyncMeta {
  kind: 'term';
  deckId: string;
  term: string;
  explanation: string;
  aliases?: string[];
  tags?: string[];
  note?: string;
}

export type Card = VocabCard | TermCard;

export type Stage = 'new' | 'mc' | 'write' | 'review';

export type Direction = 'de→en' | 'en→de' | 'term→expl';

/** Lernstand einer Karte (1:1 zu Card, getrennt gespeichert). */
export interface CardProgress {
  cardId: string;
  deckId: string;
  stage: Stage;
  /** Richtige MC-Antworten in Folge */
  mcStreak: number;
  /** Richtige Schreib-Antworten in der Stufe „Schreiben“ */
  writeCorrect: number;
  /** Falsche Schreib-Antworten in Folge (2 ⇒ zurück zu MC) */
  writeWrongStreak: number;
  /** Zähler für die Abfragerichtung (Vokabeln: DE→EN, DE→EN, EN→DE, …) */
  askCount: number;
  // Spaced Repetition
  ease: number;
  intervalDays: number;
  reps: number;
  lapses: number;
  /** Fehlversuche (Score < 3) in Folge in der Review-Phase */
  reviewFailStreak: number;
  dueAt: string;
  lastReviewedAt?: string;
  lastScore?: number;
  updatedAt: string;
}

export type QuestionType = 'flip' | 'mc' | 'write';

/** Append-only Protokoll jeder Antwort – Basis für Statistik und späteren Sync. */
export interface ReviewLog {
  id: string;
  cardId: string;
  deckId: string;
  mode: Mode;
  at: string;
  stage: Stage;
  questionType: QuestionType;
  direction?: Direction;
  /** Normalisierter Score 0–10 */
  score: number;
  correct: boolean;
  durationMs: number;
  graded: 'local' | 'ai' | 'pending';
}

/** Offline gegebene Antworten, die noch eine KI-Bewertung brauchen. */
export interface PendingGrading {
  id: string;
  cardId: string;
  reviewLogId: string;
  payload: unknown;
  createdAt: string;
  attempts: number;
}

export interface SettingEntry {
  key: string;
  value: unknown;
}

export interface ChatThread {
  id: string;
  title: string;
  deckId?: string;
  createdAt: string;
  updatedAt: string;
}

export interface ChatMessage {
  id: string;
  threadId: string;
  role: 'user' | 'assistant';
  content: string;
  createdAt: string;
}
