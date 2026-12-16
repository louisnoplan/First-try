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
  /** Falsche Antworten für Multiple Choice, eine pro Zeile */
  distractors?: string;
}
export type CardFormErrors = Partial<Record<'en' | 'de' | 'term' | 'explanation', string>>;

const cleanList = (list: string[]) => [...new Set(list.map((s) => s.trim().replace(/\s+/g, ' ')).filter(Boolean))];

export function vocabFormFromCard(c?: Extract<Card, { kind: 'vocab' }>): VocabFormValues {
  return { en: c ? [...c.en] : [''], de: c ? [...c.de] : [''], enParaphrase: c?.enParaphrase ?? '', deParaphrase: c?.deParaphrase ?? '' };
}

export function termFormFromCard(c?: Extract<Card, { kind: 'term' }>): TermFormValues {
  return { term: c?.term ?? '', explanation: c?.explanation ?? '', aliases: c?.aliases?.length ? [...c.aliases] : [], distractors: (c?.distractors ?? []).join('\n') };
}

type Result<T> = { ok: true; card: T } | { ok: false; errors: CardFormErrors };

export function validateVocabForm(v: VocabFormValues, deckId: string): Result<Extract<NewCard, { kind: 'vocab' }>> {
  const en = cleanList(v.en);
  const de = cleanList(v.de);
  const errors: CardFormErrors = {};
  if (!en.length) errors.en = 'Bitte das Wort in der Fremdsprache eingeben.';
  // Ohne Deutsch geht es nur mit Umschreibung – dann wird „Wort → Umschreibung“ abgefragt
  if (!de.length && !v.enParaphrase.trim()) errors.de = 'Bitte die deutsche Übersetzung eingeben – oder unten eine Umschreibung.';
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
  const explanation = v.explanation.trim();
  const distractors = cleanList((v.distractors ?? '').split('\n')).filter((d) => d.toLocaleLowerCase('de-DE') !== explanation.toLocaleLowerCase('de-DE'));
  return {
    ok: true,
    card: {
      kind: 'term',
      deckId,
      term: v.term.trim(),
      explanation,
      aliases: aliases.length ? aliases : undefined,
      distractors: distractors.length ? distractors : undefined,
    },
  };
}

// ─── KI-Vorschläge: nur leere Felder füllen ─────────────────────────────────

export interface VocabSuggestionValues {
  en: string[];
  de: string[];
  enParaphrase: string;
  deParaphrase: string;
}
export interface TermSuggestionValues {
  explanation: string;
  aliases: string[];
}

const isEmptyList = (l: string[]) => l.every((s) => !s.trim());

/** Füllt nur leere Felder – Eingaben werden nie überschrieben. `filled` nennt die ergänzten Felder. */
export function applyVocabSuggestion(v: VocabFormValues, s: VocabSuggestionValues): { values: VocabFormValues; filled: string[] } {
  const values = { ...v };
  const filled: string[] = [];
  if (isEmptyList(v.en) && s.en.length) (values.en = [...s.en]), filled.push('Fremdsprache');
  if (isEmptyList(v.de) && s.de.length) (values.de = [...s.de]), filled.push('Deutsch');
  if (!v.enParaphrase.trim() && s.enParaphrase.trim()) (values.enParaphrase = s.enParaphrase.trim()), filled.push('Umschreibung');
  if (!v.deParaphrase.trim() && s.deParaphrase.trim()) (values.deParaphrase = s.deParaphrase.trim()), filled.push('deutsche Paraphrase');
  return { values, filled };
}

export function applyTermSuggestion(v: TermFormValues, s: TermSuggestionValues): { values: TermFormValues; filled: string[] } {
  const values = { ...v };
  const filled: string[] = [];
  if (!v.explanation.trim() && s.explanation.trim()) (values.explanation = s.explanation.trim()), filled.push('Erklärung');
  if (isEmptyList(v.aliases) && s.aliases.length) (values.aliases = [...s.aliases]), filled.push('Synonyme');
  return { values, filled };
}

/** Welche Felder ein Vorschlag noch ergänzen könnte (leer = Knopf ausblenden). */
export function vocabSuggestable(v: VocabFormValues): boolean {
  const hasSource = !isEmptyList(v.en) || !isEmptyList(v.de);
  const hasGap = isEmptyList(v.en) || isEmptyList(v.de) || !v.enParaphrase.trim() || !v.deParaphrase.trim();
  return hasSource && hasGap;
}
export function termSuggestable(v: TermFormValues): boolean {
  return !!v.term.trim() && (!v.explanation.trim() || isEmptyList(v.aliases));
}
