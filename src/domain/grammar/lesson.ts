import type { Card, CardProgress, GrammarCard, LearnType } from '../types';
import type { McQuestion, McVariant } from '../questions/mc';
import { buildGrammarMc, grammarMcVariants } from '../questions/grammarMc';
import { applyAnswer, type AnswerContext, type ProgressEvent } from '../srs/answer';
import { clampDueToTarget } from '../srs/target';
import { startOfDay } from '../dates';
import { taskKey, type GrammarTask } from './tasks';
import { isGuided, writeTask } from './flow';
import { shuffle, type Rng } from '@/lib/random';

/**
 * Lektion in kleinen Schritten (Grammatik-Bibliothek, Themen mit `learnType`):
 *
 *   Lektion (einmal): Worum geht's → Bildung → Erklärung → Beispiele → Multiple Choice → 2 eigene Sätze → Abschluss
 *   Auffrischen (nach 2, 3, 7, 14 … Tagen): nur eigene Sätze (3 Aufgaben)
 *
 * Ist eine Auffrischung zweimal in Folge nicht bestanden, kommt wieder eine (kurze) Lektion.
 * Hilfe beim Schreiben: mit Tipp zählt eine richtige Antwort schwächer, mit Regel-Karte als nicht bestanden.
 */

export const LESSON = {
  /** Multiple-Choice-Aufgaben in einer Lektion */
  mc: 5,
  /** Eigene Sätze am Ende der Lektion */
  lessonWrites: 2,
  /** Eigene Sätze beim Auffrischen */
  refreshWrites: 3,
  /** Erste Auffrischung nach so vielen Tagen (nach einer Lektion ohne Fehler) */
  firstInterval: 2,
} as const;

/** 0 = ohne Hilfe, 1 = Tipp angesehen, 2 = Regel-Karte angesehen */
export type HelpLevel = 0 | 1 | 2;

export interface TaskResult {
  type: 'mc' | 'write';
  correct: boolean;
  help: HelpLevel;
  /** Score 0–10 der Antwort */
  score: number;
}

export type LessonKind = 'lesson' | 'refresh';

export const isLessonTopic = (card: Card): card is GrammarCard & { learnType: LearnType } => card.kind === 'grammar' && isGuided(card);

/** Lektion oder Auffrischen? */
export const lessonKind = (p: CardProgress): LessonKind => (p.stage === 'review' ? 'refresh' : 'lesson');

/** Volle Lektion mit Erklär-Bildschirmen – sonst (nach zwei nicht bestandenen Auffrischungen) die kurze. */
export const fullLesson = (p: CardProgress): boolean => p.stage !== 'review' && p.lapses === 0;

/** Zählt eine Schreib-Antwort als bestanden? (Mit Regel-Karte: nein) */
export const writePassed = (r: TaskResult): boolean => r.type === 'write' && r.correct && r.help < 2;

/** Multiple-Choice-Varianten, die zu einer Aufgabe des Themas gehören (mit Tipp) */
const LESSON_VARIANTS: McVariant[] = ['grammar-choice', 'grammar-gap', 'grammar-find-error', 'grammar-fix', 'grammar-pair'];
const PREFERRED: Record<NonNullable<GrammarCard['learnType']>, McVariant[]> = {
  form: ['grammar-gap', 'grammar-fix'],
  compare: ['grammar-choice', 'grammar-gap'],
  rule: ['grammar-find-error', 'grammar-fix'],
  memo: ['grammar-pair', 'grammar-gap'],
};

/** Multiple Choice der Lektion: bis zu `n` verschiedene Aufgaben, bevorzugt passend zum Lerntyp. */
export function lessonMcQuestions(card: GrammarCard, pool: readonly Card[], rng: Rng, opts: { n?: number; de?: boolean } = {}): McQuestion[] {
  const n = opts.n ?? LESSON.mc;
  const available = grammarMcVariants(card, pool).filter((v) => LESSON_VARIANTS.includes(v));
  const preferred = (card.learnType ? PREFERRED[card.learnType] : []).filter((v) => available.includes(v));
  const order = [...preferred, ...preferred, ...shuffle(available.filter((v) => !preferred.includes(v)), rng)];
  const out: McQuestion[] = [];
  const seen = new Set<string>();
  for (let round = 0; round < 6 && out.length < n; round++) {
    for (const variant of order) {
      if (out.length >= n) break;
      const q = buildGrammarMc({ card, variant, primary: pool, rng, de: opts.de });
      const key = q.prompt + '|' + q.options.map((o) => o.text).sort().join('|');
      if (seen.has(key) || q.options.length < 2) continue;
      seen.add(key);
      out.push(q);
    }
  }
  return shuffle(out, rng);
}

