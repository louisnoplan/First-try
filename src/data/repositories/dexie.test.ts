import { beforeEach, describe, expect, it } from 'vitest';
import { AppDatabase } from '../db';
import {
  createCardRepository,
  createDeckRepository,
  createProgressRepository,
  createSettingsRepository,
} from './dexie';

let db: AppDatabase;
let n = 0;

beforeEach(async () => {
  db = new AppDatabase(`test-${n++}`);
  await db.open();
});

describe('DeckRepository', () => {
  it('legt Stapel an und listet sie nach Modus', async () => {
    const decks = createDeckRepository(db);
    await decks.create({ mode: 'vocab', name: '  Business  ' });
    await decks.create({ mode: 'terms', name: 'Finance', targetDate: '2027-02-10' });

    const vocab = await decks.list('vocab');
    expect(vocab).toHaveLength(1);
    expect(vocab[0]!.name).toBe('Business');
    expect(vocab[0]!.newPerDay).toBe(15);
    expect(vocab[0]!.id).toMatch(/^[0-9a-f-]{36}$/);

    const all = await decks.list();
    expect(all).toHaveLength(2);
  });

  it('lehnt leere Namen ab', async () => {
    const decks = createDeckRepository(db);
    await expect(decks.create({ mode: 'vocab', name: '   ' })).rejects.toThrow();
  });

  it('aktualisiert Stapel und setzt updatedAt', async () => {
    const decks = createDeckRepository(db);
    const d = await decks.create({ mode: 'vocab', name: 'A' });
    await new Promise((r) => setTimeout(r, 5));
    const u = await decks.update(d.id, { name: 'B' });
    expect(u.name).toBe('B');
    expect(u.updatedAt > d.updatedAt).toBe(true);
  });

  it('löscht weich samt Karten und stellt genau diese wieder her', async () => {
    const decks = createDeckRepository(db);
    const cards = createCardRepository(db);
    const d = await decks.create({ mode: 'vocab', name: 'A' });
    const [c1, c2] = await cards.createMany([
      { kind: 'vocab', deckId: d.id, en: ['contract'], de: ['Vertrag'] },
      { kind: 'vocab', deckId: d.id, en: ['revenue'], de: ['Umsatz'] },
    ]);
    // c1 vorher einzeln gelöscht – darf beim Wiederherstellen des Stapels nicht zurückkommen
    await cards.remove(c1!.id);
    await new Promise((r) => setTimeout(r, 5));

    await decks.remove(d.id);
    expect(await decks.list()).toHaveLength(0);
    expect(await cards.listByDeck(d.id)).toHaveLength(0);
    // Tombstones bleiben in der DB (für späteren Sync)
    expect(await db.decks.count()).toBe(1);

    await decks.restore(d.id);
    expect(await decks.list()).toHaveLength(1);
    const restored = await cards.listByDeck(d.id);
    expect(restored.map((c) => c.id)).toEqual([c2!.id]);
  });
});

describe('CardRepository', () => {
  it('legt Karten mit Lernstand „neu“ an', async () => {
    const decks = createDeckRepository(db);
    const cards = createCardRepository(db);
    const progress = createProgressRepository(db);
    const d = await decks.create({ mode: 'terms', name: 'Finance' });
    const [c] = await cards.createMany([{ kind: 'term', deckId: d.id, term: 'NPV', explanation: 'Kapitalwert' }]);

    const p = await progress.get(c!.id);
    expect(p?.stage).toBe('new');
    expect(p?.deckId).toBe(d.id);
    expect(await cards.countByDeck(d.id)).toBe(1);
  });

  it('validiert Pflichtfelder', async () => {
    const cards = createCardRepository(db);
    await expect(cards.createMany([{ kind: 'vocab', deckId: 'x', en: [''], de: ['Vertrag'] }])).rejects.toThrow(
      'Wort in der Fremdsprache fehlt.',
    );
    await expect(cards.createMany([{ kind: 'vocab', deckId: 'x', en: ['gist'], de: [] }])).rejects.toThrow('Umschreibung fehlt');
    // Ohne Deutsch, aber mit Umschreibung: erlaubt
    await expect(cards.createMany([{ kind: 'vocab', deckId: 'x', en: ['gist'], de: [], enParaphrase: 'the main point' }])).resolves.toHaveLength(1);
    await expect(cards.createMany([{ kind: 'term', deckId: 'x', term: 'NPV', explanation: ' ' }])).rejects.toThrow(
      'Erklärung fehlt.',
    );
  });

  it('bearbeitet Karten, ohne den Typ zu ändern', async () => {
    const cards = createCardRepository(db);
    const [c] = await cards.createMany([{ kind: 'vocab', deckId: 'd', en: ['contract'], de: ['Vertrag'] }]);
    const u = await cards.update(c!.id, { de: ['Vertrag', 'Kontrakt'] });
    expect(u.kind).toBe('vocab');
    expect(u.kind === 'vocab' && u.de).toEqual(['Vertrag', 'Kontrakt']);
  });
});

describe('SettingsRepository', () => {
  it('liefert Standardwert und speichert Werte', async () => {
    const settings = createSettingsRepository(db);
    expect(await settings.get('sessionSize', 20)).toBe(20);
    await settings.set('sessionSize', 30);
    expect(await settings.get('sessionSize', 20)).toBe(30);
  });
});
