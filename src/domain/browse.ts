/**
 * Durchblättern: freier Modus ohne Einfluss auf den Lernfortschritt.
 * „Nochmal“ hängt die Karte ans Ende der Runde, „Gewusst“ geht weiter.
 */
export interface BrowseState {
  queue: string[];
  index: number;
  /** Karten, die mindestens einmal mit „Nochmal“ markiert wurden */
  again: string[];
}

export const startBrowse = (ids: string[]): BrowseState => ({ queue: [...ids], index: 0, again: [] });

export const browseCurrent = (s: BrowseState): string | undefined => s.queue[s.index];

export const browseFinished = (s: BrowseState): boolean => s.index >= s.queue.length;

export function browseAnswer(s: BrowseState, known: boolean): BrowseState {
  const id = browseCurrent(s);
  if (id === undefined) return s;
  if (known) return { ...s, index: s.index + 1 };
  return {
    queue: [...s.queue, id],
    index: s.index + 1,
    again: s.again.includes(id) ? s.again : [...s.again, id],
  };
}

/** Einzigartige Karten der Runde */
export const browseTotal = (s: BrowseState): number => new Set(s.queue).size;
