import type { Card } from '../types';
import type { ParsedCard } from './deckFile';

export type DuplicateStrategy = 'skip' | 'update';

/** Schlüssel für Duplikaterkennung: Hauptform(en), ohne Groß/Klein und Leerraum-Unterschiede */
export function duplicateKey(card: ParsedCard | Card): string {
  const norm = (s: string) => s.toLocaleLowerCase('de-DE').replace(/\s+/g, ' ').trim();
  if (card.kind === 'vocab') return `v:${norm(card.en[0]!)}|${norm(card.de[0] ?? '')}`;
  if (card.kind === 'grammar') return `g:${norm(card.name)}`;
  return `t:${norm(card.term)}`;
}

export interface ImportPlan {
  create: ParsedCard[];
  update: { existing: Card; incoming: ParsedCard }[];
  /** Bereits vorhanden und Strategie „überspringen“ */
  skippedExisting: number;
  /** Mehrfach in der Datei selbst */
  skippedInFile: number;
}

/**
 * Plant einen Import in einen (neuen oder bestehenden) Stapel.
 * Zuordnung zu vorhandenen Karten: zuerst per ID, sonst per Hauptform.
 */
export function planImport(
  incoming: ParsedCard[],
  existing: Card[],
  strategy: DuplicateStrategy,
): ImportPlan {
  const byId = new Map(existing.map((c) => [c.id, c]));
  const byKey = new Map(existing.map((c) => [duplicateKey(c), c]));
  const seenInFile = new Set<string>();
  const plan: ImportPlan = { create: [], update: [], skippedExisting: 0, skippedInFile: 0 };

  for (const card of incoming) {
    const key = duplicateKey(card);
    if (seenInFile.has(key)) {
      plan.skippedInFile++;
      continue;
    }
    seenInFile.add(key);

    const match = (card.id && byId.get(card.id)) || byKey.get(key);
    if (!match) plan.create.push(card);
    else if (strategy === 'update') plan.update.push({ existing: match, incoming: card });
    else plan.skippedExisting++;
  }
  return plan;
}
