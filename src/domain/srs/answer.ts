import { SRS } from './config';
import { clampDueToTarget, maxIntervalForTarget } from './target';
import { startOfDay } from '../dates';
import type { Card, CardProgress, QuestionType, Stage } from '../types';
import type { Rng } from '@/lib/random';

export interface AnswerInput {
  questionType: QuestionType;
  /** Normalisierter Score 0–10 (siehe scoring.ts) */
  score: number;
}

export interface AnswerContext {
  now: Date;
  /** Zieldatum des Stapels (JJJJ-MM-TT), falls gesetzt */
  targetDate?: string;
  rng?: Rng;
  /** Kürzere Abstände (Grammatik-Lerntyp „memo“) */
  shortIntervals?: boolean;
}

export type ProgressEvent =
  | 'started' // neue Karte zum ersten Mal beantwortet
  | 'to-write' // MC → Schreiben
  | 'to-review' // Schreiben → Spaced Repetition
  | 'back-to-mc' // Schreiben → MC
  | 'back-to-write'; // Wiederholung → Schreiben

export interface AnswerOutcome {
  progress: CardProgress;
  /** Als richtig gewertet? */
  correct: boolean;
  /** In derselben Lernrunde nochmal abfragen */
  requeue: boolean;
  events: ProgressEvent[];
}

const clampEase = (e: number) => Math.min(SRS.maxEase, Math.max(SRS.minEase, Math.round(e * 100) / 100));

/** Neues Intervall (Tage) nach einer guten Wiederholung (Score ≥ 8). */
function nextGoodInterval(reps: number, prevInterval: number, ease: number, short = false): number {
  const ladder = (short ? SRS.memoLadder : SRS.ladder) as readonly number[];
  if (reps <= ladder.length) return ladder[reps - 1]!;
  const growth = short ? Math.min(ease, SRS.memoMaxGrowth) : ease;
  return Math.max(prevInterval + 1, Math.round(prevInterval * growth));
}

function withFuzz(days: number, rng: Rng): number {
  if (days < SRS.fuzzFrom) return days;
  const delta = Math.max(1, Math.round(days * SRS.fuzz));
  return days + Math.round((rng() * 2 - 1) * delta);
}

/** Wendet eine Bewertung in der Wiederholungsphase an (Plan 5.5). */
function applyReview(p: CardProgress, score: number, ctx: Required<Pick<AnswerContext, 'now' | 'rng'>> & AnswerContext) {
  const events: ProgressEvent[] = [];
  let { ease, reps, lapses, reviewFailStreak, intervalDays } = p;
  let stage: Stage = 'review';
  let requeue = false;
  let interval: number;

  reviewFailStreak = score < SRS.reviewBadScore ? reviewFailStreak + 1 : 0;

  if (score < SRS.requeueBelow) {
    requeue = true;
    reps = 0;
    lapses += 1;
    ease -= 0.2;
    interval = 1;
  } else if (score < SRS.goodScore) {
    if (score < 7) ease -= 0.05;
    interval = 1;
  } else {
    if (score >= 10) ease += 0.1;
    else if (score < 9) ease -= 0.05;
    reps += 1;
    interval = nextGoodInterval(reps, intervalDays, clampEase(ease), ctx.shortIntervals);
  }

  ease = clampEase(ease);
  interval = Math.min(ctx.shortIntervals ? SRS.memoMaxIntervalDays : SRS.maxIntervalDays, withFuzz(interval, ctx.rng));
  const cap = maxIntervalForTarget(ctx.targetDate, ctx.now);
  if (cap !== null) interval = Math.min(interval, cap);
  interval = Math.max(1, interval);

  let dueAt = clampDueToTarget(startOfDay(ctx.now, interval), ctx.targetDate, ctx.now);

  if (reviewFailStreak >= SRS.reviewFailsToDemote) {
    stage = 'write';
    events.push('back-to-write');
    reviewFailStreak = 0;
    dueAt = ctx.now;
    interval = 0;
  }

  return {
    patch: { stage, ease, reps, lapses, reviewFailStreak, intervalDays: interval, dueAt: dueAt.toISOString() },
    requeue,
    events,
  };
}

