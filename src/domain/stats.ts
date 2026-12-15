/**
 * Statistik (Plan Schritt 9). Reine Funktionen über das Lernprotokoll.
 * Durchblättern wird nicht protokolliert; Antworten mit offener KI-Bewertung
 * zählen für die Lernserie, aber nicht für Trefferquoten.
 */
import { startOfDay, toLocalDateString } from './dates';
import type { ReviewLog } from './types';

export type LogEntry = Pick<ReviewLog, 'at' | 'correct' | 'graded'> & Partial<Pick<ReviewLog, 'questionType'>>;

export interface DayCount {
  /** YYYY-MM-DD (lokal) */
  date: string;
  answered: number;
  correct: number;
}

/** Antworten pro Kalendertag für die letzten `days` Tage (ältester zuerst, heute zuletzt). */
export function dailyCounts(logs: LogEntry[], days: number, today: Date): DayCount[] {
  const out: DayCount[] = [];
  const index = new Map<string, DayCount>();
  for (let i = days - 1; i >= 0; i--) {
    const d: DayCount = { date: toLocalDateString(startOfDay(today, -i)), answered: 0, correct: 0 };
    out.push(d);
    index.set(d.date, d);
  }
  for (const l of logs) {
    const d = index.get(toLocalDateString(new Date(l.at)));
    if (!d) continue;
    d.answered++;
    if (l.graded !== 'pending' && l.questionType !== 'intro' && l.correct) d.correct++;
  }
  return out;
}

export interface Streak {
  /** Tage in Folge bis heute – oder bis gestern, solange heute noch nicht gelernt wurde */
  current: number;
  longest: number;
  studiedToday: boolean;
}

/** Lernserie aus den Zeitpunkten aller Antworten. */
export function learningStreak(timestamps: Iterable<string>, today: Date): Streak {
  const days = new Set<string>();
  for (const t of timestamps) days.add(toLocalDateString(new Date(t)));
  const studiedToday = days.has(toLocalDateString(today));
  let current = 0;
  for (let i = studiedToday ? 0 : 1; days.has(toLocalDateString(startOfDay(today, -i))); i++) current++;

  const sorted = [...days].sort();
  let longest = 0;
  let run = 0;
  let prev: string | undefined;
  for (const d of sorted) {
    run = prev && toLocalDateString(startOfDay(new Date(`${prev}T12:00:00`), 1)) === d ? run + 1 : 1;
    longest = Math.max(longest, run);
    prev = d;
  }
  return { current, longest: Math.max(longest, current), studiedToday };
}

/** Trefferquote 0–1 (null ohne bewertete Antworten). Kennenlernen (Grammatik) zählt nicht. */
export function accuracy(logs: LogEntry[]): number | null {
  const graded = logs.filter((l) => l.graded !== 'pending' && l.questionType !== 'intro');
  return graded.length ? graded.filter((l) => l.correct).length / graded.length : null;
}
