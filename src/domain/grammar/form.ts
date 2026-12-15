import type { NewCard } from '@/data/repositories/types';
import type { GrammarCard, GrammarExample, GrammarGap, GrammarTranslation } from '../types';

/**
 * Formular für Grammatik-Themen. Beispiele und Übungen werden zeilenweise
 * bearbeitet, Spalten mit „|“ getrennt, Alternativen mit „;“.
 */
export interface GrammarFormValues {
  name: string;
  use: string;
  form: string;
  signalWords: string;
  /** Satz | Übersetzung */
  examples: string;
  /** Satz mit ___ | Lösung(en) | falsche Auswahl (optional) | Hinweis (optional) */
  gaps: string;
  /** Deutscher Satz | Übersetzung(en) */
  translate: string;
}

export type GrammarFormErrors = Partial<Record<keyof GrammarFormValues, string>>;

const list = (s: string | undefined, sep = ';') =>
  [...new Set((s ?? '').split(sep).map((x) => x.trim().replace(/\s+/g, ' ')).filter(Boolean))];
const lines = (s: string) =>
  s
    .split('\n')
    .map((l) => l.trim())
    .filter(Boolean);
const cols = (line: string) => line.split('|').map((c) => c.trim());

export function grammarFormFromCard(c?: GrammarCard): GrammarFormValues {
  return {
    name: c?.name ?? '',
    use: c?.use ?? '',
    form: c?.form ?? '',
    signalWords: c?.signalWords?.join(', ') ?? '',
    examples: (c?.examples ?? []).map((e) => (e.translation ? `${e.sentence} | ${e.translation}` : e.sentence)).join('\n'),
    gaps: (c?.gaps ?? [])
      .map((g) => {
        const parts = [g.sentence, g.answer.join('; ')];
        if (g.options?.length || g.hint) parts.push((g.options ?? []).join('; '));
        if (g.hint) parts.push(g.hint);
        return parts.join(' | ');
      })
      .join('\n'),
    translate: (c?.translate ?? []).map((t) => `${t.de} | ${t.answer.join('; ')}`).join('\n'),
  };
}

type Result = { ok: true; card: Extract<NewCard, { kind: 'grammar' }> } | { ok: false; errors: GrammarFormErrors };

export function validateGrammarForm(v: GrammarFormValues, deckId: string): Result {
  const errors: GrammarFormErrors = {};
  if (!v.name.trim()) errors.name = 'Bitte einen Namen eingeben, z. B. „Simple Present“.';
  if (!v.use.trim()) errors.use = 'Bitte kurz beschreiben, wofür man es benutzt.';
  if (!v.form.trim()) errors.form = 'Bitte beschreiben, wie es gebildet wird.';

  const examples: GrammarExample[] = lines(v.examples).map((l) => {
    const [sentence = '', translation] = cols(l);
    return { sentence, ...(translation && { translation }) };
  });

  const gaps: GrammarGap[] = [];
  lines(v.gaps).forEach((l, i) => {
    const [sentence = '', answers, options, hint] = cols(l);
    const answer = list(answers);
    if (!/_{2,}/.test(sentence)) errors.gaps ??= `Zeile ${i + 1}: Die Lücke fehlt – schreib „___“ an die Stelle.`;
    else if (!answer.length) errors.gaps ??= `Zeile ${i + 1}: Die Lösung fehlt (nach dem ersten „|“).`;
    else {
      const wrong = list(options).filter((o) => !answer.some((a) => a.toLowerCase() === o.toLowerCase()));
      gaps.push({ sentence, answer, ...(wrong.length && { options: wrong }), ...(hint && { hint }) });
    }
  });

  const translate: GrammarTranslation[] = [];
  lines(v.translate).forEach((l, i) => {
    const [de = '', answers] = cols(l);
    const answer = list(answers);
    if (!de || !answer.length) errors.translate ??= `Zeile ${i + 1}: Format „Deutscher Satz | Übersetzung“.`;
    else translate.push({ de, answer });
  });

  if (Object.keys(errors).length) return { ok: false, errors };
  const signalWords = list(v.signalWords, ',');
  return {
    ok: true,
    card: {
      kind: 'grammar',
      deckId,
      name: v.name.trim(),
      use: v.use.trim(),
      form: v.form.trim(),
      signalWords: signalWords.length ? signalWords : undefined,
      examples: examples.length ? examples : undefined,
      gaps: gaps.length ? gaps : undefined,
      translate: translate.length ? translate : undefined,
    },
  };
}
