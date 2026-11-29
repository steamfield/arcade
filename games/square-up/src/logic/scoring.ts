/** Points for clearing triangles. Squares score nothing. */
import type { Speed } from './types.ts';

/** Points for the 1st to 6th triangle cleared in one move; every later one scores the last value. */
const TRIANGLE_POINTS = [100, 200, 400, 800, 1600, 3200] as const;

const SPEED_MULTIPLIER: Record<Speed, number> = { low: 1, medium: 2, high: 3 };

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
