import Anthropic from '@anthropic-ai/sdk';
import { z } from 'zod';
import { DEFAULT_MODEL, askStructured } from './claude.js';
import { ApiError } from './http.js';
import {
  CARDS_TERM_SYSTEM,
  SUGGEST_TERM_SYSTEM,
  cardsUserText,
  cardsVocabSystem,
  suggestUserMessage,
  suggestVocabSystem,
} from './prompts.js';
import type { CardsFromSourceRequest, CardsFromSourceResponse, GeneratedCard, SuggestRequest, SuggestResponse } from './schemas.js';

export interface Assistant {
  suggest(r: SuggestRequest): Promise<SuggestResponse>;
  cardsFromSource(r: CardsFromSourceRequest): Promise<CardsFromSourceResponse>;
}

const vocabSuggestOutput = z.object({
  en: z.array(z.string()),
  de: z.array(z.string()),
  enParaphrase: z.string(),
  deParaphrase: z.string(),
});
const termSuggestOutput = z.object({ explanation: z.string(), aliases: z.array(z.string()) });

const vocabCardsOutput = z.object({
  cards: z.array(
    z.object({ en: z.array(z.string()), de: z.array(z.string()), enParaphrase: z.string().nullable(), deParaphrase: z.string().nullable() }),
  ),
  note: z.string(),
});
const termCardsOutput = z.object({
  cards: z.array(z.object({ term: z.string(), explanation: z.string(), aliases: z.array(z.string()) })),
  note: z.string(),
});

const clean = (s: string | null | undefined) => (s ?? '').trim().replace(/\s+/g, ' ');
const cleanList = (l: string[], max: number) => [...new Set(l.map(clean).filter(Boolean))].slice(0, max);
const optional = (s: string | null | undefined) => clean(s) || undefined;

/** Bereinigt die Karten der KI: leere/doppelte raus, höchstens `max`. */
export function tidyCards(cards: GeneratedCard[], max: number): GeneratedCard[] {
  const seen = new Set<string>();
  const out: GeneratedCard[] = [];
  for (const c of cards) {
    let card: GeneratedCard | undefined;
    if (c.kind === 'vocab') {
      const en = cleanList(c.en, 3);
      const de = cleanList(c.de, 3);
      if (en.length && de.length) card = { kind: 'vocab', en, de, enParaphrase: optional(c.enParaphrase), deParaphrase: optional(c.deParaphrase) };
    } else {
      const term = clean(c.term);
      const explanation = (c.explanation ?? '').trim();
      const aliases = cleanList(c.aliases ?? [], 3).filter((a) => a.toLowerCase() !== term.toLowerCase());
      if (term && explanation) card = { kind: 'term', term, explanation, aliases: aliases.length ? aliases : undefined };
    }
    if (!card) continue;
    const key = (card.kind === 'vocab' ? (card.en[0] ?? '') : card.term).toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    out.push(card);
    if (out.length >= max) break;
  }
  return out;
}

export function claudeAssistant(client: Anthropic, model: string): Assistant {
  return {
    async suggest(r) {
      const content = suggestUserMessage(r);
      if (r.mode === 'vocab') {
        const out = await askStructured(client, { model, system: suggestVocabSystem(r.language), content, schema: vocabSuggestOutput, what: 'den Vorschlag' });
        return { mode: 'vocab', en: cleanList(out.en, 3), de: cleanList(out.de, 3), enParaphrase: clean(out.enParaphrase), deParaphrase: clean(out.deParaphrase) };
      }
      const out = await askStructured(client, { model, system: SUGGEST_TERM_SYSTEM, content, schema: termSuggestOutput, what: 'den Vorschlag' });
      return { mode: 'term', explanation: out.explanation.trim(), aliases: cleanList(out.aliases, 3) };
    },

    async cardsFromSource(r) {
      const blocks: Anthropic.ContentBlockParam[] = [];
      if (r.file) {
        blocks.push(
          r.file.mediaType === 'application/pdf'
            ? { type: 'document', source: { type: 'base64', media_type: 'application/pdf', data: r.file.data } }
            : { type: 'image', source: { type: 'base64', media_type: r.file.mediaType, data: r.file.data } },
        );
      }
      blocks.push({ type: 'text', text: cardsUserText(r) });
      const common = { model, content: blocks, maxTokens: 16_000, what: 'die Kartenerstellung' } as const;
      if (r.mode === 'vocab') {
        const out = await askStructured(client, { ...common, system: cardsVocabSystem(r.language), schema: vocabCardsOutput });
        const cards = out.cards.map((c): GeneratedCard => ({ kind: 'vocab', en: c.en, de: c.de, enParaphrase: c.enParaphrase ?? undefined, deParaphrase: c.deParaphrase ?? undefined }));
        return { cards: tidyCards(cards, r.maxCards), note: out.note.trim() };
      }
      const out = await askStructured(client, { ...common, system: CARDS_TERM_SYSTEM, schema: termCardsOutput });
      const cards = out.cards.map((c): GeneratedCard => ({ kind: 'term', ...c }));
      return { cards: tidyCards(cards, r.maxCards), note: out.note.trim() };
    },
  };
}

let shared: Assistant | undefined;

/** Modell für den Assistenten: CLAUDE_MODEL_ASSISTANT, sonst CLAUDE_MODEL, sonst das günstige Standardmodell. */
export function assistantFromEnv(env = process.env): Assistant {
  if (!env.ANTHROPIC_API_KEY) throw new ApiError('not_configured', 'Der Server ist noch nicht eingerichtet (ANTHROPIC_API_KEY fehlt).');
  shared ??= claudeAssistant(
    new Anthropic({ apiKey: env.ANTHROPIC_API_KEY, maxRetries: 1, timeout: 240_000 }),
    env.CLAUDE_MODEL_ASSISTANT || env.CLAUDE_MODEL || DEFAULT_MODEL,
  );
  return shared;
}
