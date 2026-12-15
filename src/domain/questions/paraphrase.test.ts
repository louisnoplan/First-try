import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { Ajv2020 } from 'ajv/dist/2020.js';
import { buildDeckFile, parseDeckFile } from '../io/deckFile';
import { scoreParaphraseOnly } from '../srs/scoring';
import { vocabScoreFromAi } from '../grading/aiScore';
import { validateVocabForm } from '../cardForm';
import type { Card, Deck } from '../types';

const schema = JSON.parse(readFileSync(new URL('../../../docs/deck.schema.json', import.meta.url), 'utf8'));
const validate = new Ajv2020({ strict: false }).compile(schema);
const now = '2026-12-15T10:00:00.000Z';

describe('Karten ohne deutsche Übersetzung', () => {
  it('Import: ohne Deutsch nur mit Umschreibung', () => {
    const r = parseDeckFile(
      JSON.stringify({
        format: 'karteikarten-deck',
        version: 1,
        deck: { name: 'X', mode: 'vocab' },
        cards: [{ en: 'gist', enParaphrase: 'the main point' }, { en: 'nothing' }, { en: 'contract', de: 'Vertrag' }],
      }),
    );
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(r.file.cards).toHaveLength(2);
    expect(r.file.cards[0]).toMatchObject({ en: ['gist'], de: [], enParaphrase: 'the main point' });
    expect(r.file.errors).toHaveLength(1);
    expect(r.file.errors[0]).toContain('Umschreibung');
  });

  it('Export lässt „de“ weg und bleibt schema-konform', () => {
    const deck: Deck = { id: 'd', mode: 'vocab', name: 'X', newPerDay: 10, sortIndex: 0, createdAt: now, updatedAt: now };
    const cards: Card[] = [{ id: 'c', kind: 'vocab', deckId: 'd', en: ['gist'], de: [], enParaphrase: 'the main point', createdAt: now, updatedAt: now }];
    const out = buildDeckFile(deck, cards, null, '1', new Date(now)) as { cards: object[] };
    expect(out.cards[0]).not.toHaveProperty('de');
    expect(validate(out), JSON.stringify(validate.errors)).toBe(true);
    expect(validate({ ...out, cards: [{ en: 'gist' }] })).toBe(false);
  });

  it('Formular: Deutsch darf fehlen, wenn eine Umschreibung da ist', () => {
    const empty = { en: ['gist'], de: [''], enParaphrase: '', deParaphrase: '' };
    expect(validateVocabForm(empty, 'd').ok).toBe(false);
    const r = validateVocabForm({ ...empty, enParaphrase: 'the main point' }, 'd');
    expect(r.ok && r.card.de).toEqual([]);
  });
});

describe('Bewertung „Wort → Umschreibung“', () => {
  it('Score ist die Umschreibung selbst; „War schwer“ höchstens 7', () => {
    expect(scoreParaphraseOnly(9)).toBe(9);
    expect(scoreParaphraseOnly(9, true)).toBe(7);
    expect(scoreParaphraseOnly(12)).toBe(10);
    const ai = { translation: null, paraphraseScore: 6, feedback: '' };
    expect(vocabScoreFromAi({ translationCorrect: true, hasParaphrase: true, paraphraseOnly: true }, ai).score).toBe(6);
    // ohne paraphraseOnly wie bisher: Übersetzung richtig + Umschreibung 6 ⇒ 8
    expect(vocabScoreFromAi({ translationCorrect: true, hasParaphrase: true }, ai).score).toBe(8);
  });
});
