/**
 * Computer-driven racing, the part every medium shares: a racer's Intent each tick from the
 * medium's steering (`Medium.steer`), item use, catch-up, and the progress backstop.
 *
 * Every call draws exactly four numbers from the racer's rng, in this order, whether or not they
 * are used: wobble, kick roll, recovery side, item roll (`AiDraws`). So one racer's choices, what it
 * holds and which medium it races in never shift the rest of its stream.
 *
 * The medium owns aim, avoidance, kicks and its own stuck rule, except one kick added here: a rival with
 * a dash charge about to touch a crab or an out eel dashes into it (`aboutToBonk`), since a bonk beats it. The backstop here catches what that
 * rule misses: a rival that keeps moving without getting any closer to the finish (`racer.progress`)
 * for PROGRESS_BACKSTOP_TICKS racing ticks is sent into the medium's recovery. It is for rivals only
 * (`isRival`, which includes a human slot the AI took over): a bot driving a human slot is a test
 * harness and is left to flounder. Like the speed rule,
 * its count resets while the rival is stunned or trapped; it pauses while an Undertow pulls the
 * rival back, since that loss isn't the rival's steering. A recovering rival never fires an item.
 */
import type { Rng } from '@arcade/core';
import { courseById } from '../courses/index.ts';
import type { CatchUpBounds } from '../difficulty-level.ts';
import { mediumOf } from '../media/index.ts';
import type { AiDraws, Medium } from '../media/types.ts';
import { modifiersFor } from '../modifiers.ts';
import { canDash } from '../powerups/dash-meter.ts';
import { aimOf } from '../powerups/use.ts';
import { counterFor } from '../race/counter.ts';
import { isRival } from '../racers.ts';
import type { AiMemory, Intent, Racer, World } from '../types.ts';
import { aboutToBonk } from './avoid.ts';
import { chooseItemSlot } from './items.ts';

/**
 * Racing ticks without a new best progress before the backstop starts a rival's recovery: 10 s, the
 * same stall limit as course conformance. A safety net for new geometry that never fires on Sunlit
 * Shallows, where the rivals' measured worst run is 326 ticks (onyx easy/novice/7, bo as Selene, tile 33,5).
 */
export const PROGRESS_BACKSTOP_TICKS = 600;

/** Fresh memory for a rival at the start line in `medium`. */
export function createAiMemory(medium: Medium): AiMemory {
  return { pilot: medium.createPilot(), bestProgress: Number.POSITIVE_INFINITY, sinceBest: 0 };
}

/**
 * Decides a racer's intent for this tick. Reads the world, mutates only `racer.ai`,
 * and consumes the same number of rng draws every tick so streams stay aligned.
 *
 * @throws {Error} When `racer.ai` is null, or when the world names a course or medium that is neither
 *   shipped nor registered (`mediumOf`, `modifiersFor`).
 */
export function rivalIntent(world: World, racer: Racer, rng: Rng): Intent {
  const memory = racer.ai;
  if (!memory) throw new Error(`rivalIntent needs AI memory, but racer '${racer.id}' has none (a human drives it)`);
  const draws: AiDraws = { wobble: rng.next(), kick: rng.next(), side: rng.next(), item: rng.next() };
  const forceRecover = progressStalled(world, racer, memory);
  const steering = mediumOf(world).steer(world, racer, modifiersFor(world, racer), draws, forceRecover);
  const slot = steering.recovering
    ? null
    : (steering.useSlot ?? chooseItemSlot(world, racer, aimOf(racer, steering.move), draws.item));
  if (courseById(world.course)?.listed) {
    const chance = Math.min(0.35, 0.3 / racer.profile.reactionTicks);
    const action = !steering.recovering && draws.kick < chance ? counterFor(world, racer) : null;
    const intent: Intent = { move: steering.move, kick: !!action && action.kind !== 'incoming', use: false, cycle: 0 };
    if (slot !== null) intent.useSlot = slot;
    return intent;
  }
  const bonks = !steering.recovering && !steering.kick && canDash(racer) && aboutToBonk(world, racer, steering.move);
  const intent: Intent = {
    move: steering.move,
    kick: steering.kick || bonks,
    use: false,
    cycle: 0,
    kickHeld: steering.kickHeld || bonks,
  };
  if (slot !== null) intent.useSlot = slot;
  return intent;
}

/**
 * Counts this tick toward the progress backstop. True on the tick the count reaches
 * PROGRESS_BACKSTOP_TICKS, which also starts it over.
 */
function progressStalled(world: World, racer: Racer, memory: AiMemory): boolean {
  if (world.race.phase !== 'racing' || !isRival(world, racer.id)) return false;
  if (racer.status.stunned > 0 || racer.status.trapped > 0) {
    memory.sinceBest = 0;
    return false;
  }
  if (racer.status.undertow > 0) return false;
  if (racer.progress < memory.bestProgress) {
    memory.bestProgress = racer.progress;
    memory.sinceBest = 0;
    return false;
  }
  memory.sinceBest++;
  if (memory.sinceBest < PROGRESS_BACKSTOP_TICKS) return false;
  memory.sinceBest = 0;
  return true;
}

/**
 * Force multiplier that keeps races close: below 1 when the racer is ahead of `target` (the human it
 * paces itself to, `catchUpTarget`), above 1 when behind, clamped to `bounds`.
 *
 * @param bounds The catch-up bounds for the race's course and difficulty level (`rivalCatchUpFor(world)`:
 *   the level's `DIFFICULTY` bounds with any course override merged on).
 * @returns Exactly 1 while either racer's progress is unknown (Infinity before the first read).
 */
export function catchUpMul(racer: Racer, target: Racer, bounds: CatchUpBounds): number {
  if (!Number.isFinite(racer.progress) || !Number.isFinite(target.progress)) return 1;
  const gapTiles = racer.progress - target.progress;
  const boost = (gapTiles - bounds.lagTiles) * bounds.perTile;
  return 1 + Math.max(bounds.min - 1, Math.min(bounds.max - 1, boost));
}
