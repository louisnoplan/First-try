import { useLiveQuery } from 'dexie-react-hooks';
import { db as defaultDb, type AppDatabase } from './db';
import { applyAnswer } from '@/domain/srs/answer';
import { vocabScoreFromAi } from '@/domain/grading/aiScore';
import type { Direction, Mode, PendingGrading, ReviewLog, Stage } from '@/domain/types';
import { AiRequestError } from '@/lib/aiClient';
import { newId, nowIso } from '@/lib/ids';
import {
  gradeGrammar as apiGradeGrammar,
  gradeTerm as apiGradeTerm,
  gradeVocab as apiGradeVocab,
  type GrammarGradeRequest,
  type TermGradeRequest,
  type VocabGradeRequest,
} from './aiGrading';

/**
 * Outbox: Schreibantworten, die offline gegeben wurden und noch eine KI-Bewertung
 * brauchen. Die Karte bleibt bis zur Bewertung auf ihrer Stufe (kein Auf-/Abstieg).
 */
export type OutboxPayload =
  /** paraphraseOnly: „Wort → Umschreibung“ – Score ist allein die Umschreibung */
  | { kind: 'vocab'; request: VocabGradeRequest; translationCorrect: boolean | null; hasParaphrase: boolean; paraphraseOnly?: boolean }
  | { kind: 'term'; request: TermGradeRequest }
  | { kind: 'grammar'; request: GrammarGradeRequest };

export interface PendingAnswer {
  cardId: string;
  deckId: string;
  mode: Mode;
  stage: Stage;
  direction: Direction;
  durationMs: number;
  payload: OutboxPayload;
}

export async function enqueueGrading(a: PendingAnswer, db: AppDatabase = defaultDb): Promise<void> {
  const log: ReviewLog = {
    id: newId(),
    at: nowIso(),
    cardId: a.cardId,
    deckId: a.deckId,
    mode: a.mode,
    stage: a.stage,
    questionType: 'write',
    direction: a.direction,
    score: 0,
    correct: false,
    durationMs: a.durationMs,
    graded: 'pending',
  };
  const pending: PendingGrading = { id: newId(), cardId: a.cardId, reviewLogId: log.id, payload: a.payload, createdAt: log.at, attempts: 0 };
  await db.transaction('rw', db.reviewLog, db.pendingGradings, async () => {
    await db.reviewLog.add(log);
    await db.pendingGradings.add(pending);
  });
}

export const useOutboxCount = (): number => useLiveQuery(() => defaultDb.pendingGradings.count(), []) ?? 0;

export interface OutboxDeps {
  db: AppDatabase;
  gradeVocab: typeof apiGradeVocab;
  gradeTerm: typeof apiGradeTerm;
  gradeGrammar: typeof apiGradeGrammar;
  now: () => Date;
}

export interface OutboxResult {
  graded: number;
  remaining: number;
  /** Grund, warum abgebrochen wurde (z. B. offline) */
  stoppedBy?: AiRequestError;
}

let running: Promise<OutboxResult> | null = null;

/** Arbeitet die Outbox ab (nie parallel). Bricht beim ersten vorübergehenden Fehler ab. */
export function processOutbox(deps: Partial<OutboxDeps> = {}): Promise<OutboxResult> {
  running ??= run({ db: defaultDb, gradeVocab: apiGradeVocab, gradeTerm: apiGradeTerm, gradeGrammar: apiGradeGrammar, now: () => new Date(), ...deps }).finally(() => {
    running = null;
  });
  return running;
}

async function run({ db, gradeVocab, gradeTerm, gradeGrammar, now }: OutboxDeps): Promise<OutboxResult> {
  const items = await db.pendingGradings.orderBy('createdAt').toArray();
  let graded = 0;
  for (const item of items) {
    const payload = item.payload as OutboxPayload;
    let score: number;
    try {
      score =
        payload.kind === 'vocab'
          ? vocabScoreFromAi(payload, await gradeVocab(payload.request)).score
          : payload.kind === 'grammar'
            ? (await gradeGrammar(payload.request)).score
            : (await gradeTerm(payload.request)).score;
    } catch (e) {
      if (!(e instanceof AiRequestError)) throw e;
      if (e.kind === 'bad_request' || e.kind === 'refused') {
        // Lässt sich nie bewerten: verwerfen, Karte wird wieder frei
        await db.transaction('rw', db.reviewLog, db.pendingGradings, async () => {
          await db.reviewLog.update(item.reviewLogId, { graded: 'local' });
          await db.pendingGradings.delete(item.id);
        });
        continue;
      }
      await db.pendingGradings.update(item.id, { attempts: item.attempts + 1 });
      return { graded, remaining: items.length - graded, stoppedBy: e };
    }

    await db.transaction('rw', [db.progress, db.reviewLog, db.pendingGradings, db.decks], async () => {
      const progress = await db.progress.get(item.cardId);
      let correct = false;
      if (progress) {
        const deck = await db.decks.get(progress.deckId);
        const outcome = applyAnswer(progress, { questionType: 'write', score }, { now: now(), targetDate: deck?.targetDate });
        correct = outcome.correct;
        await db.progress.put(outcome.progress);
      }
      await db.reviewLog.update(item.reviewLogId, { score, correct, graded: 'ai' });
      await db.pendingGradings.delete(item.id);
    });
    graded++;
  }
  return { graded, remaining: (await db.pendingGradings.count()) };
}
