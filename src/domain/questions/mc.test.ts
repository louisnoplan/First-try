import { describe, expect, it } from 'vitest';
import { buildMcQuestion, chooseMcVariant } from './mc';
import type { Card, TermCard, VocabCard } from '../types';
import { seededRng } from '@/lib/random';

const t = '2026-12-14T00:00:00.000Z';
let n = 0;
const v = (en: string[], de: string[], enParaphrase?: string): VocabCard => ({
  id: `v${n++}`, kind: 'vocab', deckId: 'd', en, de, enParaphrase, createdAt: t, updatedAt: t,
});
const term = (termText: string, explanation: string): TermCard => ({
  id: `t${n++}`, kind: 'term', deckId: 'd', term: termText, explanation, createdAt: t, updatedAt: t,
});

const deck: VocabCard[] = [
  v(['contract'], ['Vertrag', 'Kontrakt'], 'a binding agreement'),
  v(['agreement'], ['Vertrag', 'Vereinbarung'], 'a mutual understanding'), // Konflikt: „Vertrag“
  v(['invoice'], ['Rechnung'], 'a bill for goods'),
  v(['supplier'], ['Lieferant'], 'a company that provides goods'),
  v(['deadline'], ['Frist'], 'the latest time to finish'),
  v(['revenue'], ['Umsatz']),
];
const [contract] = deck as [VocabCard];

describe('Multiple Choice', () => {
  it('4 eindeutige Optionen, genau eine richtig, nie eine zweite korrekte', () => {
    for (let seed = 0; seed < 50; seed++) {
      const q = buildMcQuestion({ card: contract, direction: 'en→de', variant: 'en→de-word', primary: deck, rng: seededRng(seed) });
      expect(q.options).toHaveLength(4);
      expect(new Set(q.options.map((o) => o.text)).size).toBe(4);
      expect(q.options[q.correctIndex]!.text).toBe('Vertrag');
      // „agreement“ hat ebenfalls „Vertrag“ – darf nicht als falsche Option auftauchen
      expect(q.options.filter((o) => o.text === 'Vertrag' || o.text === 'Vereinbarung').length).toBe(1);
      expect(q.options.map((o) => o.cardId)).not.toContain(deck[1]!.id);
      expect(q.prompt).toBe('contract');
      expect(q.promptLang).toBe('en');
    }
  });

  it('DE→EN zeigt alle deutschen Formen, Antwort englisch', () => {
    const q = buildMcQuestion({ card: contract, direction: 'de→en', variant: 'de→en-word', primary: deck, rng: seededRng(1) });
    expect(q.prompt).toBe('Vertrag, Kontrakt');
    expect(q.options[q.correctIndex]!.text).toBe('contract');
    expect(q.options.map((o) => o.text)).not.toContain('agreement');
    expect(q.answerLang).toBe('en');
  });

  it('Paraphrasen-Variante nur mit genug anderen Paraphrasen', () => {
    const variants = new Set(Array.from({ length: 40 }, (_, i) => chooseMcVariant(contract, 'de→en', deck, seededRng(i))));
    expect(variants).toEqual(new Set(['de→en-word', 'de→en-paraphrase']));
    const small = deck.slice(0, 3);
    expect(new Set(Array.from({ length: 20 }, (_, i) => chooseMcVariant(contract, 'de→en', small, seededRng(i))))).toEqual(new Set(['de→en-word']));
    expect(chooseMcVariant(contract, 'en→de', deck, seededRng(1))).toBe('en→de-word');
    const q = buildMcQuestion({ card: contract, direction: 'de→en', variant: 'de→en-paraphrase', primary: deck, rng: seededRng(2) });
    expect(q.options[q.correctIndex]!.text).toBe('a binding agreement');
    expect(q.options).toHaveLength(4);
  });

  it('füllt aus anderen Stapeln auf; bei zu wenig Karten weniger Optionen', () => {
    const small = [contract, deck[2]!];
    const filled = buildMcQuestion({ card: contract, direction: 'en→de', variant: 'en→de-word', primary: small, fallback: deck, rng: seededRng(3) });
    expect(filled.options).toHaveLength(4);
    const tiny = buildMcQuestion({ card: contract, direction: 'en→de', variant: 'en→de-word', primary: small, rng: seededRng(3) });
    expect(tiny.options).toHaveLength(2);
  });

  it('Begriffe: Erklärungen als Optionen, gleicher Begriff ausgeschlossen', () => {
    const terms: Card[] = [
      term('NPV', 'Kapitalwert …'),
      term('NPV', 'Doppelte Karte mit anderer Erklärung'),
      term('Liquidität', 'Zahlungsfähigkeit …'),
      term('Rentabilität', 'Verzinsung des Kapitals …'),
      term('Bilanz', 'Gegenüberstellung von Vermögen und Kapital …'),
    ];
    const q = buildMcQuestion({ card: terms[0]!, direction: 'term→expl', variant: 'term→expl', primary: terms, rng: seededRng(4) });
    expect(q.options[q.correctIndex]!.text).toBe('Kapitalwert …');
    expect(q.options.map((o) => o.text)).not.toContain('Doppelte Karte mit anderer Erklärung');
    expect(q.options).toHaveLength(4);
  });
});
