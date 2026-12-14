import { beforeEach, describe, expect, it } from 'vitest';
import { AppDatabase } from './db';
import { addAlternative, introducedToday, loadStudyData, recordAnswer } from './study';
import { createCardRepository, createDeckRepository } from './repositories/dexie';

let db: AppDatabase;
let n = 0;
beforeEach(async () => {
  db = new AppDatabase(`study-${n++}`);
  await db.open();
});

describe('Lern-Daten', () => {
  it('lädt Stapel- und Modus-Umfang, speichert Antworten, zählt heute eingeführte Karten', async () => {
    const decks = createDeckRepository(db);
    const cards = createCardRepository(db);
    const a = await decks.create({ mode: 'vocab', name: 'A' });
    const b = await decks.create({ mode: 'vocab', name: 'B' });
    await decks.create({ mode: 'terms', name: 'T' });
    const [c1] = await cards.createMany([
      { kind: 'vocab', deckId: a.id, en: ['contract'], de: ['Vertrag'] },
      { kind: 'vocab', deckId: a.id, en: ['invoice'], de: ['Rechnung'] },
    ]);
    await cards.createMany([{ kind: 'vocab', deckId: b.id, en: ['supplier'], de: ['Lieferant'] }]);

    const deckData = await loadStudyData({ kind: 'deck', deckId: a.id }, new Date(), db);
    expect(deckData!.candidates).toHaveLength(2);
    expect(deckData!.modeCards).toHaveLength(3);
    const modeData = await loadStudyData({ kind: 'mode', mode: 'vocab' }, new Date(), db);
    expect(modeData!.candidates).toHaveLength(3);
    expect(await loadStudyData({ kind: 'deck', deckId: 'nope' }, new Date(), db)).toBeNull();

    const p = deckData!.candidates.find((c) => c.card.id === c1!.id)!.progress;
    const base = { cardId: c1!.id, deckId: a.id, mode: 'vocab' as const, questionType: 'mc' as const, score: 10, correct: true, durationMs: 1200, graded: 'local' as const };
    await recordAnswer({ ...p, stage: 'mc', mcStreak: 1 }, { ...base, stage: 'new' }, db);
    await recordAnswer({ ...p, stage: 'write' }, { ...base, stage: 'mc' }, db);
    expect((await db.progress.get(c1!.id))!.stage).toBe('write');
    expect(await db.reviewLog.count()).toBe(2);
    expect((await introducedToday([a.id, b.id], new Date(), db)).get(a.id)).toBe(1);
  });

  it('ergänzt Alternativen ohne Duplikate', async () => {
    const cards = createCardRepository(db);
    const [c] = await cards.createMany([{ kind: 'vocab', deckId: 'd', en: ['contract'], de: ['Vertrag'] }]);
    await addAlternative(c!.id, 'de', ' Abkommen ', db);
    await addAlternative(c!.id, 'de', 'Abkommen', db);
    expect((await db.cards.get(c!.id)) as { de: string[] }).toMatchObject({ de: ['Vertrag', 'Abkommen'] });
  });
});
