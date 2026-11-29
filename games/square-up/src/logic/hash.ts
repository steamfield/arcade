/** One number for a playfield's settled state, compared between a player's board and its replica. */
import type { Playfield } from './playfield.ts';

/**
 * A 32-bit hash of the board, piece index, score, triangles left, junk applied and both rng
 * states. Timers and the falling pair are left out, so two playfields that reach the same settled
 * board by different timing hash the same.
 */
export function hashPlayfield(_pf: Playfield): number {
  throw new Error('hashPlayfield: not implemented');
}
