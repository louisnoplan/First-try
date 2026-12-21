/**
 * Zentrale Datentypen der App.
 *
 * Alle gespeicherten Entitäten sind sync-fähig aufgebaut:
 * - `id`: UUID v7 (clientseitig erzeugt, global eindeutig, zeitlich sortierbar)
 * - `createdAt` / `updatedAt`: ISO-Zeitstempel (Last-Write-Wins beim späteren Sync)
 * - `deletedAt`: Tombstone statt hartem Löschen
 * - `ownerId`: bleibt leer, bis es Login gibt
 */

export type Mode = 'vocab' | 'terms' | 'grammar';

export const MODE_LABELS: Record<Mode, string> = {
  vocab: 'Vokabeln',
  terms: 'Begriffe',
  grammar: 'Grammatik',
};

/** Modi, die zu einer Sprache gehören */
export const LANGUAGE_MODES = ['vocab', 'grammar'] as const satisfies readonly Mode[];
export type LanguageMode = (typeof LANGUAGE_MODES)[number];
export const isLanguageMode = (m: Mode): m is LanguageMode => m === 'vocab' || m === 'grammar';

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
  /** Sprache (nur Vokabeln und Grammatik), z. B. „Englisch“ */
  language?: string;
  description?: string;
  /** Optionales Zieldatum (z. B. Klausur), Format YYYY-MM-DD */
  targetDate?: string;
  /** Wie viele neue Karten pro Tag eingeführt werden (ohne Zieldatum-Anpassung) */
  newPerDay: number;
  color?: string;
  sortIndex: number;
  /** Grammatik-Bibliothek: Kapitel-id vom Server (nur bei geladenen Kapiteln) */
  libraryId?: string;
  /** Version des geladenen Kapitels (neuere Server-Version ⇒ „Aktualisieren“) */
  libraryVersion?: number;
  /** Bereich und Reihenfolge im Katalog (für die Liste auch offline) */
  librarySection?: 'course' | 'extra';
  libraryOrder?: number;
}

export interface VocabCard extends SyncMeta {
  kind: 'vocab';
  deckId: string;
  /**
   * Fremdsprache (Feldname historisch „en“; bei anderen Sprachen als Englisch steht hier z. B. Französisch).
   * ≥ 1 Eintrag; [0] ist die Hauptform, weitere Einträge sind akzeptierte Alternativen
   */
  en: string[];
  /**
   * Deutsche Übersetzung(en); [0] ist die Hauptform. Darf leer sein, wenn es eine
   * Umschreibung gibt – dann wird nur „Wort → Umschreibung“ abgefragt.
   */
  de: string[];
  /** Paraphrase in der Fremdsprache – wird (falls vorhanden) mit abgefragt */
  enParaphrase?: string;
  /** Deutsche Paraphrase – wird vorerst nicht abgefragt */
  deParaphrase?: string;
  tags?: string[];
  note?: string;
  /** Feste id der Karte in einem Vokabel-Paket der Bibliothek (schreibgeschützt) */
  libraryCardId?: string;
  /** Reihenfolge im Paket */
  libraryOrder?: number;
  /** In der aktuellen Paket-Version weggefallen */
  obsolete?: boolean;
}

export interface TermCard extends SyncMeta {
  kind: 'term';
  deckId: string;
  term: string;
  explanation: string;
  aliases?: string[];
  /** Falsche, aber plausible Erklärungen für Multiple Choice (typische Verwechslungen) */
  distractors?: string[];
  tags?: string[];
  note?: string;
}

/** Text in beiden Sprachen (Erklärungen: Englisch, umschaltbar auf Deutsch) */
export interface Bi {
  en: string;
  de: string;
}

/** Hilfe zu einer Aufgabe (Bibliothek): Tipp ohne Lösung, dann die passende Regel-Karte */
export interface TaskHelp {
  /** Tipp, verrät die Lösung nicht */
  tip?: Bi;
  /** Index der Regel-Karte in `steps` (fehlt ⇒ die Bildungs-Karte) */
  step?: number;
}

/** Eine kleine Regel-Karte („Erklärung“ in der Lektion) */
export interface GrammarStep {
  title: Bi;
  text: Bi;
  /** Mini-Beispiel (Englisch) */
  example?: string;
}

/** Richtiger und typisch falscher Satz mit markierter Stelle */
export interface GrammarContrastSide {
  sentence: string;
  /** Stellen im Satz, die hervorgehoben werden */
  mark: string[];
  why: Bi;
}

export interface GrammarExample {
  sentence: string;
  translation?: string;
}

export interface GrammarGap extends TaskHelp {
  /** Satz mit Lücke „___“ */
  sentence: string;
  /** Richtige Lösung(en); [0] ist die Hauptform */
  answer: string[];
  /** Falsche Auswahlmöglichkeiten für Multiple Choice (optional) */
  options?: string[];
  /** Hinweis, z. B. Grundform „(play)“ – optional */
  hint?: string;
}

/** Fehler korrigieren bzw. Satz umformen */
export interface GrammarFix extends TaskHelp {
  /** Falscher Satz (bzw. Ausgangssatz bei einer Umform-Aufgabe) */
  wrong: string;
  /** Richtige Fassung(en); [0] ist die Hauptform */
  correct: string[];
  /** Kurze Begründung, wird nach der Antwort gezeigt */
  why?: string;
  /** Anweisung zum Umformen, z. B. „Rewrite with a possessive“ – ohne: Fehler korrigieren */
  task?: string;
  /** Begründung auf Deutsch */
  whyDe?: string;
}

