import { describe, expect, it } from 'vitest';
import { afterAnswer, buildSession, currentCard, isFinished, remainingNewToday, startSession, type SessionCandidate } from './session';
import { initialProgress } from '../progress';
import type { CardProgress, VocabCard } from '../types';
import { seededRng } from '@/lib/random';

const NOW = new Date(2026, 11, 14, 18);
const iso = (d: Date) => d.toISOString();
const ago = (h: number) => iso(new Date(NOW.getTime() - h * 3600_000));

let n = 0;
function cand(deckId: string, patch: Partial<CardProgress> = {}, name = `k${n++}`): SessionCandidate {
  const card: VocabCard = { id: name, kind: 'vocab', deckId, en: [name], de: [name], createdAt: ago(1000 - n), updatedAt: ago(1) };
  return { card, progress: { ...initialProgress(name, deckId, ago(1000)), ...patch } };
}

const decks = new Map([
  ['A', { id: 'A', newPerDay: 2 }],
  ['B', { id: 'B', newPerDay: 1 }],
]);

describe('buildSession', () => {
  it('Reihenfolge: schwache Wiederholungen vorn, dann Rest gemischt; Neue nach Kontingent', () => {
    const c = [
      cand('A', { stage: 'review', dueAt: ago(5), lastScore: 9 }, 'rev-ok'),
      cand('A', { stage: 'review', dueAt: ago(1), lastScore: 3 }, 'rev-weak'),
      cand('A', { stage: 'review', dueAt: iso(new Date(NOW.getTime() + 86400_000)) }, 'rev-future'),
      cand('A', { stage: 'write' }, 'write'),
      cand('A', { stage: 'mc' }, 'mc'),
      cand('A', {}, 'new-A1'),
      cand('A', {}, 'new-A2'),
      cand('A', {}, 'new-A3'),
      cand('B', {}, 'new-B1'),
      cand('B', {}, 'new-B2'),
    ];
    const ids = buildSession({ candidates: c, decks, introducedToday: new Map([['A', 1]]), now: NOW, size: 20, rng: seededRng(1) });
    expect(ids[0]).toBe('rev-weak');
    expect(ids).not.toContain('rev-future');
    expect(new Set(ids)).toEqual(new Set(['rev-weak', 'rev-ok', 'write', 'mc', 'new-A1', 'new-B1']));
  });

  it('Größe begrenzt in Prioritätsreihenfolge', () => {
    const c = [cand('A', {}, 'neu'), cand('A', { stage: 'mc' }, 'mc'), cand('A', { stage: 'review', dueAt: ago(2) }, 'rev')];
    const ids = buildSession({ candidates: c, decks, introducedToday: new Map(), now: NOW, size: 2, rng: seededRng(2) });
    expect(new Set(ids)).toEqual(new Set(['rev', 'mc']));
  });

  it('Zieldatum erhöht das Kontingent neuer Karten', () => {
    const many = Array.from({ length: 30 }, () => cand('Z'));
    const target = new Map([['Z', { id: 'Z', newPerDay: 2, targetDate: '2026-12-20' }]]);
    // 6 Tage: Puffer 1, Reserve 2 ⇒ 3 Einführungstage ⇒ 10/Tag
    expect(remainingNewToday({ candidates: many, decks: target, introducedToday: new Map([['Z', 4]]), now: NOW }).get('Z')).toBe(6);
  });
});

describe('Ablauf einer Runde', () => {
  it('falsche Antworten kommen nach 3–5 Karten wieder, höchstens 5×', () => {
    let s = startSession(['a', 'b', 'c', 'd', 'e', 'f', 'g']);
    s = afterAnswer(s, { correct: false, requeue: true, stillLearning: true }, seededRng(1));
    const pos = s.queue.indexOf('a', 1);
    expect(pos - 1).toBeGreaterThanOrEqual(3);
    expect(pos - 1).toBeLessThanOrEqual(5);

    let only = startSession(['x']);
    for (let i = 0; i < 10 && !isFinished(only); i++) only = afterAnswer(only, { correct: false, requeue: true, stillLearning: true });
    expect(only.seen.x).toBe(5);
    expect(isFinished(only)).toBe(true);
  });

  it('Lernkarten werden nach richtiger Antwort bis zu 3× gezeigt, Wiederholungen nicht', () => {
    let s = startSession(['learn']);
    while (!isFinished(s)) s = afterAnswer(s, { correct: true, requeue: false, stillLearning: true });
    expect(s.seen.learn).toBe(3);
    expect(s.correct).toBe(3);

    let r = startSession(['rev', 'other']);
    r = afterAnswer(r, { correct: true, requeue: false, stillLearning: false });
    expect(currentCard(r)).toBe('other');
    expect(r.queue).toEqual(['rev', 'other']);
  });
});

describe('sessionProgress', () => {
  it('Gesamtzahl bleibt fest, auch wenn Karten erneut eingereiht werden', async () => {
    const { sessionProgress } = await import('./session');
    let s = startSession(['a', 'b', 'c']);
    expect(sessionProgress(s)).toEqual({ done: 0, total: 3 });
    s = afterAnswer(s, { correct: false, requeue: true, stillLearning: true }, seededRng(1));
    expect(s.queue.length).toBe(4);
    expect(sessionProgress(s)).toEqual({ done: 0, total: 3 });
    while (!isFinished(s)) s = afterAnswer(s, { correct: true, requeue: false, stillLearning: false });
    expect(sessionProgress(s)).toEqual({ done: 3, total: 3 });
  });
});
