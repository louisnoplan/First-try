import { describe, expect, it } from 'vitest';
import { accuracy, dailyCounts, learningStreak } from './stats';

const today = new Date(2026, 11, 15, 20, 0);
const at = (day: number, h = 10) => new Date(2026, 11, day, h).toISOString();
const log = (day: number, correct = true, graded: 'local' | 'ai' | 'pending' = 'local') => ({ at: at(day), correct, graded });

describe('Statistik', () => {
  it('zählt Antworten pro lokalem Tag', () => {
    const res = dailyCounts([log(15), log(15, false), log(14, true, 'pending'), log(1)], 3, today);
    expect(res).toEqual([
      { date: '2026-12-13', answered: 0, correct: 0 },
      { date: '2026-12-14', answered: 1, correct: 0 },
      { date: '2026-12-15', answered: 2, correct: 1 },
    ]);
  });

  it('Mitternacht in lokaler Zeit (Europe/Berlin)', () => {
    const lateNight = new Date(2026, 11, 14, 23, 30).toISOString(); // in UTC schon der 14., 22:30
    expect(dailyCounts([{ at: lateNight, correct: true, graded: 'local' }], 2, today)[0]!.answered).toBe(1);
  });

  it('Lernserie: bis heute, sonst bis gestern; längste Serie', () => {
    expect(learningStreak([at(15), at(14), at(13), at(10), at(9)], today)).toEqual({ current: 3, longest: 3, studiedToday: true });
    expect(learningStreak([at(14), at(13)], today)).toEqual({ current: 2, longest: 2, studiedToday: false });
    expect(learningStreak([at(13), at(1), at(2), at(3), at(4)], today)).toEqual({ current: 0, longest: 4, studiedToday: false });
    expect(learningStreak([], today)).toEqual({ current: 0, longest: 0, studiedToday: false });
  });

  it('Serie über den Monatswechsel', () => {
    const jan = new Date(2027, 0, 1, 9);
    expect(learningStreak([new Date(2026, 11, 31, 9).toISOString(), jan.toISOString()], jan).current).toBe(2);
  });

  it('Trefferquote ohne offene Bewertungen', () => {
    expect(accuracy([log(15), log(15, false), log(15, false, 'pending')])).toBe(0.5);
    expect(accuracy([])).toBeNull();
  });
});
