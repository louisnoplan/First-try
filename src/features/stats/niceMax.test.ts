import { describe, expect, it } from 'vitest';
import { niceMax } from './DailyChart';

describe('niceMax', () => {
  it('rundet sinnvoll auf', () => {
    expect([0, 3, 7, 12, 27, 41, 140].map(niceMax)).toEqual([5, 5, 8, 15, 30, 50, 150]);
  });
});
