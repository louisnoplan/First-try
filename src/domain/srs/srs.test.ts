import { describe, expect, it } from 'vitest';
import { applyAnswer, questionTypeFor, type AnswerOutcome } from './answer';
import { scoreVocabWrite } from './scoring';
import { vocabDirection } from './direction';
import { clampDueToTarget, effectiveNewPerDay, forecastTarget, maxIntervalForTarget } from './target';
import { initialProgress } from '../progress';
import { startOfDay, toLocalDateString } from '../dates';
import type { CardProgress } from '../types';
import { seededRng } from '@/lib/random';

const NOW = new Date(2026, 11, 14, 18, 0); // 14.12.2026, 18:00 Ortszeit
const rng = () => 0.5; // keine Streuung (Fuzz = 0)
const fresh = () => initialProgress('c', 'd', NOW.toISOString());
const dueDay = (p: CardProgress) => toLocalDateString(new Date(p.dueAt));
const day = (offset: number) => toLocalDateString(startOfDay(NOW, offset));

const mc = (p: CardProgress, correct: boolean, now = NOW) => applyAnswer(p, { questionType: 'mc', score: correct ? 10 : 0 }, { now, rng });
const write = (p: CardProgress, score: number, extra: { now?: Date; targetDate?: string } = {}) =>
  applyAnswer(p, { questionType: 'write', score }, { now: extra.now ?? NOW, rng, targetDate: extra.targetDate });

/** Bringt eine Karte in die Wiederholungsphase (letzter Score 9 ⇒ fällig in 3 Tagen) */
function toReview(): CardProgress {
  let p = mc(mc(fresh(), true).progress, true).progress;
  for (let i = 0; i < 3; i++) p = write(p, 9).progress;
  return p;
}

describe('Scores (Plan 5.3)', () => {
  it.each([
    [{ translationCorrect: true }, 9],
    [{ translationCorrect: true, hard: true }, 6],
    [{ translationCorrect: false }, 2],
    [{ translationCorrect: true, paraphraseScore: 10 }, 10],
    [{ translationCorrect: true, paraphraseScore: 4 }, 7],
    [{ translationCorrect: true, paraphraseScore: 3 }, 6.5],
    [{ translationCorrect: false, paraphraseScore: 10 }, 4],
    [{ translationCorrect: false, paraphraseScore: 3 }, 1.5],
    [{ translationCorrect: true, paraphraseScore: 10, hard: true }, 6],
  ])('%j → %d', (input, expected) => {
    expect(scoreVocabWrite(input)).toBe(expected);
  });
});

describe('Lernrichtung', () => {
  const plain = { de: ['Vertrag'] };
  it('DE→EN, DE→EN, EN→DE, … (2:1), mit Umschreibung auch Wort → Umschreibung', () => {
    expect([0, 1, 2, 3, 4, 5].map((n) => vocabDirection(plain, n))).toEqual(['de→en', 'de→en', 'en→de', 'de→en', 'de→en', 'en→de']);
    const withPara = { de: ['Vertrag'], enParaphrase: 'an agreement' };
    expect([0, 1, 2, 3, 4].map((n) => vocabDirection(withPara, n))).toEqual(['de→en', 'de→en', 'en→de', 'en→para', 'de→en']);
    expect([0, 1, 2].map((n) => vocabDirection({ de: [], enParaphrase: 'x' }, n))).toEqual(['en→para', 'en→para', 'en→para']);
  });
  it('Verhältnis einstellbar (1:1)', () => {
    expect([0, 1, 2, 3].map((n) => vocabDirection(plain, n, 1))).toEqual(['de→en', 'en→de', 'de→en', 'en→de']);
  });
});

