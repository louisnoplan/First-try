import { describe, expect, it } from 'vitest';
import { daysUntil, formatCountdown, formatRemaining, isValidDateString } from './dates';
import { computeDeckStats } from './deckStats';
import { validateDeckForm } from './deckForm';
import { initialProgress } from './progress';
import { matchesSearch, normalizeForSearch } from '@/lib/search';
import type { CardProgress } from './types';

describe('dates', () => {
  it('zählt Kalendertage, auch über die Zeitumstellung', () => {
    expect(daysUntil('2026-12-15', new Date(2026, 11, 14, 23, 59))).toBe(1);
    expect(daysUntil('2026-12-14', new Date(2026, 11, 14, 0, 1))).toBe(0);
    expect(daysUntil('2027-03-30', new Date(2027, 2, 27, 12))).toBe(3); // über Sommerzeit-Beginn
    expect(daysUntil('2026-12-10', new Date(2026, 11, 14))).toBe(-4);
  });

  it('formatiert Countdowns', () => {
    expect(formatCountdown(0)).toBe('heute');
    expect(formatCountdown(1)).toBe('morgen');
    expect(formatCountdown(12)).toBe('in 12 Tagen');
    expect(formatCountdown(-3)).toBe('vor 3 Tagen');
    expect(formatRemaining(58)).toBe('Noch 58 Tage');
    expect(formatRemaining(1)).toBe('Noch 1 Tag');
    expect(formatRemaining(0)).toBe('Heute');
    expect(formatRemaining(-2)).toBe('Vorbei (vor 2 Tagen)');
  });

  it('prüft Datumsstrings', () => {
    expect(isValidDateString('2027-02-10')).toBe(true);
    expect(isValidDateString('2027-02-30')).toBe(false);
    expect(isValidDateString('10.02.2027')).toBe(false);
  });
});

describe('computeDeckStats', () => {
  const now = new Date('2026-12-14T12:00:00Z');
  const p = (id: string, patch: Partial<CardProgress>): CardProgress => ({
    ...initialProgress(id, 'd', '2026-12-01T00:00:00Z'),
    ...patch,
  });

  it('zählt Stufen, Fällige und Neue; ignoriert gelöschte Karten', () => {
    const progress = [
      p('a', {}),
      p('b', { stage: 'mc' }),
      p('c', { stage: 'write' }),
      p('d', { stage: 'review', dueAt: '2026-12-14T08:00:00Z' }),
      p('e', { stage: 'review', dueAt: '2026-12-20T08:00:00Z' }),
      p('gelöscht', { stage: 'mc' }),
    ];
    const s = computeDeckStats(progress, new Set(['a', 'b', 'c', 'd', 'e']), now);
    expect(s.total).toBe(5);
    expect(s.byStage).toEqual({ new: 1, mc: 1, write: 1, review: 2 });
    expect(s.due).toBe(3);
    expect(s.fresh).toBe(1);
  });
});

describe('Suche', () => {
  it('ignoriert Groß/Klein, Akzente und ß', () => {
    expect(normalizeForSearch('  Straße  Café ')).toBe('strasse cafe');
    expect(matchesSearch('makro', ['Modul Makroökonomie'])).toBe(true);
    expect(matchesSearch('modul fin', ['Modul Finance'])).toBe(true);
    expect(matchesSearch('modul makro', ['Modul Finance'])).toBe(false);
    expect(matchesSearch('', ['x'])).toBe(true);
  });
});

describe('validateDeckForm', () => {
  const base = { name: 'Finance', description: '', targetDate: '', newPerDay: 15 };

  it('akzeptiert gültige Eingaben und trimmt', () => {
    const r = validateDeckForm({ ...base, name: '  Finance ' });
    expect(r.ok && r.data.name).toBe('Finance');
  });

  it('meldet Fehler pro Feld auf Deutsch', () => {
    const r = validateDeckForm({ ...base, name: ' ', targetDate: '2027-02-31', newPerDay: 0 });
    expect(r.ok).toBe(false);
    if (!r.ok) {
      expect(r.errors.name).toBe('Bitte gib einen Namen ein.');
      expect(r.errors.targetDate).toBe('Bitte ein gültiges Datum wählen.');
      expect(r.errors.newPerDay).toBe('Mindestens 1.');
    }
  });
});
