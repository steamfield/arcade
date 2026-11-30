/**
 * Auto-repeat for a held menu direction, on the same timing the falling pair uses: one step on the
 * press, another after `REPEAT_DELAY_TICKS`, then one every `REPEAT_RATE_TICKS` while it is held.
 */
import { REPEAT_DELAY_TICKS, REPEAT_RATE_TICKS } from '../../logic/speed.ts';

/** A direction on one axis: -1, none, or 1. */
export type AxisStep = -1 | 0 | 1;

/** The direction being held on one axis and the ticks until it steps again. */
export interface KeyRepeat {
  held: AxisStep;
  wait: number;
}

/** A repeat with nothing held. */
export function createKeyRepeat(): KeyRepeat {
  return { held: 0, wait: 0 };
}

/**
 * When `held` is the direction already held on the last step, takes it as spent: it steps nothing
 * more until it is released or changes. A fresh press is left to step as usual. A newly opened
 * panel latches what is held into it, so down held while pausing doesn't walk its cursor.
 */
export function latchKeyRepeat(repeat: KeyRepeat, held: AxisStep): void {
  if (held !== 0 && held === repeat.held) repeat.wait = Number.POSITIVE_INFINITY;
}

/**
 * Advances the repeat one tick with the direction held now, and returns the step to take this tick
 * (0 when none). Changing direction counts as a fresh press.
 */
export function stepKeyRepeat(repeat: KeyRepeat, held: AxisStep): AxisStep {
  if (held === 0) {
    repeat.held = 0;
    repeat.wait = 0;
    return 0;
  }
  if (held !== repeat.held) {
    repeat.held = held;
    repeat.wait = REPEAT_DELAY_TICKS;
    return held;
  }
  repeat.wait -= 1;
  if (repeat.wait > 0) return 0;
  repeat.wait = REPEAT_RATE_TICKS;
  return held;
}
