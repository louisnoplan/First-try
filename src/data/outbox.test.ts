import { beforeEach, describe, expect, it, vi } from 'vitest';
import { AppDatabase } from './db';
import { enqueueGrading, processOutbox, type PendingAnswer } from './outbox';
import { loadStudyData } from './study';
import { createCardRepository, createDeckRepository } from './repositories/dexie';
import { AiRequestError } from '@/lib/aiClient';

let db: AppDatabase;
let n = 0;
beforeEach(async () => {
  db = new AppDatabase(`outbox-${n++}`);
  await db.open();
});

async function setup() {
  const deck = await createDeckRepository(db).create({ mode: 'terms', name: 'Finance' });
  const [card] = await createCardRepository(db).createMany([{ kind: 'term', deckId: deck.id, term: 'Liquidität', explanation: 'Zahlungsfähigkeit' }]);
  await db.progress.update(card!.id, { stage: 'write' });
  const answer: PendingAnswer = {
    cardId: card!.id,
    deckId: deck.id,
    mode: 'terms',
    stage: 'write',
    direction: 'term→expl',
    durationMs: 5000,
    payload: { kind: 'term', request: { term: 'Liquidität', reference: 'Zahlungsfähigkeit', answer: 'Man kann zahlen' } },
  };
  return { deck, card: card!, answer };
}

const gradeVocab = vi.fn();

describe('Outbox', () => {
  it('Karte bleibt bis zur Bewertung unverändert und aus Lernrunden heraus', async () => {
    const { deck, card, answer } = await setup();
    await enqueueGrading(answer, db);
    const log = (await db.reviewLog.toArray())[0]!;
    expect(log.graded).toBe('pending');
    expect((await db.progress.get(card.id))!.stage).toBe('write');
    const data = await loadStudyData({ kind: 'deck', deckId: deck.id }, new Date(), db);
    expect(data!.candidates).toHaveLength(0);
  });

  it('bewertet, wendet die Lernlogik an und räumt auf', async () => {
    const { card, answer } = await setup();
    await enqueueGrading(answer, db);
    const gradeTerm = vi.fn(async () => ({ score: 8, feedback: 'Gut', missing: [], wrong: [] }));
    const res = await processOutbox({ db, gradeTerm, gradeVocab, now: () => new Date() });
    expect(res).toEqual({ graded: 1, remaining: 0 });
    const p = (await db.progress.get(card.id))!;
    expect(p.writeCorrect).toBe(1);
    expect(p.askCount).toBe(1);
    const log = (await db.reviewLog.toArray())[0]!;
    expect(log).toMatchObject({ graded: 'ai', score: 8, correct: true });
    expect(await db.pendingGradings.count()).toBe(0);
  });

  it('bricht offline ab und behält die Einträge', async () => {
    const { answer } = await setup();
    await enqueueGrading(answer, db);
    const gradeTerm = vi.fn(async () => {
      throw new AiRequestError('offline');
    });
    const res = await processOutbox({ db, gradeTerm, gradeVocab, now: () => new Date() });
    expect(res.graded).toBe(0);
    expect(res.stoppedBy?.kind).toBe('offline');
    expect((await db.pendingGradings.toArray())[0]!.attempts).toBe(1);
  });

  it('verwirft Antworten, die sich nie bewerten lassen', async () => {
    const { deck, answer } = await setup();
    await enqueueGrading(answer, db);
    const gradeTerm = vi.fn(async () => {
      throw new AiRequestError('refused');
    });
    await processOutbox({ db, gradeTerm, gradeVocab, now: () => new Date() });
    expect(await db.pendingGradings.count()).toBe(0);
    expect((await db.reviewLog.toArray())[0]!.graded).toBe('local');
    expect((await loadStudyData({ kind: 'deck', deckId: deck.id }, new Date(), db))!.candidates).toHaveLength(1);
  });
});
