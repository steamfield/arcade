/** Junk squares: what a move sends, and which columns a batch lands in. */
import type { Rng } from '@arcade/core';
import { COLS, type Colour, type JunkBatch } from './types.ts';

/** The most squares one move can send. */
export const MAX_JUNK = 4;

/** The fewest lines a move must clear to send anything. */
export const MIN_ATTACK_LINES = 2;

/** Columns between the squares of a batch, by batch size. */
const SPACING: Readonly<Record<number, number>> = { 2: 4, 3: 2, 4: 2 };

/**
 * The batch a move sends, given the colour of each line it cleared in order: one square per line
 * up to `MAX_JUNK`, or null for fewer than two lines.
 */
export function junkFor(lineColours: readonly Colour[]): JunkBatch | null {
  if (lineColours.length < MIN_ATTACK_LINES) return null;
  return { colours: lineColours.slice(0, MAX_JUNK) };
}

/**
 * The columns a batch of `count` squares lands in, left to right: evenly spaced, with the first
 * column drawn from `rng`.
 *
 * @throws {Error} When `count` is not 2, 3 or 4.
 */
export function junkColumns(count: number, rng: Rng): number[] {
  const spacing = SPACING[count];
  if (spacing === undefined) throw new Error(`junkColumns: a batch has 2 to 4 squares, got ${count}`);
  const start = rng.int(0, COLS - 1 - spacing * (count - 1));
  return Array.from({ length: count }, (_, i) => start + i * spacing);
}