/** Eigene Sätze: in der Lektion 2 (leicht → übersetzen), beim Auffrischen 3 (wie im Schreib-Plan). */
export function lessonWriteTasks(card: GrammarCard, kind: LessonKind, rng: Rng): GrammarTask[] {
  const steps = kind === 'lesson' ? [0, 2] : [0, 1, 2];
  const out: GrammarTask[] = [];
  const used = new Set<string>();
  for (const step of steps) {
    // Bis zu 5 Versuche, eine noch nicht gestellte Aufgabe zu finden
    let task = writeTask(card, step, rng);
    for (let i = 0; i < 5 && used.has(taskKey(task)); i++) task = writeTask(card, step, rng, taskKey(task));
    if (used.has(taskKey(task))) continue;
    used.add(taskKey(task));
    out.push(task);
  }
  return out;
}

export interface LessonOutcome {
  progress: CardProgress;
  /** Bestanden? (Lektion: immer; Auffrischen: höchstens eine Aufgabe nicht bestanden) */
  passed: boolean;
  events: ProgressEvent[];
}

/**
 * Wendet das Ergebnis einer Lektion bzw. Auffrischung an (reine Funktion).
 * - Lektion → Wiederholung; nächste Auffrischung nach 2 Tagen (1 Tag, wenn ein eigener Satz nicht bestanden war)
 * - Auffrischen: alles ohne Hilfe richtig ⇒ Abstand wächst stark; bestanden mit Tipp oder einem Fehler ⇒ schwächer;
 *   nicht bestanden ⇒ morgen wieder; 2× in Folge nicht bestanden ⇒ wieder eine Lektion
 */
export function applyLesson(progress: CardProgress, kind: LessonKind, results: readonly TaskResult[], ctx: AnswerContext): LessonOutcome {
  const writes = results.filter((r) => r.type === 'write');
  const passedWrites = writes.filter(writePassed).length;
  const nowIso = ctx.now.toISOString();
  const base: CardProgress = { ...progress, askCount: progress.askCount + results.length, lastReviewedAt: nowIso, updatedAt: nowIso };
  if (writes.length) base.lastScore = writes[writes.length - 1]!.score;

  if (kind === 'lesson') {
    const events: ProgressEvent[] = progress.stage === 'new' ? ['started', 'to-review'] : ['to-review'];
    const interval = writes.length > 0 && passedWrites === writes.length ? LESSON.firstInterval : 1;
    const dueAt = clampDueToTarget(startOfDay(ctx.now, interval), ctx.targetDate, ctx.now);
    return {
      passed: true,
      events,
      progress: {
        ...base,
        stage: 'review',
        mcStreak: 0,
        writeCorrect: 0,
        writeWrongStreak: 0,
        reps: 0,
        reviewFailStreak: 0,
        intervalDays: interval,
        dueAt: dueAt.toISOString(),
      },
    };
  }

  const passed = writes.length > 0 && passedWrites >= writes.length - 1;
  const clean = writes.length > 0 && writes.every((r) => r.correct && r.help === 0 && r.score >= 10);
  const score = !passed ? 2 : clean ? 10 : 8;
  const outcome = applyAnswer({ ...base, stage: 'review' }, { questionType: 'write', score }, ctx);
  const p = { ...outcome.progress, askCount: base.askCount };
  // Zwei nicht bestandene Auffrischungen in Folge ⇒ wieder eine (kurze) Lektion
  if (p.stage !== 'review') {
    return { passed, events: ['back-to-mc'], progress: { ...p, stage: 'mc', mcStreak: 0, writeCorrect: 0, writeWrongStreak: 0, dueAt: nowIso } };
  }
  return { passed, events: outcome.events, progress: p };
}

/** Beschriftung für den Abschluss-Bildschirm: wann kommt das Thema wieder? */
export function nextRefreshLabel(progress: CardProgress, now: Date): string {
  if (progress.stage !== 'review') return 'Beim nächsten Mal wiederholst du die Lektion.';
  const days = Math.round((startOfDay(new Date(progress.dueAt)).getTime() - startOfDay(now).getTime()) / 86_400_000);
  if (days <= 0) return 'Auffrischen: heute nochmal';
  if (days === 1) return 'Auffrischen: morgen';
  return `Auffrischen in ${days} Tagen`;
}
