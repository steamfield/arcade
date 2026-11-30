import { describe, expect, it } from 'vitest';
import { difficulty } from '../difficulty.ts';
import { type GameConfig, simulateGame, simulateMatch, soloClear } from './sim.ts';

const CHILL = difficulty('chill');
const GNARLY = difficulty('gnarly');
const chill = { level: CHILL.level, speed: CHILL.speed };
const gnarly = { level: GNARLY.level, speed: GNARLY.speed };

/** A careful bot on an easy board against a beginner on the hardest one, so the careful one wins from either seat. */
function lopsided(seed: number): GameConfig {
  return { seed, pace: 'classic', seats: [chill, gnarly], skills: [5, 1], maxTicks: 6000 };
}

function mirrored(config: GameConfig): GameConfig {
  return {
    ...config,
    seats: [config.seats[1], config.seats[0]],
    skills: [config.skills[1], config.skills[0]],
  };
}

describe('simulateGame', () => {
  it('gives the same result for the same seed and a different game for another', () => {
    const first = simulateGame(lopsided(3));
    expect(simulateGame(lopsided(3))).toEqual(first);
    const ticks = [4, 5, 6].map((seed) => simulateGame(lopsided(seed)).ticks);
    expect(new Set([first.ticks, ...ticks]).size).toBeGreaterThan(1);
  });

  it('always ends inside its tick cap, with no winner when the cap comes first', () => {
    for (const maxTicks of [1, 120, 900]) {
      const result = simulateGame({ ...lopsided(2), maxTicks });
      expect(result.ticks).toBeLessThanOrEqual(maxTicks);
    }
    expect(simulateGame({ ...lopsided(2), maxTicks: 120 })).toEqual({ winner: null, ticks: 120 });
  });

  it.each([1, 2, 3, 4])('gives the mirrored result when the seats are swapped (seed %i)', (seed) => {
    const config = lopsided(seed);
    const straight = simulateGame(config);
    const swapped = simulateGame(mirrored(config));
    expect(straight.winner).toBe(0);
    expect(swapped.winner).toBe(1);
  });

  it('rejects a skill outside 1 to 5 and says which', () => {
    expect(() => simulateGame({ ...lopsided(1), skills: [6, 1] })).toThrow('skill 6 is not one of 1 to 5');
  });
});

describe('simulateMatch', () => {
  const config = { ...lopsided(1), winsNeeded: 2, evenItOut: false, maxTicksPerGame: 6000, maxGames: 8 };

  it('plays to the wins needed and names the match winner', () => {
    const result = simulateMatch(config);
    expect(result.winner).toBe(0);
    expect(result.wins[0]).toBe(2);
    expect(result.gamesPlayed).toBeGreaterThanOrEqual(2);
  });

  it('is the same match for the same seed', () => {
    expect(simulateMatch(config)).toEqual(simulateMatch(config));
  });

  it('ends as a stalemate with no winner when every game hits its cap', () => {
    const result = simulateMatch({ ...config, maxTicksPerGame: 60, maxGames: 3 });
    expect(result).toMatchObject({ winner: null, wins: [0, 0], gamesPlayed: 3 });
  });
});

describe('soloClear', () => {
  it('reports a strong bot clearing an easy board and a short cap leaving it unfinished', () => {
    expect(soloClear(5, chill, 1, 18_000).outcome).toBe('cleared');
    expect(soloClear(5, chill, 1, 100)).toEqual({ outcome: 'unfinished', ticks: 100 });
  });
});
