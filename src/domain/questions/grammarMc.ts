import type { Card, GrammarCard, TaskHelp } from '../types';
import { MC_OPTIONS, type McOption, type McQuestion, type McVariant } from './mc';
import { pickOne, shuffle, type Rng } from '@/lib/random';
import { strictSentence } from '../grammar/tasks';

/**
 * Multiple Choice für Grammatik-Themen („Zuordnen“):
 * - Regel → Verwendung, Verwendung → Regel, Beispielsatz → Regel (falsche Optionen aus anderen Themen)
 * - Lückensatz → richtige Form (falsche Optionen aus der Datei)
 * - Welcher Satz ist richtig? (richtige Fassung eines Fehlers gegen die falschen Sätze des Themas)
 */

const lc = (s: string) => s.toLocaleLowerCase('de-DE').replace(/\s+/g, ' ').trim();
const grammarOnly = (pool: readonly Card[], self: GrammarCard) =>
  pool.filter((c): c is GrammarCard => c.kind === 'grammar' && c.id !== self.id && lc(c.name) !== lc(self.name));

/** Welche Varianten sind für dieses Thema möglich? */
export function grammarMcVariants(card: GrammarCard, primary: readonly Card[], fallback: readonly Card[] = []): McVariant[] {
  const others = grammarOnly([...primary, ...fallback], card);
  const out: McVariant[] = [];
  if (others.length >= 1) {
    out.push('grammar-use', 'grammar-name-for-use');
    if (card.examples?.length) out.push('grammar-example');
  }
  if (card.gaps?.some((g) => g.options?.length)) out.push('grammar-gap');
  if (fixesForMc(card).length) out.push('grammar-fix');
  if (card.choices?.length) out.push('grammar-choice');
  // Neu im geführten Ablauf – alte Themen behalten ihre bisherige Mischung
  if (card.learnType && fixesForMc(card).length && rightSentences(card).length >= 1) out.push('grammar-find-error');
  if ((card.pairs?.length ?? 0) >= 2) out.push('grammar-pair');
  return out;
}

/** Richtige Sätze des Themas (für „Welcher Satz ist falsch?“) */
function rightSentences(card: GrammarCard, except?: string): string[] {
  const wrongs = new Set((card.fixes ?? []).map((f) => strictSentence(f.wrong)));
  const all = [...(card.fixes ?? []).filter((f) => !f.task).map((f) => f.correct[0]!), ...(card.examples ?? []).map((e) => e.sentence)];
  const seen = new Set<string>();
  return all.filter((x) => {
    const k = strictSentence(x);
    if (seen.has(k) || wrongs.has(k) || x === except) return false;
    seen.add(k);
    return true;
  });
}

/** Fehler ohne Umform-Anweisung eignen sich für „Welcher Satz ist richtig?“ */
const fixesForMc = (card: GrammarCard) => (card.fixes ?? []).filter((f) => !f.task && f.correct.length);

/** Wählt eine Variante (Lücken-, Fehler- und Beispielsätze etwas häufiger, weil näher an der Anwendung). */
export function chooseGrammarVariant(variants: McVariant[], rng: Rng): McVariant | undefined {
  if (!variants.length) return undefined;
  const weighted = variants.flatMap((v) => (v === 'grammar-gap' || v === 'grammar-example' || v === 'grammar-fix' ? [v, v] : [v]));
  return pickOne(weighted, rng);
}

function distractors(card: GrammarCard, primary: readonly Card[], fallback: readonly Card[], value: (c: GrammarCard) => string, rng: Rng): McOption[] {
  const used = new Set([lc(value(card))]);
  const out: McOption[] = [];
  for (const pool of [primary, fallback]) {
    for (const c of shuffle(grammarOnly(pool, card), rng)) {
      if (out.length >= MC_OPTIONS - 1) break;
      const v = value(c);
      if (!v || used.has(lc(v))) continue;
      used.add(lc(v));
      out.push({ text: v, cardId: c.id });
    }
  }
  return out;
}

