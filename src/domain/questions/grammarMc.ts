import type { Card, GrammarCard } from '../types';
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
  return out;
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
}): McQuestion {
  const { card, variant, primary, fallback = [], rng } = args;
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
        { prompt: gap.sentence, promptHint: gap.hint, promptLang: 'en', answerLang: 'en' },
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
        { prompt: '', promptHint: card.name, promptLang: undefined, answerLang: 'en', explain: fix.why },
        { text: right, cardId: card.id },
        wrong,
      );
    }
    default:
      throw new Error(`Variante ${variant} ist keine Grammatik-Variante.`);
  }
}
