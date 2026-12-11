/** Cosmetic updates of the pair in play, timed by session ticks. */
import type { Placement } from '../logic/types.ts';

export interface PairPose extends Placement {
  index: number;
}

export const POSE_GAP_TICKS = 4;

export interface SentPose {
  pose: PairPose | null;
  tick: number;
}

/** True when the current pose differs from the last send and the gap has elapsed. */
export function shouldSendPose(last: SentPose, pose: PairPose, tick: number): boolean {
  if (tick - last.tick < POSE_GAP_TICKS) return false;
  const previous = last.pose;
  return (
    previous?.index !== pose.index ||
    previous.col !== pose.col ||
    previous.row !== pose.row ||
    previous.orientation !== pose.orientation
  );
}
