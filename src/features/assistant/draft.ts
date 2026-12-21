/**
 * Entwurf des Assistenten: von der KI vorgeschlagene Karten, die vor dem
 * Speichern noch geprüft und bearbeitet werden. Liegt im localStorage, damit
 * nichts verloren geht, wenn man die Seite kurz verlässt (KI-Aufrufe kosten Geld).
 */
import { validateTermForm, validateVocabForm } from '@/domain/cardForm';
import type { NewCard } from '@/data/repositories';
import type { Card } from '@/domain/types';
import type { GeneratedCard } from '@/data/assistant';

export type DraftFields =
  | { kind: 'vocab'; en: string; de: string; enParaphrase: string; deParaphrase: string }
  | { kind: 'term'; term: string; explanation: string; aliases: string };

/** Der Assistent erstellt nur Vokabeln und Begriffe – Grammatik kommt aus der Bibliothek. */
export type AssistantMode = 'vocab' | 'terms';

export interface DraftCard {
  id: string;
  selected: boolean;
  /** Gibt es (vorne gleich) schon im Zielstapel */
  duplicate: boolean;
  fields: DraftFields;
}

export type DraftTarget = { kind: 'existing'; deckId: string } | { kind: 'new'; name: string };

export interface Draft {
  mode: AssistantMode;
  /** Sprache (Vokabeln) */
  language?: string;
  target: DraftTarget;
  source: string;
  note: string;
  cards: DraftCard[];
}

const KEY = 'karteikarten-assistent-entwurf';

export function loadDraft(): Draft | undefined {
  try {
    const raw = localStorage.getItem(KEY);
    if (!raw) return undefined;
    const d = JSON.parse(raw) as Draft;
    // Alte Grammatik-Entwürfe lassen sich nicht mehr speichern
    return d.mode === 'vocab' || d.mode === 'terms' ? d : undefined;
  } catch {
    return undefined;
  }
}
export function saveDraft(d: Draft | undefined) {
  try {
    if (d) localStorage.setItem(KEY, JSON.stringify(d));
    else localStorage.removeItem(KEY);
  } catch {
    /* Speicher voll/gesperrt – Entwurf bleibt nur im Speicher */
  }
}

const norm = (s: string) => s.toLocaleLowerCase('de-DE').replace(/\s+/g, ' ').trim();
const splitList = (s: string) => s.split(/[,;]/).map((x) => x.trim()).filter(Boolean);

/** Vorderseite (für Duplikate und als Kontext für die KI) */
export function frontOf(c: Card | GeneratedCard): string {
  return c.kind === 'vocab' ? (c.en[0] ?? '') : c.kind === 'grammar' ? c.name : c.term;
}

export function draftFromGenerated(cards: GeneratedCard[], existing: Card[], newId: () => string): DraftCard[] {
  const fronts = new Set(existing.map((c) => norm(frontOf(c))));
  return cards.map((c) => {
    const duplicate = fronts.has(norm(frontOf(c)));
    const fields: DraftFields =
      c.kind === 'vocab'
        ? { kind: 'vocab', en: c.en.join(', '), de: c.de.join(', '), enParaphrase: c.enParaphrase ?? '', deParaphrase: c.deParaphrase ?? '' }
        : { kind: 'term', term: c.term, explanation: c.explanation, aliases: (c.aliases ?? []).join(', ') };
    return { id: newId(), selected: !duplicate, duplicate, fields };
  });
}

/** Ausgewählte Karten in speicherbare Karten umwandeln; ungültige liefern ihre ids zurück. */
export function draftToNewCards(cards: DraftCard[], deckId: string): { ok: NewCard[]; invalid: string[] } {
  const ok: NewCard[] = [];
  const invalid: string[] = [];
  for (const c of cards) {
    if (!c.selected) continue;
    const f = c.fields;
    const res =
      f.kind === 'vocab'
        ? validateVocabForm({ en: splitList(f.en), de: splitList(f.de), enParaphrase: f.enParaphrase, deParaphrase: f.deParaphrase }, deckId)
        : validateTermForm({ term: f.term, explanation: f.explanation, aliases: splitList(f.aliases) }, deckId);
    if (res.ok) ok.push(res.card);
    else invalid.push(c.id);
  }
  return { ok, invalid };
}

export const apiMode = (m: AssistantMode) => (m === 'terms' ? 'term' : m) as 'vocab' | 'term';

export const itemNoun = (_m: AssistantMode, n: number) => (n === 1 ? 'Karte' : 'Karten');
