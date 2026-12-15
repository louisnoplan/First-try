/**
 * Lokale (offline) Prüfung einer getippten Übersetzung.
 *
 * - Groß-/Kleinschreibung zählt (Entscheidung: gehört zur Rechtschreibung)
 * - tolerant bei Leerraum, typografischen Apostrophen/Anführungszeichen und Satzzeichen am Ende
 * - optional: „to “ vor englischen Verben, Artikel (der/die/das/ein…, a/an/the)
 * - kein Treffer ⇒ „no-match“: dann entscheidet die KI (Synonym? Rechtschreibung?)
 */

/** Sprachcode (z. B. „en“, „fr“); bestimmt, welche Artikel optional sind */
export type Lang = string;

export type LocalVerdict =
  | { result: 'correct'; match: string }
  /** Nur Groß-/Kleinschreibung falsch ⇒ falsch, mit Hinweis */
  | { result: 'case'; match: string }
  /** Kein lokaler Treffer – Synonym oder Fehler; `closest` = ähnlichste akzeptierte Form */
  | { result: 'no-match'; closest: string; distance: number }
  | { result: 'empty' };

const ARTICLES: Record<string, RegExp> = {
  en: /^(?:to|a|an|the)\s+/i,
  de: /^(?:der|die|das|den|dem|des|ein|eine|einen|einem|einer|eines)\s+/i,
  fr: /^(?:(?:le|la|les|un|une|des)\s+|l['’]\s*)/i,
  es: /^(?:el|la|los|las|un|una|unos|unas)\s+/i,
  it: /^(?:(?:il|lo|la|i|gli|le|un|uno|una)\s+|(?:l|un)['’]\s*)/i,
  pt: /^(?:o|a|os|as|um|uma)\s+/i,
  nl: /^(?:de|het|een)\s+/i,
};

export function normalizeAnswer(s: string): string {
  return s
    .normalize('NFC')
    .replace(/[‘’‚′`´]/g, "'")
    .replace(/[“”„«»]/g, '"')
    .replace(/\s+/g, ' ')
    .trim()
    .replace(/^["']+|["']+$/g, '')
    .replace(/[.!?;,]+$/, '')
    .trim();
}

/** Entfernt optionale Wörter am Anfang (auch mehrere, z. B. „to the“ – selten, aber harmlos). */
function core(s: string, lang: Lang): string {
  let out = normalizeAnswer(s);
  for (let i = 0; i < 2; i++) {
    const articles = ARTICLES[lang];
    if (!articles) break;
    const next = out.replace(articles, '');
    if (next === out || !next) break;
    out = next;
  }
  return out;
}

export function levenshtein(a: string, b: string): number {
  if (a === b) return 0;
  const prev = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    let diag = prev[0]!;
    prev[0] = i;
    for (let j = 1; j <= b.length; j++) {
      const tmp = prev[j]!;
      prev[j] = Math.min(prev[j]! + 1, prev[j - 1]! + 1, diag + (a[i - 1] === b[j - 1] ? 0 : 1));
      diag = tmp;
    }
  }
  return prev[b.length]!;
}

export function checkTranslation(input: string, accepted: readonly string[], lang: Lang): LocalVerdict {
  const given = core(input, lang);
  if (!given) return { result: 'empty' };

  for (const a of accepted) if (core(a, lang) === given) return { result: 'correct', match: a };

  const lower = given.toLocaleLowerCase(lang || undefined);
  for (const a of accepted) if (core(a, lang).toLocaleLowerCase(lang || undefined) === lower) return { result: 'case', match: a };

  let closest = accepted[0] ?? '';
  let distance = Infinity;
  for (const a of accepted) {
    const d = levenshtein(core(a, lang).toLocaleLowerCase(lang || undefined), lower);
    if (d < distance) [closest, distance] = [a, d];
  }
  return { result: 'no-match', closest, distance };
}
