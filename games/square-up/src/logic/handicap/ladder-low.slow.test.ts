import { describe, expect, it } from 'vitest';
import { playSeries } from './win-rate.ts';

const MATCHES = 30;
/** Each skill must win more than this share of first-to-3 matches against the one below it. */
const MIN_WIN_SHARE = 0.55;

describe('the lower rungs of the CPU skill ladder, 30 first-to-3 matches at Chill each', () => {
  it.each([
    [2, 1],
    [3, 2],
  ])('skill %i beats skill %i in at least 55 percent of matches', (stronger, weaker) => {
    const series = playSeries({ skillA: stronger, skillB: weaker, matches: MATCHES });
    expect(series.winsA / MATCHES).toBeGreaterThanOrEqual(MIN_WIN_SHARE);
    expect(series.stalemates).toBe(0);
  });
});
