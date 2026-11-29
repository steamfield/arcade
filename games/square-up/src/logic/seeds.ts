/**
 * Turns one match seed into the seeds of its separate random streams, so the piece sequence, each
 * board and each seat's junk columns never share draws.
 */
import { hashState } from '@arcade/core';

/** The seeds one seat's playfield needs for one game or level. */
export interface StreamSeeds {
  sequenceSeed: number;
  boardSeed: number;
  junkSeed: number;
}

/** Offset that keeps junk stream seeds apart from board seeds, which mix in a level from 0 to 20. */
const JUNK_STREAM = 100;

/** A 32-bit seed from a list of integers. The same list always gives the same seed. */
export function mixSeed(...parts: number[]): number {
  return hashState(parts);
}

/**
 * The stream seeds for a seat in game or level `gameIndex` of a match. Seats share the sequence,
 * and seats on the same level share a board.
 */
export function streamSeeds(matchSeed: number, gameIndex: number, seat: number, level: number): StreamSeeds {
  return {
    sequenceSeed: mixSeed(matchSeed, gameIndex),
    boardSeed: mixSeed(matchSeed, gameIndex, level),
    junkSeed: mixSeed(matchSeed, gameIndex, JUNK_STREAM + seat),
  };
}
