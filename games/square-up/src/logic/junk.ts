/** Junk squares: what a move sends, and which columns a batch lands in. */
import type { Rng } from '@arcade/core';
import type { Colour, JunkBatch } from './types.ts';

/** The most squares one move can send. */
export const MAX_JUNK = 4;

/**
 * The batch a move sends, given the colour of each line it cleared in order: one square per line
 * up to `MAX_JUNK`, or null for fewer than two lines.
 */
export function junkFor(_lineColours: readonly Colour[]): JunkBatch | null {
  throw new Error('junkFor: not implemented');
}

/**
 * The columns a batch of `count` squares lands in, left to right: evenly spaced, with the first
 * column drawn from `rng`.
 *
 * @throws {Error} When `count` is not 2, 3 or 4.
 */
export function junkColumns(_count: number, _rng: Rng): number[] {
  throw new Error('junkColumns: not implemented');
}