describe('Stufen', () => {
  it('neue Karte → MC beim ersten Beantworten', () => {
    const r = mc(fresh(), true);
    expect(r.progress.stage).toBe('mc');
    expect(r.events).toContain('started');
    expect(r.progress.askCount).toBe(1);
    expect(questionTypeFor('new')).toBe('mc');
    expect(questionTypeFor('review')).toBe('write');
  });

  it('MC → Schreiben nach 2 richtigen in Folge; Fehler setzt die Serie zurück', () => {
    let r = mc(fresh(), true);
    r = mc(r.progress, false);
    expect(r.progress.mcStreak).toBe(0);
    expect(r.requeue).toBe(true);
    r = mc(r.progress, true);
    expect(r.progress.stage).toBe('mc');
    r = mc(r.progress, true);
    expect(r.progress.stage).toBe('write');
    expect(r.events).toContain('to-write');
  });

  it('Schreiben → Wiederholung nach 3 richtigen (Score ≥ 7), nicht zwingend in Folge', () => {
    let p = mc(mc(fresh(), true).progress, true).progress;
    p = write(p, 9).progress;
    p = write(p, 2).progress; // falsch – zählt nicht, setzt aber nichts zurück
    expect(p.writeCorrect).toBe(1);
    p = write(p, 7).progress;
    const r = write(p, 9);
    expect(r.progress.stage).toBe('review');
    expect(r.events).toContain('to-review');
    expect(dueDay(r.progress)).toBe(day(3));
    expect(r.progress.reps).toBe(1);
  });

  it('Übergang mit Score 7 ⇒ morgen wieder', () => {
    let p = mc(mc(fresh(), true).progress, true).progress;
    p = write(write(p, 9).progress, 9).progress;
    const r = write(p, 7);
    expect(r.progress.stage).toBe('review');
    expect(dueDay(r.progress)).toBe(day(1));
  });

  it('Schreiben → zurück zu MC nach 2 falschen in Folge', () => {
    let p = mc(mc(fresh(), true).progress, true).progress;
    let r = write(p, 2);
    expect(r.progress.stage).toBe('write');
    expect(r.requeue).toBe(true);
    r = write(r.progress, 6.5);
    expect(r.progress.stage).toBe('mc');
    expect(r.events).toContain('back-to-mc');
  });

  it('Durchblättern ändert nichts', () => {
    const p = fresh();
    const r = applyAnswer(p, { questionType: 'flip', score: 0 }, { now: NOW });
    expect(r.progress).toBe(p);
  });
});

describe('Spaced Repetition (Plan 5.5)', () => {
  it('Score 8–10: 3 → 7 → 14 Tage, danach Intervall × Ease', () => {
    let p = toReview(); // reps 1, 3 Tage
    const intervals = [p.intervalDays];
    let now = NOW;
    for (let i = 0; i < 3; i++) {
      now = new Date(p.dueAt);
      p = write(p, 9, { now }).progress;
      intervals.push(p.intervalDays);
    }
    expect(intervals).toEqual([3, 7, 14, Math.round(14 * 2.3)]);
  });

  it('Score 10 erhöht, 8 senkt die Ease; Grenzen 1,3–3,0', () => {
    const p = toReview();
    expect(write(p, 10).progress.ease).toBe(2.4);
    expect(write(p, 8).progress.ease).toBe(2.25);
    expect(write({ ...p, ease: 3.0 }, 10).progress.ease).toBe(3.0);
    expect(write({ ...p, ease: 1.35 }, 2).progress.ease).toBe(1.3);
  });

  it('Score 5–7: morgen, Ease −0,05 bei 5–6', () => {
    const p = toReview();
    const r6 = write(p, 6);
    expect(dueDay(r6.progress)).toBe(day(1));
    expect(r6.progress.ease).toBe(2.25);
    expect(r6.requeue).toBe(false);
    expect(write(p, 7).progress.ease).toBe(2.3);
  });

  it('Score < 5: nochmal in derselben Runde, Fehler gezählt, Ease −0,2, morgen fällig', () => {
    const p = { ...toReview(), reps: 3 };
    const r = write(p, 4);
    expect(r.requeue).toBe(true);
    expect(r.progress.reps).toBe(0);
    expect(r.progress.lapses).toBe(1);
    expect(r.progress.ease).toBe(2.1);
    expect(dueDay(r.progress)).toBe(day(1));
    expect(r.progress.stage).toBe('review');
  });

  it('2× Score < 3 in Folge ⇒ zurück zu „Schreiben“', () => {
    const r1 = write(toReview(), 2);
    expect(r1.progress.stage).toBe('review');
    const r2 = write(r1.progress, 1);
    expect(r2.progress.stage).toBe('write');
    expect(r2.events).toContain('back-to-write');
    expect(r2.progress.writeCorrect).toBe(0);
  });

  it('Fuzz streut lange Intervalle um höchstens ±10 %', () => {
    const p = { ...toReview(), reps: 3, intervalDays: 20 };
    const seen = new Set<number>();
    const r = seededRng(1);
    for (let i = 0; i < 200; i++) {
      const out = applyAnswer(p, { questionType: 'write', score: 9 }, { now: NOW, rng: r });
      seen.add(out.progress.intervalDays);
    }
    const base = Math.round(20 * 2.3);
    expect(Math.min(...seen)).toBeGreaterThanOrEqual(base - 5);
    expect(Math.max(...seen)).toBeLessThanOrEqual(base + 5);
    expect(seen.size).toBeGreaterThan(3);
  });

  it('MC-Antworten in der Wiederholungsphase ändern die Abstände nicht', () => {
    const p = toReview();
    const r: AnswerOutcome = mc(p, false);
    expect(r.requeue).toBe(true);
    expect(r.progress.dueAt).toBe(p.dueAt);
    expect(r.progress.intervalDays).toBe(p.intervalDays);
  });
});