export function buildGrammarMc(args: {
  card: GrammarCard;
  variant: McVariant;
  primary: readonly Card[];
  fallback?: readonly Card[];
  rng: Rng;
  /** Abschlusstest: keinen Hinweis auf die Regel zeigen */
  hideRule?: boolean;
  /** Begründungen auf Deutsch zeigen (Einstellung „Erklärungen auf Deutsch“) */
  de?: boolean;
}): McQuestion {
  const { card, variant, primary, fallback = [], rng, hideRule = false, de = false } = args;
  const why = (item: { why?: string; whyDe?: string }) => (de && item.whyDe ? item.whyDe : item.why);
  const help = (item: TaskHelp): Pick<McQuestion, 'help'> => (item.tip || item.step !== undefined ? { help: { tip: item.tip, step: item.step } } : {});
  const base = { cardId: card.id, variant, direction: 'grammar' as const };
  const finish = (q: Omit<McQuestion, 'options' | 'correctIndex' | 'cardId' | 'variant' | 'direction'>, correct: McOption, wrong: McOption[]): McQuestion => {
    const options = shuffle([{ ...correct, correct: true }, ...wrong], rng);
    return { ...base, ...q, options, correctIndex: options.findIndex((o) => o.correct) };
  };

  switch (variant) {
    case 'grammar-use':
      return finish(
        { prompt: card.name, promptLang: undefined, answerLang: 'de' },
        { text: card.use, cardId: card.id },
        distractors(card, primary, fallback, (c) => c.use, rng),
      );
    case 'grammar-name-for-use':
      return finish(
        { prompt: card.use, promptLang: 'de', answerLang: undefined },
        { text: card.name, cardId: card.id },
        distractors(card, primary, fallback, (c) => c.name, rng),
      );
    case 'grammar-example': {
      const ex = pickOne(card.examples ?? [], rng);
      if (!ex) throw new Error('Kein Beispielsatz.');
      return finish(
        { prompt: ex.sentence, promptHint: ex.translation, promptLang: 'en', answerLang: undefined },
        { text: card.name, cardId: card.id },
        distractors(card, primary, fallback, (c) => c.name, rng),
      );
    }
    case 'grammar-gap': {
      const gap = pickOne((card.gaps ?? []).filter((g) => g.options?.length), rng);
      if (!gap) throw new Error('Kein Lückensatz mit Auswahl.');
      // Exakter Vergleich: Optionen, die sich nur in Groß/Klein unterscheiden, bleiben erhalten (strenge Themen)
      const used = new Set(gap.answer.map(strictSentence));
      const wrong: McOption[] = [];
      for (const o of shuffle(gap.options ?? [], rng)) {
        if (wrong.length >= MC_OPTIONS - 1 || used.has(strictSentence(o))) continue;
        used.add(strictSentence(o));
        wrong.push({ text: o, cardId: card.id });
      }
      return finish(
        { prompt: gap.sentence, promptHint: gap.hint, promptLang: 'en', answerLang: 'en', ...help(gap) },
        { text: gap.answer[0]!, cardId: card.id },
        wrong,
      );
    }
    case 'grammar-fix': {
      const fixes = fixesForMc(card);
      const fix = pickOne(fixes, rng);
      if (!fix) throw new Error('Kein Fehlersatz.');
      const right = pickOne(fix.correct, rng)!;
      // Falsch: der Fehler selbst, dazu falsche Sätze anderer Fehler des Themas
      const used = new Set([...fix.correct.map(strictSentence)]);
      const wrong: McOption[] = [];
      for (const w of [fix.wrong, ...shuffle(fixes.filter((f) => f !== fix).map((f) => f.wrong), rng)]) {
        if (wrong.length >= MC_OPTIONS - 1 || used.has(strictSentence(w))) continue;
        used.add(strictSentence(w));
        wrong.push({ text: w, cardId: card.id });
      }
      return finish(
        { prompt: '', promptHint: hideRule ? undefined : card.name, promptLang: undefined, answerLang: 'en', explain: why(fix), ...help(fix) },
        { text: right, cardId: card.id },
        wrong,
      );
    }
    case 'grammar-choice': {
      const choice = pickOne(card.choices ?? [], rng);
      if (!choice) throw new Error('Keine A-oder-B-Aufgabe.');
      const correctIndex = choice.options.findIndex((o) => strictSentence(o) === strictSentence(choice.answer));
      const options: McOption[] = choice.options.map((o, i) => ({ text: o, cardId: card.id, ...(i === correctIndex && { correct: true }) }));
      // Begründung: eigene falsche Gründe, sonst die Gründe anderer A-oder-B-Aufgaben des Themas
      const own = de && choice.whyDe ? (choice.reasonsDe ?? []) : (choice.reasons ?? []);
      const right = why(choice)!;
      const wrongReasons = [...own, ...shuffle((card.choices ?? []).map((c) => why(c)!), rng)].filter(
        (r, i, all) => lc(r) !== lc(right) && all.findIndex((x) => lc(x) === lc(r)) === i,
      );
      const reasons = shuffle<McOption>([{ text: right, cardId: card.id, correct: true }, ...wrongReasons.slice(0, 2).map((text) => ({ text, cardId: card.id }))], rng);
      const withReason = reasons.length >= 2;
      return {
        ...base,
        prompt: choice.sentence,
        promptLang: 'en',
        answerLang: 'en',
        options,
        correctIndex,
        ...(withReason
          ? { second: { options: reasons, correctIndex: reasons.findIndex((r) => r.correct) }, secondLabels: ['1. Was passt?', '2. Warum?'] as [string, string] }
          : {}),
        explain: right,
        ...help(choice),
      };
    }
    case 'grammar-find-error': {
      const fix = pickOne(fixesForMc(card), rng);
      if (!fix) throw new Error('Kein Fehlersatz.');
      const right = shuffle(rightSentences(card), rng).slice(0, MC_OPTIONS - 1);
      if (!right.length) throw new Error('Keine richtigen Sätze zum Vergleich.');
      return finish(
        {
          prompt: '',
          promptHint: hideRule ? undefined : card.name,
          promptLang: undefined,
          answerLang: 'en',
          explain: [`Richtig: ${fix.correct[0]}`, why(fix)].filter(Boolean).join(' – '),
          ...help(fix),
        },
        { text: fix.wrong, cardId: card.id },
        right.map((text) => ({ text, cardId: card.id })),
      );
    }
    case 'grammar-pair': {
      const pair = pickOne(card.pairs ?? [], rng);
      if (!pair) throw new Error('Keine Karteikarte.');
      const used = new Set([lc(pair.back)]);
      const wrong: McOption[] = [];
      for (const p of shuffle(card.pairs ?? [], rng)) {
        if (wrong.length >= MC_OPTIONS - 1 || used.has(lc(p.back))) continue;
        used.add(lc(p.back));
        wrong.push({ text: p.back, cardId: card.id });
      }
      return finish({ prompt: pair.front, promptLang: 'en', answerLang: 'en', ...help(pair) }, { text: pair.back, cardId: card.id }, wrong);
    }
    default:
      throw new Error(`Variante ${variant} ist keine Grammatik-Variante.`);
  }
}
