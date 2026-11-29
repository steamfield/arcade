import { createRng } from '@arcade/core';
import { describe, expect, it } from 'vitest';
import { junkColumns, junkFor } from './junk.ts';
import { COLS } from './types.ts';

describe('junkFor', () => {
  it('sends nothing for no lines or one line', () => {
    expect(junkFor([])).toBeNull();
    expect(junkFor(['p'])).toBeNull();
  });

  it('sends one square per line for two to four lines, in line order', () => {
    expect(junkFor(['p', 'y'])).toEqual({ colours: ['p', 'y'] });
    expect(junkFor(['v', 'p', 'y'])).toEqual({ colours: ['v', 'p', 'y'] });
    expect(junkFor(['y', 'y', 'v', 'p'])).toEqual({ colours: ['y', 'y', 'v', 'p'] });
  });

  it('caps at four squares for five lines, keeping the first four in line order', () => {
    expect(junkFor(['p', 'y', 'v', 'p', 'y'])).toEqual({ colours: ['p', 'y', 'v', 'p'] });
  });
});

describe('junkColumns', () => {
  const SEEDS = Array.from({ length: 40 }, (_, i) => i + 1);

  // Spacing is 4, 2, 2 for 2, 3, 4 squares, so the first column ranges over 0 .. 7 - spacing * (count - 1).
  it.each([
    { count: 2, spacing: 4 },
    { count: 3, spacing: 2 },
    { count: 4, spacing: 2 },
  ])('puts $count squares $spacing columns apart inside the board', ({ count, spacing }) => {
    const lastStart = COLS - 1 - spacing * (count - 1);
    const starts = new Set<number>();
    for (const seed of SEEDS) {
      const columns = junkColumns(count, createRng(seed));
      expect(columns).toHaveLength(count);
      expect(new Set(columns).size).toBe(count);
      expect(columns).toEqual(Array.from({ length: count }, (_, i) => (columns[0] as number) + i * spacing));
      expect(columns[0]).toBeGreaterThanOrEqual(0);
      expect(columns[0]).toBeLessThanOrEqual(lastStart);
      starts.add(columns[0] as number);
    }
    expect(starts.size, 'the first column varies with the seed').toBeGreaterThan(1);
  });

  it('gives the same columns for the same rng seed', () => {
    for (const count of [2, 3, 4]) {
      expect(junkColumns(count, createRng(99))).toEqual(junkColumns(count, createRng(99)));
    }
  });

  it('rejects a count the game never sends', () => {
    expect(() => junkColumns(5, createRng(1))).toThrow(/junkColumns.*5/);
  });
});
