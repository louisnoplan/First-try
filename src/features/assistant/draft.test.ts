import { describe, expect, it } from 'vitest';
import type { Card } from '@/domain/types';
import { draftFromGenerated, draftToNewCards } from './draft';

let n = 0;
const id = () => `d${++n}`;
const existing = [{ id: 'c1', kind: 'vocab', deckId: 'x', en: ['Contract'], de: ['Vertrag'] } as unknown as Card];

describe('Assistent-Entwurf', () => {
  it('markiert vorhandene Karten und wählt sie ab', () => {
    const d = draftFromGenerated(
      [
        { kind: 'vocab', en: ['contract', 'agreement'], de: ['Vertrag'] },
        { kind: 'vocab', en: ['invoice'], de: ['Rechnung'], enParaphrase: 'a bill' },
      ],
      existing,
      id,
    );
    expect(d.map((c) => [c.duplicate, c.selected])).toEqual([
      [true, false],
      [false, true],
    ]);
    expect(d[1]!.fields).toEqual({ kind: 'vocab', en: 'invoice', de: 'Rechnung', enParaphrase: 'a bill', deParaphrase: '' });
  });

  it('speichert nur ausgewählte, gültige Karten; Listen per Komma', () => {
    const cards = draftFromGenerated(
      [
        { kind: 'term', term: 'Kapitalwert', explanation: 'Summe…', aliases: ['NPV'] },
        { kind: 'term', term: 'Bilanz', explanation: 'Gegenüberstellung…' },
      ],
      [],
      id,
    );
    cards[0]!.fields = { kind: 'term', term: 'Kapitalwert', explanation: 'Summe…', aliases: 'NPV, Net Present Value' };
    cards[1]!.fields = { kind: 'term', term: 'Bilanz', explanation: ' ', aliases: '' };
    const res = draftToNewCards(cards, 'deck');
    expect(res.ok).toEqual([{ kind: 'term', deckId: 'deck', term: 'Kapitalwert', explanation: 'Summe…', aliases: ['NPV', 'Net Present Value'] }]);
    expect(res.invalid).toEqual([cards[1]!.id]);
    cards[1]!.selected = false;
    expect(draftToNewCards(cards, 'deck').invalid).toEqual([]);
  });
});
