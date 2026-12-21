import { useCallback, useEffect, useRef, useState } from 'react';
import { addAlternative, loadStudyData, logAnswer, recordAnswer, saveProgress, type StudyData, type StudyScope } from '@/data/study';
import { enqueueGrading, type OutboxPayload } from '@/data/outbox';
import { getAppSetting } from '@/data/appSettings';
import { applyAnswer, questionTypeFor, type ProgressEvent } from '@/domain/srs/answer';
import { vocabDirection } from '@/domain/srs/direction';
import { afterAnswer, buildSession, currentCard, isFinished, sessionProgress, startSession, type SessionState } from '@/domain/srs/session';
import { buildMcQuestion, chooseMcVariant, type McQuestion } from '@/domain/questions/mc';
import { buildGrammarMc, grammarMcVariants } from '@/domain/questions/grammarMc';
import { taskKey, type GrammarTask } from '@/domain/grammar/tasks';
import { entryQuestions, recognizeVariant, shortIntervals, writeTask } from '@/domain/grammar/flow';
import { applyLesson, fullLesson, isLessonTopic, lessonKind, lessonMcQuestions, lessonWriteTasks, type LessonKind, type TaskResult } from '@/domain/grammar/lesson';
import { deckLanguage, languageInfo, type LanguageInfo } from '@/domain/languages';
import type { Card, CardProgress, Direction, GrammarCard, QuestionType, ReviewLog } from '@/domain/types';

interface QuestionBase {
  card: Card;
  progress: CardProgress;
  direction: Direction;
  /** Sprache des Stapels (bei Begriffen bedeutungslos) */
  lang: LanguageInfo;
  shownAt: number;
}

export type Question =
  | (QuestionBase & { type: 'mc'; mc: McQuestion })
  | (QuestionBase & { type: 'write' })
  /** Grammatik: Thema kennenlernen (mit Einstiegsfragen, die nicht zählen) */
  | (QuestionBase & { type: 'intro'; card: GrammarCard; entry: McQuestion[] })
  /** Grammatik: übersetzen, Lücke schreiben oder Regel erklären */
  | (QuestionBase & { type: 'grammar-write'; card: GrammarCard; task: GrammarTask })
  /** Grammatik-Bibliothek: Lektion (Erklärung, Multiple Choice, eigene Sätze) oder Auffrischen (nur eigene Sätze) */
  | (QuestionBase & { type: 'lesson'; card: GrammarCard; kind: LessonKind; full: boolean; mc: McQuestion[]; tasks: GrammarTask[]; de: boolean });

export interface SessionSummary {
  answered: number;
  correct: number;
  cards: number;
  toWrite: number;
  toReview: number;
  backwards: number;
  /** Antworten, die auf die KI-Bewertung warten (offline) */
  pending: number;
}

export type StudyPhase =
  | { kind: 'loading' }
  | { kind: 'not-found' }
  | { kind: 'empty'; hasNewLeft: boolean }
  /** step: laufende Nummer der Frage; done/total: fertige Karten von allen Karten der Runde */
  | { kind: 'question'; question: Question; step: number; done: number; total: number }
  | { kind: 'finished'; summary: SessionSummary; moreAvailable: boolean };

export interface SubmitResult {
  correct: boolean;
  events: ProgressEvent[];
}

export interface LessonResult extends SubmitResult {
  passed: boolean;
  progress: CardProgress;
}

/**
 * Steuert eine Lernrunde: lädt Karten, baut Fragen, wendet Antworten an
 * (Lernlogik aus src/domain) und speichert jede Antwort sofort.
 */