describe('Zieldatum (Plan 5.6)', () => {
  const today = new Date(2026, 11, 14, 9);

  it('erhöht neue Karten pro Tag bei knapper Zeit', () => {
    expect(effectiveNewPerDay({ newPerDay: 15 }, 500, today)).toBe(15);
    // 20 Tage: Puffer 3, 2 Tage Reserve ⇒ 15 Einführungstage; 300 Karten ⇒ 20/Tag
    expect(effectiveNewPerDay({ newPerDay: 15, targetDate: '2027-01-03' }, 300, today)).toBe(20);
    expect(effectiveNewPerDay({ newPerDay: 15, targetDate: '2027-01-03' }, 100, today)).toBe(15);
    // Ziel vorbei ⇒ normal
    expect(effectiveNewPerDay({ newPerDay: 15, targetDate: '2026-12-01' }, 300, today)).toBe(15);
    // morgen ⇒ alles heute
    expect(effectiveNewPerDay({ newPerDay: 15, targetDate: '2026-12-15' }, 40, today)).toBe(40);
  });

  it('begrenzt Intervalle und legt die letzte Wiederholung vor das Ziel', () => {
    expect(maxIntervalForTarget('2027-01-03', today)).toBe(9);
    expect(maxIntervalForTarget('2026-12-16', today)).toBe(1);
    expect(maxIntervalForTarget(undefined, today)).toBeNull();
    const far = startOfDay(today, 30);
    expect(toLocalDateString(clampDueToTarget(far, '2027-01-03', today))).toBe('2027-01-02');
    expect(toLocalDateString(clampDueToTarget(far, '2026-12-15', today))).toBe('2026-12-15'); // frühestens morgen
  });

  it('wirkt in der Wiederholung: Intervall gedeckelt', () => {
    const p = { ...toReview(), reps: 3, intervalDays: 30 };
    const r = write(p, 10, { targetDate: '2027-01-03' });
    expect(r.progress.intervalDays).toBe(9);
    expect(dueDay(r.progress)).toBe(day(9));
  });

  it('Prognose: im Plan / knapp / nicht schaffbar', () => {
    const counts = (fresh: number) => ({ total: 400, fresh, review: 400 - fresh });
    expect(forecastTarget({ newPerDay: 15 }, counts(10), today).status).toBe('none');
    expect(forecastTarget({ newPerDay: 15, targetDate: '2027-02-10' }, counts(100), today).status).toBe('on-track');
    expect(forecastTarget({ newPerDay: 15, targetDate: '2027-01-03' }, counts(300), today)).toMatchObject({ status: 'tight', newPerDay: 20 });
    expect(forecastTarget({ newPerDay: 15, targetDate: '2026-12-18' }, counts(300), today).status).toBe('not-feasible');
    expect(forecastTarget({ newPerDay: 15, targetDate: '2026-12-01' }, counts(5), today).status).toBe('not-feasible');
    expect(forecastTarget({ newPerDay: 15, targetDate: '2026-12-01' }, counts(0), today).learnedShare).toBe(1);
  });
});