export interface GrammarTranslation extends TaskHelp {
  /** Deutscher Satz */
  de: string;
  /** Richtige Übersetzung(en) */
  answer: string[];
}

/** „A oder B?“ mit Begründung (vor allem bei learnType „compare“) */
export interface GrammarChoice extends TaskHelp {
  /** Satz, meist mit Lücke „___“ */
  sentence: string;
  /** Genau zwei Möglichkeiten */
  options: [string, string];
  /** Die richtige der beiden */
  answer: string;
  /** Begründung (richtig) */
  why: string;
  /** Falsche Begründungen für die zweite Auswahl „Warum?“ (optional) */
  reasons?: string[];
  /** Begründungen auf Deutsch (gleiche Reihenfolge) */
  whyDe?: string;
  reasonsDe?: string[];
}

/** Satz ordnen: Wörter werden gemischt, man tippt sie in die richtige Reihenfolge */
export interface GrammarOrder extends TaskHelp {
  /** Richtiger Satz; die Wörter entstehen durch Trennen an Leerzeichen */
  sentence: string;
  /** Weitere richtige Reihenfolgen (gleiche Wörter) */
  alternatives?: string[];
  /** Deutsche Bedeutung als Hilfe (optional) */
  de?: string;
}

/** Karteikarte bei learnType „memo“ (z. B. Verb → Präposition) */
export interface GrammarPair extends TaskHelp {
  front: string;
  back: string;
}

/** Zwei Sätze nebeneinander (learnType „compare“) */
export interface GrammarCompare {
  a: { label: string; sentence: string; translation?: string };
  b: { label: string; sentence: string; translation?: string };
  /** Der Unterschied in einem Satz */
  difference: string;
}

/** Kleine Gruppe zum Auswendiglernen (learnType „memo“) */
export interface GrammarGroup {
  title: string;
  items: string[];
}

/** Grammatik-Thema, z. B. „Simple Present“ */
export interface GrammarCard extends SyncMeta {
  kind: 'grammar';
  deckId: string;
  name: string;
  /** Wofür benutzt man es? */
  use: string;
  /** Wie wird es gebildet? */
  form: string;
  signalWords?: string[];
  examples?: GrammarExample[];
  gaps?: GrammarGap[];
  translate?: GrammarTranslation[];
  fixes?: GrammarFix[];
  /** Geführter Ablauf (Bibliothek, alle optional): A oder B, Satz ordnen, Karteikarten, Vergleich, Ausnahmen, Gruppen */
  choices?: GrammarChoice[];
  order?: GrammarOrder[];
  pairs?: GrammarPair[];
  compare?: GrammarCompare;
  exceptions?: string[];
  groups?: GrammarGroup[];
  /** Strenge Prüfung: Groß-/Kleinschreibung und Satzzeichen zählen (Kommas, Großschreibung, Zahlen) */
  strict?: boolean;
  tags?: string[];
  note?: string;
  /** Grammatik-Bibliothek: feste Themen-id (Fortschritt bleibt bei Updates erhalten) */
  libraryTopicId?: string;
  /** Reihenfolge im Kapitel */
  libraryOrder?: number;
  /** Thema ist in der neuen Kapitel-Version weggefallen (bleibt mit Lernstand, bis man es löscht) */
  obsolete?: boolean;
  /** Art des Lernablaufs (fehlt bei alten Themen ⇒ „form“) */
  learnType?: LearnType;
  // Lektion in kleinen Schritten (Bibliothek)
  /** Worum geht's: 1–2 Sätze */
  intro?: Bi;
  /** Bildung (bzw. die Regel / das Muster) in 2–3 Zeilen mit Mini-Beispiel */
  build?: { text: Bi; example: string };
  /** Erklärung: 2–4 kleine Karten, je ein Gedanke */
  steps?: GrammarStep[];
  /** Beispiel richtig/falsch */
  contrast?: { right: GrammarContrastSide; wrong: GrammarContrastSide };
  /** Abschluss: genau 3 Stichpunkte */
  summary?: Bi[];
}

/** Geführter Lernablauf je Thema: Zeitform bilden, zwei Formen vergleichen, Regel anwenden, auswendig lernen */
export type LearnType = 'form' | 'compare' | 'rule' | 'memo';
export const LEARN_TYPES = ['form', 'compare', 'rule', 'memo'] as const satisfies readonly LearnType[];

export type Card = VocabCard | TermCard | GrammarCard;

export type Stage = 'new' | 'mc' | 'write' | 'review';

/** Bei Vokabeln steht „en“ für die Fremdsprache des Stapels. */
/** en→para: Wort in der Fremdsprache gezeigt ⇒ Umschreibung in der Fremdsprache */
export type Direction = 'de→en' | 'en→de' | 'en→para' | 'term→expl' | 'grammar';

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

/** intro = Grammatik „Kennenlernen“ (erste Begegnung, ohne Bewertung) */
export type QuestionType = 'flip' | 'mc' | 'write' | 'intro';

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
