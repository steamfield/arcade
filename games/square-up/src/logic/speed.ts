/** How fast pairs fall: the gravity table and the timing constants every playfield shares. */
import type { Speed } from './types.ts';

/** Ticks a pair waits before falling one row, by gravity index. Later entries are faster. */
export const GRAVITY_TICKS: readonly number[] = [
  70, 68, 66, 64, 62, 60, 58, 56, 54, 52, 50, 48, 46, 44, 42, 40, 38, 36, 34, 32, 30, 28, 26, 24, 22, 20, 19, 18, 17,
  16, 15, 14, 13, 12, 11, 10, 10, 9, 9, 8, 8, 7, 7, 6, 6, 6, 6, 6, 6, 6, 6, 6, 6, 6, 6, 5, 5, 5, 5, 5, 5, 5, 5, 5, 5, 5,
  5, 4, 4, 4, 4, 4, 3, 3, 3, 3, 3, 2, 2, 2, 1,
];

const BASE_INDEX: Record<Speed, number> = { low: 15, medium: 25, high: 31 };

/** Pieces locked between each one-step speed-up within a level. */
export const PIECES_PER_SPEED_UP = 10;
/** The most a level can speed up over its base index. */
export const MAX_SPEED_UPS = 49;

/** Ticks before a held direction starts repeating. */
export const REPEAT_DELAY_TICKS = 16;
/** Ticks between repeats of a held direction. */
export const REPEAT_RATE_TICKS = 6;
/** Ticks per row while down is held. */
export const SOFT_DROP_TICKS = 2;
/** Ticks a cleared line stays on the board before it is removed. */
export const CLEAR_TICKS = 18;
/** Ticks per row for squares falling after a clear or a junk drop. */
export const FALL_STEP_TICKS = 4;
/** Ticks between a board settling and the next pair appearing. */
export const ENTRY_TICKS = 8;
/** Modern pace: ticks a grounded pair waits after its last move before locking. */
export const LOCK_DELAY_TICKS = 15;
/** Modern pace: how many times a move may restart the lock delay. */
export const LOCK_RESETS = 15;
/** Modern pace: the longest a pair may stay grounded before it locks regardless. */
export const LOCK_CAP_TICKS = 30;

/** Ticks per row for a speed once `piecesLocked` pieces have locked in the level. */
export function gravityTicks(speed: Speed, piecesLocked: number): number {
  const speedUps = Math.min(Math.floor(piecesLocked / PIECES_PER_SPEED_UP), MAX_SPEED_UPS);
  const index = Math.min(BASE_INDEX[speed] + speedUps, GRAVITY_TICKS.length - 1);
  return GRAVITY_TICKS[index] as number;
}