export function useStudySession(scope: StudyScope) {
  const [phase, setPhase] = useState<StudyPhase>({ kind: 'loading' });
  const data = useRef<StudyData | null>(null);
  const progress = useRef(new Map<string, CardProgress>());
  const cards = useRef(new Map<string, Card>());
  const session = useRef<SessionState>(startSession([]));
  const ratio = useRef(2);
  /** Grammatik: Erklärungen auf Deutsch */
  const explainDe = useRef(false);
  /** In dieser Runde zur späteren KI-Bewertung zurückgestellte Karten */
  const deferred = useRef(new Set<string>());
  /** Zuletzt gestellte Grammatik-Aufgabe je Karte (nicht zweimal dieselbe hintereinander) */
  const lastTask = useRef(new Map<string, string>());
  const summary = useRef<SessionSummary>({ answered: 0, correct: 0, cards: 0, toWrite: 0, toReview: 0, backwards: 0, pending: 0 });
  const scopeKey = scope.kind === 'deck' ? scope.deckId : scope.kind === 'topic' ? scope.cardId : scope.mode;

  const buildQuestion = useCallback((cardId: string): Question | null => {
    const card = cards.current.get(cardId);
    const p = progress.current.get(cardId);
    const d = data.current;
    if (!card || !p || !d) return null;
    const deck = d.decks.get(card.deckId);
    const lang = languageInfo(deck ? deckLanguage(deck) : undefined);
    const shownAt = performance.now();

    if (isLessonTopic(card)) {
      const primary = d.modeCards.filter((c) => c.deckId === card.deckId);
      const kind = lessonKind(p);
      const de = explainDe.current;
      return {
        card,
        progress: p,
        direction: 'grammar',
        lang,
        shownAt,
        type: 'lesson',
        kind,
        full: fullLesson(p),
        mc: kind === 'lesson' ? lessonMcQuestions(card, primary, Math.random, { de }) : [],
        tasks: lessonWriteTasks(card, kind, Math.random),
        de,
      };
    }

    if (card.kind === 'grammar') {
      const base = { card, progress: p, direction: 'grammar' as const, lang, shownAt };
      const type = questionTypeFor(p.stage, 'grammar');
      const primary = d.modeCards.filter((c) => c.deckId === card.deckId);
      if (type === 'intro') return { ...base, type: 'intro', entry: entryQuestions(card, primary, Math.random) };
      if (type === 'mc') {
        const fallback = d.modeCards.filter((c) => c.deckId !== card.deckId);
        const variant = recognizeVariant(card, grammarMcVariants(card, primary, fallback), Math.random);
        if (variant) return { ...base, type: 'mc', mc: buildGrammarMc({ card, variant, primary, fallback, rng: Math.random }) };
      }
      const task = writeTask(card, p.stage === 'review' ? 'review' : p.writeCorrect, Math.random, lastTask.current.get(card.id));
      lastTask.current.set(card.id, taskKey(task));
      return { ...base, type: 'grammar-write', task };
    }

    const direction: Direction = card.kind === 'vocab' ? vocabDirection(card, p.askCount, ratio.current) : 'term→expl';
    if (questionTypeFor(p.stage) === 'mc') {
      const primary = d.modeCards.filter((c) => c.deckId === card.deckId);
      const fallback = d.modeCards.filter((c) => c.deckId !== card.deckId);
      const variant = chooseMcVariant(card, direction, primary, Math.random);
      const mc = buildMcQuestion({ card, direction, variant, primary, fallback, rng: Math.random });
      // Zu wenige Karten für Multiple Choice ⇒ stattdessen schreiben
      if (mc.options.length >= 2) return { type: 'mc', card, progress: p, direction, lang, mc, shownAt };
    }
    return { type: 'write', card, progress: p, direction, lang, shownAt };
  }, []);

  const showCurrent = useCallback(() => {
    const s = session.current;
    if (isFinished(s)) {
      const anyDue = [...progress.current.values()].some(
        (p) =>
          !deferred.current.has(p.cardId) &&
          (p.stage === 'mc' || p.stage === 'write' || (p.stage === 'review' && p.dueAt <= new Date().toISOString())),
      );
      setPhase({ kind: 'finished', summary: { ...summary.current, cards: Object.keys(s.seen).length }, moreAvailable: anyDue });
      return;
    }
    const q = buildQuestion(currentCard(s)!);
    if (!q) {
      session.current = { ...s, index: s.index + 1 };
      showCurrent();
      return;
    }
    setPhase({ kind: 'question', question: q, step: s.index + 1, ...sessionProgress(s) });
  }, [buildQuestion]);

  /** Startet (oder startet erneut) eine Runde. `extraNew` erlaubt zusätzliche neue Karten über das Tageskontingent. */
  const start = useCallback(
    async (extraNew = 0) => {
      setPhase({ kind: 'loading' });
      const now = new Date();
      const [d, size, r, de] = await Promise.all([
        loadStudyData(scope, now),
        getAppSetting('sessionSize'),
        getAppSetting('deToEnPerCycle'),
        getAppSetting('grammarExplainDe'),
      ]);
      if (!d) {
        setPhase({ kind: 'not-found' });
        return;
      }
      data.current = d;
      ratio.current = r;
      explainDe.current = de;
      progress.current = new Map(d.candidates.map((c) => [c.card.id, c.progress]));
      cards.current = new Map(d.candidates.map((c) => [c.card.id, c.card]));
      summary.current = { answered: 0, correct: 0, cards: 0, toWrite: 0, toReview: 0, backwards: 0, pending: 0 };

      const introduced = new Map(d.introducedToday);
      if (extraNew > 0) for (const id of d.decks.keys()) introduced.set(id, (introduced.get(id) ?? 0) - extraNew);

      // Ein einzelnes Thema übt man auf Wunsch immer – auch über das Tageskontingent und vor der Fälligkeit
      const queue =
        scope.kind === 'topic'
          ? d.candidates.map((c) => c.card.id)
          : oneLesson(buildSession({ candidates: d.candidates, decks: d.decks, introducedToday: introduced, now, size }), cards.current, progress.current);
      if (queue.length === 0) {
        setPhase({ kind: 'empty', hasNewLeft: d.candidates.some((c) => c.progress.stage === 'new') });
        return;
      }
      session.current = startSession(queue);
      showCurrent();
    },
    [scopeKey, showCurrent],
  );

  useEffect(() => {
    void start();
  }, [start]);

  /** Wendet eine Antwort an und speichert sie. Danach `next()` aufrufen. */
  const submit = useCallback(async (q: Question, questionType: QuestionType, score: number, graded: ReviewLog['graded'] = 'local'): Promise<SubmitResult> => {
    const d = data.current!;
    const deck = d.decks.get(q.card.deckId);
    const before = progress.current.get(q.card.id)!;
    const outcome = applyAnswer(before, { questionType, score }, { now: new Date(), targetDate: deck?.targetDate, shortIntervals: shortIntervals(q.card) });
    progress.current.set(q.card.id, outcome.progress);

    const s = summary.current;
    s.answered += 1;
    if (outcome.correct) s.correct += 1;
    if (outcome.events.includes('to-write')) s.toWrite += 1;
    if (outcome.events.includes('to-review')) s.toReview += 1;
    if (outcome.events.includes('back-to-mc') || outcome.events.includes('back-to-write')) s.backwards += 1;

    session.current = afterAnswer(session.current, {
      correct: outcome.correct,
      requeue: outcome.requeue,
      stillLearning: outcome.progress.stage !== 'review',
    });

    await recordAnswer(outcome.progress, {
      cardId: q.card.id,
      deckId: q.card.deckId,
      mode: d.mode,
      stage: before.stage,
      questionType,
      direction: q.direction,
      score,
      correct: outcome.correct,
      durationMs: Math.round(performance.now() - q.shownAt),
      graded,
    });
    return { correct: outcome.correct, events: outcome.events };
  }, []);

  /** Grammatik-Lektion: einzelne Aufgabe protokollieren (Lernstand ändert sich erst am Ende) */
  const logTask = useCallback(async (q: Question, result: TaskResult, graded: ReviewLog['graded'] = 'local') => {
    const d = data.current!;
    const p = progress.current.get(q.card.id)!;
    const s = summary.current;
    s.answered += 1;
    if (result.correct && result.help < 2) s.correct += 1;
    await logAnswer({
      cardId: q.card.id,
      deckId: q.card.deckId,
      mode: d.mode,
      stage: p.stage,
      questionType: result.type,
      direction: q.direction,
      score: result.score,
      correct: result.correct && (result.type === 'mc' || result.help < 2),
      durationMs: Math.round(performance.now() - q.shownAt),
      graded,
    });
  }, []);

  /** Grammatik-Lektion bzw. Auffrischen abschließen: Lernstand anwenden und speichern. */
  const finishLesson = useCallback(async (q: Extract<Question, { type: 'lesson' }>, results: TaskResult[]): Promise<LessonResult> => {
    const d = data.current!;
    const deck = d.decks.get(q.card.deckId);
    const before = progress.current.get(q.card.id)!;
    const outcome = applyLesson(before, q.kind, results, { now: new Date(), targetDate: deck?.targetDate, shortIntervals: shortIntervals(q.card) });
    progress.current.set(q.card.id, outcome.progress);
    const s = summary.current;
    if (outcome.events.includes('to-review')) s.toReview += 1;
    if (outcome.events.includes('back-to-mc')) s.backwards += 1;
    session.current = afterAnswer(session.current, { correct: outcome.passed, requeue: false, stillLearning: false });
    await saveProgress(outcome.progress);
    return { correct: outcome.passed, passed: outcome.passed, events: outcome.events, progress: outcome.progress };
  }, []);

  /** Antwort für die spätere KI-Bewertung zurückstellen (offline). Karte bleibt auf ihrer Stufe. */
  const defer = useCallback(async (q: Question, payload: OutboxPayload) => {
    const d = data.current!;
    const p = progress.current.get(q.card.id)!;
    summary.current.pending += 1;
    deferred.current.add(q.card.id);
    session.current = afterAnswer(session.current, { correct: true, requeue: false, stillLearning: false });
    await enqueueGrading({
      cardId: q.card.id,
      deckId: q.card.deckId,
      mode: d.mode,
      stage: p.stage,
      direction: q.direction,
      durationMs: Math.round(performance.now() - q.shownAt),
      payload,
    });
  }, []);

  const next = useCallback(() => showCurrent(), [showCurrent]);

  /** „Meine Antwort stimmt auch“: als Alternative speichern. */
  const acceptAsAlternative = useCallback(async (q: Question, value: string) => {
    const field = q.direction === 'de→en' ? 'en' : 'de';
    const updated = await addAlternative(q.card.id, field, value);
    if (updated) {
      cards.current.set(updated.id, updated);
      const d = data.current!;
      d.modeCards = d.modeCards.map((c) => (c.id === updated.id ? updated : c));
    }
  }, []);

  return { phase, start, submit, defer, next, acceptAsAlternative, logTask, finishLesson };
}

/**
 * Pro Runde höchstens eine Grammatik-Lektion (neues oder wieder zu lernendes Thema) – sie kommt
 * nach den fälligen Auffrischungen. So verteilt sich ein Kapitel über mehrere Tage.
 */
function oneLesson(queue: string[], cards: ReadonlyMap<string, Card>, progress: ReadonlyMap<string, CardProgress>): string[] {
  const isLesson = (id: string) => {
    const c = cards.get(id);
    const p = progress.get(id);
    return !!c && !!p && isLessonTopic(c) && lessonKind(p) === 'lesson';
  };
  const lesson = queue.find(isLesson);
  const rest = queue.filter((id) => !isLesson(id));
  return lesson ? [...rest, lesson] : rest;
}
