/**
 * Steering the falling pair for one tick: sideways auto-repeat, rotation, gravity, soft drop, hard
 * drop, and deciding when it locks under Classic or Modern pace.
 */
import type { Playfield } from './playfield.ts';
import type { Intent, PairColours, Placement } from './types.ts';

/** The pair in play and the timers that steer it. */
export interface ActivePair {
  colours: PairColours;
  placement: Placement;
  /** Ticks until gravity next moves it a row. */
  gravityTimer: number;
  /** The held direction being repeated, or 0. */
  repeatDir: -1 | 0 | 1;
  /** Ticks until the held direction next repeats. */
  repeatTimer: number;
  /** Ticks until the next soft-drop row while down is held. */
  softDropTimer: number;
  /** Modern pace: ticks left before a grounded pair locks. */
  lockTimer: number;
  /** Modern pace: lock-delay restarts used so far. */
  lockResets: number;
  /** Modern pace: ticks since the pair first touched down. */
  groundedTicks: number;
}

/** A fresh pair at the spawn position with its timers set for the playfield's current gravity. */
export function spawnPair(_pf: Playfield, _colours: PairColours): ActivePair {
  throw new Error('spawnPair: not implemented');
}

/**
 * Applies one tick of intent and gravity to the playfield's active pair, emitting `piece.moved`
 * and `piece.rotated`.
 *
 * @returns The placement the pair locked at this tick and whether a hard drop did it, or null
 * while it is still falling.
 */
export function steerPair(_pf: Playfield, _intent: Intent): { at: Placement; hard: boolean } | null {
  throw new Error('steerPair: not implemented');
}
