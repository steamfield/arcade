/**
 * Points: triangles cleared, combos for moves that clear two or more lines, and the streak that
 * multiplies triangle points when triangle-clearing moves follow each other quickly. Squares score
 * nothing. Everything is integer arithmetic.
 */
import type { Speed } from './types.ts';

/** Points for the 1st to 6th triangle cleared in one move; every later one scores the last value. */
const TRIANGLE_POINTS = [100, 200, 400, 800, 1600, 3200] as const;

/** Combo points for a move that clears 2, 3, or 4 or more lines, before the speed multiplier. */
const COMBO_POINTS = [100, 300, 600] as const;
const MIN_COMBO_LINES = 2;

const SPEED_MULTIPLIER: Record<Speed, number> = { low: 1, medium: 2, high: 3 };

/** Ticks after a triangle-clearing lock in which the next one keeps the streak going. */
const STREAK_WINDOW: Record<Speed, number> = { low: 600, medium: 480, high: 360 };

/** The highest the streak goes. */
export const MAX_STREAK = 5;

/** The streak and the tick its window closes. A window that closed at tick 0 has never opened. */
export interface StreakState {
  streak: number;
  /** The first tick a lock no longer counts as inside the window. */
  expiresAt: number;
}

/**
 * The points for the `nth` triangle cleared in one move (a lock plus its chain), counting from 1.
 *
 * @throws {Error} When `nth` is less than 1.
 */
export function trianglePoints(nth: number, speed: Speed): number {
  if (nth < 1) throw new Error(`trianglePoints: nth must be at least 1, got ${nth}`);
  const base = TRIANGLE_POINTS[Math.min(nth, TRIANGLE_POINTS.length) - 1] as number;
  return base * SPEED_MULTIPLIER[speed];
}

/** The combo bonus for a move that cleared `lines` lines in total: 0 below two. */
export function comboPoints(lines: number, speed: Speed): number {
  if (lines < MIN_COMBO_LINES) return 0;
  const base = COMBO_POINTS[Math.min(lines - MIN_COMBO_LINES, COMBO_POINTS.length - 1)] as number;
  return base * SPEED_MULTIPLIER[speed];
}

/**
 * Triangle points under a streak: times `(4 + streak) / 4`. Triangle points are multiples of 100,
 * so the result is a whole number; the floor only guards that.
 */
export function streakPoints(points: number, streak: number): number {
  return Math.floor((points * (4 + streak)) / 4);
}

/** How many ticks the streak window lasts at a speed. */
export function streakWindow(speed: Speed): number {
  return STREAK_WINDOW[speed];
}

/** The streak that counts at `tick`: the stored one while its window is open, 0 once it has closed. */
export function streakAt(state: StreakState, tick: number): number {
  return tick < state.expiresAt ? state.streak : 0;
}

/**
 * The streak after a move that cleared at least one triangle, locked on `lockTick`: one higher (up
 * to `MAX_STREAK`) inside the window, back to 0 outside it, and the window restarted from the lock.
 */
export function nextStreak(state: StreakState, lockTick: number, speed: Speed): StreakState {
  const streak = lockTick < state.expiresAt ? Math.min(state.streak + 1, MAX_STREAK) : 0;
  return { streak, expiresAt: lockTick + STREAK_WINDOW[speed] };
}
