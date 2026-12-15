import type { Card, Direction, TermCard, VocabCard } from '../types';
import { shuffle, type Rng } from '@/lib/random';

export type McVariant =
  | 'de→en-word'
  | 'de→en-paraphrase'
  | 'en→de-word'
  | 'term→expl'
  /** Grammatik: Name gezeigt ⇒ passende Verwendung wählen */
  | 'grammar-use'
  /** Grammatik: Verwendung gezeigt ⇒ passende Regel wählen */
  | 'grammar-name-for-use'
  /** Grammatik: Beispielsatz gezeigt ⇒ passende Regel wählen */
  | 'grammar-example'
  /** Grammatik: Lückensatz ⇒ richtige Form wählen */
  | 'grammar-gap';

export interface McOption {
  text: string;
  /** Karte, aus der die Option stammt (für spätere „Verwechslungs“-Auswertung) */
  cardId: string;
  /** Diese Option ist richtig (sonst: gleiche Karte wie die Frage) */
  correct?: boolean;
}

export interface McQuestion {
  cardId: string;
  variant: McVariant;
  direction: Direction;
  prompt: string;
  /** Zusatz unter der Frage, z. B. Grundform bei Lückensätzen */
  promptHint?: string;
  promptLang: 'en' | 'de' | undefined;
  answerLang: 'en' | 'de' | undefined;
  options: McOption[];
  correctIndex: number;
}

export const MC_OPTIONS = 4;
/** Mindestzahl anderer Karten mit Paraphrase, damit die Paraphrasen-Variante sinnvoll ist */
const MIN_PARAPHRASE_DISTRACTORS = MC_OPTIONS - 1;

const lc = (s: string) => s.toLocaleLowerCase('de-DE').trim();

/** Wählt die MC-Variante. DE→EN mit Paraphrase in ca. der Hälfte der Fälle. */
export function chooseMcVariant(card: Card, direction: Direction, pool: readonly Card[], rng: Rng): McVariant {
  if (card.kind === 'term') return 'term→expl';
  if (card.kind === 'grammar') throw new Error('Grammatik: buildGrammarMc verwenden.');
  if (direction === 'en→de') return 'en→de-word';
  if (card.enParaphrase) {
    const others = pool.filter((c) => c.id !== card.id && c.kind === 'vocab' && c.enParaphrase).length;
    if (others >= MIN_PARAPHRASE_DISTRACTORS && rng() < 0.5) return 'de→en-paraphrase';
  }
  return 'de→en-word';
}

/** Antworttext(e) einer Karte für eine Variante: [Anzeige, alle als gleichwertig geltenden Formen] */
function answerOf(card: Card, variant: McVariant): { shown: string; all: string[] } | null {
  if (card.kind === 'grammar') return null;
  if (card.kind === 'term') {
    return variant === 'term→expl' ? { shown: card.explanation, all: [card.explanation] } : null;
  }
  const v = card as VocabCard;
  switch (variant) {
    case 'de→en-word':
      return { shown: v.en[0]!, all: v.en };
    case 'en→de-word':
      return { shown: v.de[0]!, all: v.de };
    case 'de→en-paraphrase':
      return v.enParaphrase ? { shown: v.enParaphrase, all: [v.enParaphrase] } : null;
    default:
      return null;
  }
}

/** Formen der Fragenseite: Karten, die hier überlappen, wären ebenfalls eine richtige Antwort. */
function promptForms(card: Card, variant: McVariant): string[] {
  if (card.kind === 'grammar') return [card.name];
  if (card.kind === 'term') return [card.term, ...(card.aliases ?? [])];
  return variant === 'en→de-word' ? card.en : card.de;
}

function promptOf(card: Card, variant: McVariant): { text: string; lang: 'en' | 'de' | undefined } {
  if (card.kind === 'grammar') return { text: card.name, lang: undefined };
  if (card.kind === 'term') return { text: (card as TermCard).term, lang: undefined };
  const v = card as VocabCard;
  return variant === 'en→de-word' ? { text: v.en.join(', '), lang: 'en' } : { text: v.de.join(', '), lang: 'de' };
}

/**
 * Baut eine Multiple-Choice-Frage. Falsche Optionen kommen bevorzugt aus
 * `primary` (gleicher Stapel), nur bei Bedarf aus `fallback` (andere Stapel
 * desselben Modus). Keine Option darf ebenfalls korrekt sein. Bevorzugt
 * werden Antworten ähnlicher Länge (weniger leicht zu erraten).
 */
export function buildMcQuestion(args: {
  card: Card;
  direction: Direction;
  variant: McVariant;
  primary: readonly Card[];
  fallback?: readonly Card[];
  rng: Rng;
}): McQuestion {
  const { card, direction, variant, primary, fallback = [], rng } = args;
  const correct = answerOf(card, variant);
  if (!correct) throw new Error(`Variante ${variant} passt nicht zur Karte.`);

  const blocked = new Set(correct.all.map(lc));
  const promptBlocked = new Set(promptForms(card, variant).map(lc));
  // Gleiche Frage-Seite (z. B. „agreement“ heißt auch „Vertrag“) ⇒ wäre ebenfalls richtig
  const samePrompt = (c: Card) => promptForms(c, variant).some((x) => promptBlocked.has(lc(x)));
  const targetLen = correct.shown.length;

  const pick = (pool: readonly Card[], need: number, used: Set<string>): McOption[] => {
    const scored: { opt: McOption; score: number }[] = [];
    for (const c of pool) {
      if (c.id === card.id || c.kind !== card.kind || samePrompt(c)) continue;
      const a = answerOf(c, variant);
      if (!a) continue;
      // Konflikt: eine ihrer Formen gilt auch hier als richtig
      if (a.all.some((x) => blocked.has(lc(x)))) continue;
      if (used.has(lc(a.shown))) continue;
      const lenDiff = Math.abs(a.shown.length - targetLen) / Math.max(targetLen, a.shown.length, 1);
      scored.push({ opt: { text: a.shown, cardId: c.id }, score: lenDiff + rng() * 0.6 });
    }
    scored.sort((x, y) => x.score - y.score);
    const out: McOption[] = [];
    for (const s of scored) {
      if (out.length >= need) break;
      if (used.has(lc(s.opt.text))) continue;
      used.add(lc(s.opt.text));
      out.push(s.opt);
    }
    return out;
  };

  const used = new Set([lc(correct.shown)]);
  const distractors = pick(primary, MC_OPTIONS - 1, used);
  if (distractors.length < MC_OPTIONS - 1) distractors.push(...pick(fallback, MC_OPTIONS - 1 - distractors.length, used));

  const options = shuffle([{ text: correct.shown, cardId: card.id }, ...distractors], rng);
  const prompt = promptOf(card, variant);
  return {
    cardId: card.id,
    variant,
    direction,
    prompt: prompt.text,
    promptLang: prompt.lang,
    answerLang: card.kind === 'term' ? undefined : variant === 'en→de-word' ? 'de' : 'en',
    options,
    correctIndex: options.findIndex((o) => o.cardId === card.id),
  };
}
