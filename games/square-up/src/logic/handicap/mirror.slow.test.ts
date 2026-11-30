import { describe, expect, it } from 'vitest';
import { playSeries } from './win-rate.ts';

const MATCHES = 40;

describe('a mirror match, 40 first-to-3 matches at Chill', () => {
  it.each([1, 5])(
    'between two skill %i bots is decided by the boards, not the seat: seat 0 wins 35 to 65 percent',
    (skill) => {
      const series = playSeries({ skillA: skill, skillB: skill, matches: MATCHES });
      const seat0Share = series.seat0Wins / (MATCHES - series.stalemates);
      expect(seat0Share).toBeGreaterThanOrEqual(0.35);
      expect(seat0Share).toBeLessThanOrEqual(0.65);
    },
  );
});
