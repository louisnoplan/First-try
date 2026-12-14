import type { NewCard } from '@/data/repositories/types';
import type { Card } from './types';

export interface VocabFormValues {
  en: string[];
  de: string[];
  enParaphrase: string;
  deParaphrase: string;
}
export interface TermFormValues {
  term: string;
  explanation: string;
  aliases: string[];
}
export type CardFormErrors = Partial<Record<'en' | 'de' | 'term' | 'explanation', string>>;

const cleanList = (list: string[]) => [...new Set(list.map((s) => s.trim().replace(/\s+/g, ' ')).filter(Boolean))];

export function vocabFormFromCard(c?: Extract<Card, { kind: 'vocab' }>): VocabFormValues {
  return { en: c ? [...c.en] : [''], de: c ? [...c.de] : [''], enParaphrase: c?.enParaphrase ?? '', deParaphrase: c?.deParaphrase ?? '' };
}

export function termFormFromCard(c?: Extract<Card, { kind: 'term' }>): TermFormValues {
  return { term: c?.term ?? '', explanation: c?.explanation ?? '', aliases: c?.aliases?.length ? [...c.aliases] : [] };
}

type Result<T> = { ok: true; card: T } | { ok: false; errors: CardFormErrors };

export function validateVocabForm(v: VocabFormValues, deckId: string): Result<Extract<NewCard, { kind: 'vocab' }>> {
  const en = cleanList(v.en);
  const de = cleanList(v.de);
  const errors: CardFormErrors = {};
  if (!en.length) errors.en = 'Bitte das englische Wort eingeben.';
  if (!de.length) errors.de = 'Bitte die deutsche Übersetzung eingeben.';
  if (Object.keys(errors).length) return { ok: false, errors };
  return {
    ok: true,
    card: {
      kind: 'vocab',
      deckId,
      en,
      de,
      enParaphrase: v.enParaphrase.trim() || undefined,
      deParaphrase: v.deParaphrase.trim() || undefined,
    },
  };
}

export function validateTermForm(v: TermFormValues, deckId: string): Result<Extract<NewCard, { kind: 'term' }>> {
  const errors: CardFormErrors = {};
  if (!v.term.trim()) errors.term = 'Bitte den Begriff eingeben.';
  if (!v.explanation.trim()) errors.explanation = 'Bitte eine Erklärung eingeben.';
  if (Object.keys(errors).length) return { ok: false, errors };
  const aliases = cleanList(v.aliases);
  return {
    ok: true,
    card: { kind: 'term', deckId, term: v.term.trim(), explanation: v.explanation.trim(), aliases: aliases.length ? aliases : undefined },
  };
}
