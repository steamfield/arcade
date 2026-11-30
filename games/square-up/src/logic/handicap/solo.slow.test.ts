import { describe, expect, it } from 'vitest';
import { difficulty } from '../difficulty.ts';
import { soloClear } from './sim.ts';

const SEEDS = 20;
/** Five minutes of play: long enough for a beginner on an easy board, short enough to catch a bot that stalls. */
const TICK_CAP = 18_000;

function clearsOf(skill: number): number {
  const { level, speed } = difficulty('chill');
  let cleared = 0;
  for (let seed = 1; seed <= SEEDS; seed++) {
    if (soloClear(skill, { level, speed }, seed, TICK_CAP).outcome === 'cleared') cleared += 1;
  }
  return cleared;
}

describe('a CPU alone on a Chill board, 20 seeds', () => {
  it('skill 5 clears it in at least 18', () => {
    expect(clearsOf(5)).toBeGreaterThanOrEqual(18);
  });

  it('skill 1 clears it in at least 8', () => {
    expect(clearsOf(1)).toBeGreaterThanOrEqual(8);
  });
});
