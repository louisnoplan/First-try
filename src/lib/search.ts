/** Normalisiert Text für die Suche: klein, ohne Akzente, ß→ss, Leerraum vereinheitlicht. */
export function normalizeForSearch(s: string): string {
  return s
    .toLocaleLowerCase('de-DE')
    .normalize('NFD')
    .replace(/\p{Diacritic}/gu, '')
    .replace(/ß/g, 'ss')
    .replace(/\s+/g, ' ')
    .trim();
}

/** Alle Suchwörter müssen in einem der Felder vorkommen (Reihenfolge egal). */
export function matchesSearch(query: string, fields: (string | undefined)[]): boolean {
  const terms = normalizeForSearch(query).split(' ').filter(Boolean);
  if (terms.length === 0) return true;
  const haystack = normalizeForSearch(fields.filter(Boolean).join(' '));
  return terms.every((t) => haystack.includes(t));
}
