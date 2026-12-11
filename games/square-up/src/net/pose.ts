/** Cosmetic updates of the pair in play, timed by session ticks. */
import type { Intent, Placement } from '../logic/types.ts';

export interface PairPose extends Placement {
  index: number;
}

export const POSE_GAP_TICKS = 4;

/** True when the pair's placement changed through input on this tick. */
export function playerMovedPair(before: Placement, after: Placement, intent: Intent): boolean {
  return (
    before.col !== after.col ||
    before.orientation !== after.orientation ||
    (before.row !== after.row && (intent.down || intent.hardDrop))
  );
}
