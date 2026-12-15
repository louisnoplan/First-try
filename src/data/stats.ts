import { useLiveQuery } from 'dexie-react-hooks';
import { db } from './db';
import { startOfDay } from '@/domain/dates';
import { learningStreak, type LogEntry, type Streak } from '@/domain/stats';
import type { Mode } from '@/domain/types';

/** Lernserie über alle Stapel (nur die Zeitstempel werden gelesen). */
export function useStreak(): Streak | undefined {
  return useLiveQuery(async () => learningStreak((await db.reviewLog.orderBy('at').keys()) as string[], new Date()), []);
}

export type StatsLogEntry = LogEntry & { mode: Mode };

/** Antworten der letzten `days` Tage (inkl. heute). */
export function useRecentLogs(days: number): StatsLogEntry[] | undefined {
  return useLiveQuery(async () => {
    const since = startOfDay(new Date(), -(days - 1)).toISOString();
    const logs = await db.reviewLog.where('at').aboveOrEqual(since).toArray();
    return logs.map((l) => ({ at: l.at, correct: l.correct, graded: l.graded, questionType: l.questionType, mode: l.mode }));
  }, [days]);
}
