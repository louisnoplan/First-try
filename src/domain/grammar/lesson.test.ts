import { describe, expect, it } from 'vitest';
import { applyLesson, fullLesson, lessonKind, lessonMcQuestions, lessonWriteTasks, nextRefreshLabel, writePassed, type TaskResult } from './lesson';
import { initialProgress } from '../progress';
import { topic } from './testTopics';
import { seededRng } from '@/lib/random';
import type { CardProgress } from '../types';

const NOW = new Date(2026, 11, 14, 18, 0);
const ctx = { now: NOW, rng: seededRng(1) };
const w = (correct: boolean, help: 0 | 1 | 2 = 0, score = correct ? 10 : 2): TaskResult => ({ type: 'write', correct, help, score });
const mc = (correct: boolean): TaskResult => ({ type: 'mc', correct, help: 0, score: correct ? 10 : 0 });
const fresh = () => initialProgress('c', 'd', NOW.toISOString());
const daysUntil = (p: CardProgress) => Math.round((new Date(p.dueAt).getTime() - new Date(2026, 11, 14).getTime()) / 86_400_000);

describe('Lektion in kleinen Schritten', () => {
  it('neues Thema ⇒ volle Lektion; Wiederholung ⇒ Auffrischen', () => {
    const p = fresh();
    expect(lessonKind(p)).toBe('lesson');
    expect(fullLesson(p)).toBe(true);
    expect(lessonKind({ ...p, stage: 'review' })).toBe('refresh');
  });

  it('Lektion: danach Wiederholung, erste Auffrischung nach 2 Tagen', () => {
    const r = applyLesson(fresh(), 'lesson', [mc(true), mc(false), w(true), w(true, 1)], ctx);
    expect(r.progress.stage).toBe('review');
    expect(r.events).toEqual(['started', 'to-review']);
    expect(daysUntil(r.progress)).toBe(2);
    expect(nextRefreshLabel(r.progress, NOW)).toBe('Auffrischen in 2 Tagen');
  });

  it('Lektion mit Regel-Karte beim Schreiben ⇒ schon morgen auffrischen', () => {
    const r = applyLesson(fresh(), 'lesson', [w(true), w(true, 2)], ctx);
    expect(daysUntil(r.progress)).toBe(1);
  });

  it('Hilfe: Tipp zählt, Regel-Karte zählt als nicht bestanden', () => {
    expect(writePassed(w(true, 1))).toBe(true);
    expect(writePassed(w(true, 2))).toBe(false);
  });

  it('Auffrischen ohne Hilfe ⇒ Abstand wächst; mit Tipp schwächer', () => {
    const review = applyLesson(fresh(), 'lesson', [w(true), w(true)], ctx).progress;
    const clean = applyLesson(review, 'refresh', [w(true), w(true), w(true)], ctx);
    const tip = applyLesson(review, 'refresh', [w(true), w(true, 1), w(true)], ctx);
    expect(clean.passed).toBe(true);
    expect(daysUntil(clean.progress)).toBeGreaterThanOrEqual(3);
    expect(tip.passed).toBe(true);
    expect(tip.progress.ease).toBeLessThan(clean.progress.ease);
  });

  it('Auffrischen: ein Fehler ist noch bestanden, zwei nicht; 2× nicht bestanden ⇒ wieder Lektion (kurz)', () => {
    const review = applyLesson(fresh(), 'lesson', [w(true), w(true)], ctx).progress;
    expect(applyLesson(review, 'refresh', [w(true), w(false), w(true)], ctx).passed).toBe(true);
    const once = applyLesson(review, 'refresh', [w(false), w(true, 2), w(true)], ctx);
    expect(once.passed).toBe(false);
    expect(once.progress.stage).toBe('review');
    expect(daysUntil(once.progress)).toBe(1);
    const twice = applyLesson(once.progress, 'refresh', [w(false), w(false), w(true)], ctx);
    expect(twice.progress.stage).toBe('mc');
    expect(twice.events).toEqual(['back-to-mc']);
    expect(lessonKind(twice.progress)).toBe('lesson');
    expect(fullLesson(twice.progress)).toBe(false);
  });

  it('Multiple Choice: verschiedene Aufgaben mit Tipp aus dem Thema', () => {
    const card = topic('a', 'form', {
      gaps: [1, 2, 3, 4].map((i) => ({ sentence: `She ___ ${i}.`, answer: ['works'], options: ['work'], tip: { en: 'he/she/it', de: 'er/sie/es' }, step: 0 })),
    });
    const qs = lessonMcQuestions(card, [card], seededRng(3));
    expect(qs.length).toBe(5);
    expect(new Set(qs.map((q) => q.prompt + q.options.map((o) => o.text).join())).size).toBe(5);
    expect(qs.every((q) => ['grammar-gap', 'grammar-fix', 'grammar-find-error'].includes(q.variant))).toBe(true);
    expect(qs.find((q) => q.variant === 'grammar-gap')?.help?.tip?.de).toBe('er/sie/es');
  });

  it('Multiple Choice: deutsche Begründung, wenn eingestellt', () => {
    const card = topic('b', 'compare', {
      choices: [
        { sentence: 'Look! It ___.', options: ['rains', 'is raining'], answer: 'is raining', why: 'happening now', whyDe: 'passiert gerade', reasons: ['habit'], reasonsDe: ['Gewohnheit'] },
        { sentence: 'It ___ in April.', options: ['rains', 'is raining'], answer: 'rains', why: 'general fact', whyDe: 'allgemein' },
      ],
    });
    const q = lessonMcQuestions(card, [card], seededRng(2), { de: true }).find((x) => x.variant === 'grammar-choice')!;
    expect(['passiert gerade', 'allgemein']).toContain(q.explain);
    expect(q.second!.options.every((o) => !/happening|habit|general/.test(o.text))).toBe(true);
  });

  it('eigene Sätze: Lektion 2, Auffrischen 3 verschiedene', () => {
    const card = topic('c', 'form', { translate: [{ de: 'Sie arbeitet.', answer: ['She works.'] }, { de: 'Er arbeitet.', answer: ['He works.'] }] });
    expect(lessonWriteTasks(card, 'lesson', seededRng(1))).toHaveLength(2);
    const r = lessonWriteTasks(card, 'refresh', seededRng(1));
    expect(r).toHaveLength(3);
    expect(r.at(-1)!.kind).toBe('translate');
  });
});