/**
 * Wendet eine Antwort auf den Lernstand einer Karte an (reine Funktion).
 *
 * - MC: 2× richtig in Folge ⇒ Schreiben
 * - Schreiben: 3× richtig (Score ≥ 7) ⇒ Wiederholung; 2× falsch in Folge ⇒ MC
 * - Wiederholung: Abstände nach Score; 2× Score < 3 in Folge ⇒ Schreiben
 * - Durchblättern (flip) ändert nichts
 * - MC-Antworten in der Wiederholungsphase (z. B. offline) ändern die Abstände nicht
 */
export function applyAnswer(progress: CardProgress, answer: AnswerInput, context: AnswerContext): AnswerOutcome {
  const ctx = { rng: Math.random, ...context };
  const nowIso = ctx.now.toISOString();
  const events: ProgressEvent[] = [];
  let p: CardProgress = { ...progress };

  if (answer.questionType === 'flip') {
    return { progress, correct: true, requeue: false, events };
  }

  // Grammatik „Kennenlernen“: neue Themen gehen danach in „Zuordnen“ (MC)
  if (answer.questionType === 'intro') {
    if (p.stage !== 'new') return { progress, correct: true, requeue: false, events };
    p = { ...p, stage: 'mc', mcStreak: 0, dueAt: nowIso, lastReviewedAt: nowIso, updatedAt: nowIso };
    return { progress: p, correct: true, requeue: false, events: ['started'] };
  }

  const isMc = answer.questionType === 'mc';
  const correct = isMc ? answer.score >= 10 : answer.score >= SRS.writeCorrectScore;
  let requeue = false;

  if (p.stage === 'new') {
    p.stage = 'mc';
    events.push('started');
  }

  switch (p.stage) {
    case 'mc': {
      // Auch eine (ungewöhnliche) Schreibantwort zählt hier wie eine MC-Antwort
      if (correct) {
        p.mcStreak += 1;
        if (p.mcStreak >= SRS.mcToWrite) {
          p.stage = 'write';
          p.mcStreak = 0;
          p.writeWrongStreak = 0;
          events.push('to-write');
        }
      } else {
        p.mcStreak = 0;
        requeue = true;
      }
      p.dueAt = nowIso;
      break;
    }
    case 'write': {
      if (isMc) {
        // MC in der Schreibstufe (z. B. offline): nur falsche Antworten zählen
        if (!correct) requeue = true;
        p.dueAt = nowIso;
        break;
      }
      if (correct) {
        p.writeCorrect += 1;
        p.writeWrongStreak = 0;
        if (p.writeCorrect >= SRS.writeToReview) {
          events.push('to-review');
          const r = applyReview(
            { ...p, stage: 'review', reps: 0, intervalDays: 0, reviewFailStreak: 0, writeCorrect: 0 },
            answer.score,
            ctx,
          );
          p = { ...p, writeCorrect: 0, ...r.patch };
          break;
        }
      } else {
        p.writeWrongStreak += 1;
        requeue = true;
        if (p.writeWrongStreak >= SRS.writeFailsToDemote) {
          p.stage = 'mc';
          p.mcStreak = 0;
          p.writeWrongStreak = 0;
          events.push('back-to-mc');
        }
      }
      p.dueAt = nowIso;
      break;
    }
    case 'review': {
      if (isMc) {
        requeue = !correct;
        break;
      }
      const r = applyReview(p, answer.score, ctx);
      p = { ...p, ...r.patch };
      if (r.patch.stage === 'write') {
        p.writeCorrect = 0;
        p.writeWrongStreak = 0;
      }
      requeue = r.requeue;
      events.push(...r.events);
      break;
    }
  }

  p.askCount += 1;
  p.lastScore = answer.score;
  p.lastReviewedAt = nowIso;
  p.updatedAt = nowIso;
  return { progress: p, correct, requeue, events };
}

/** Welcher Fragetyp passt zur Stufe? Grammatik-Themen werden zuerst vorgestellt. */
export function questionTypeFor(stage: Stage, kind: Card['kind'] = 'vocab'): Exclude<QuestionType, 'flip'> {
  if (stage === 'new' && kind === 'grammar') return 'intro';
  return stage === 'new' || stage === 'mc' ? 'mc' : 'write';
}
