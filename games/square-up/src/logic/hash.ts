/** One number for a playfield's settled state, compared between a player's board and its replica. */
import { hashState } from '@arcade/core';
import type { Playfield } from './playfield.ts';

/**
 * A 32-bit hash of the board, piece index, score, triangles left, junk applied, the streak and
 * both rng states. Timers and the falling pair are left out, so two playfields that reach the same
 * settled board by different timing hash the same; that is also why the streak's closing tick is
 * left out, since it counts from the lock tick.
 */
export function hashPlayfield(pf: Playfield): number {
  return hashState({
    grid: pf.grid,
    pieceIndex: pf.pieceIndex,
    score: pf.score,
    trianglesLeft: pf.trianglesLeft,
    junkApplied: pf.junkApplied,
    streak: pf.streak.streak,
    sequence: pf.sequence.state(),
    junk: pf.junk.state(),
  });
}
