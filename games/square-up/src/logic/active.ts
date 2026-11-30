/**
 * The falling pair: bringing the next one into play from the sequence stream, and steering it for
 * one tick (sideways auto-repeat, rotation, gravity, soft and hard drop) until it locks under
 * Classic or Modern pace.
 */
import type { Rng } from '@arcade/core';
import { dropRow, fits, rotated, shifted } from './pair.ts';
import type { Playfield } from './playfield.ts';
import {
  gravityTicks,
  LOCK_CAP_TICKS,
  LOCK_DELAY_TICKS,
  LOCK_RESETS,
  REPEAT_DELAY_TICKS,
  REPEAT_RATE_TICKS,
  SOFT_DROP_TICKS,
} from './speed.ts';
import { COLOURS, type Intent, type PairColours, type Placement } from './types.ts';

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

/** Where every pair enters; a board where it cannot is a lost one. */
export const SPAWN: Placement = { col: 3, row: 0, orientation: 0 };

/** Draws the colours of one pair from the sequence stream. */
export function drawPair(sequence: Rng): PairColours {
  return { a: sequence.pick(COLOURS), b: sequence.pick(COLOURS) };
}

/** A fresh pair at the spawn position with its timers set for the playfield's current gravity. */
export function spawnPair(pf: Playfield, colours: PairColours): ActivePair {
  return {
    colours,
    placement: { ...SPAWN },
    gravityTimer: gravityTicks(pf.config.speed, pf.piecesLocked),
    repeatDir: 0,
    repeatTimer: 0,
    softDropTimer: 0,
    lockTimer: LOCK_DELAY_TICKS,
    lockResets: 0,
    groundedTicks: 0,
  };
}

/**
 * Puts the next pair in play, draws the one after it and emits `piece.spawned`. A blocked spawn
 * changes nothing, so the caller decides whether that is a top-out.
 *
 * @returns False when a spawn cell is occupied.
 */
export function enterNextPair(pf: Playfield): boolean {
  if (!spawnCellsFree(pf)) return false;
  const colours = pf.next;
  pf.active = spawnPair(pf, colours);
  pf.next = drawPair(pf.sequence);
  pf.pieceIndex += 1;
  pf.phase = 'falling';
  pf.events.emit({ type: 'piece.spawned', seat: pf.config.seat, index: pf.pieceIndex - 1, colours });
  return true;
}

/** True when the next pair could enter now. */
export function spawnCellsFree(pf: Playfield): boolean {
  return fits(pf.grid, SPAWN);
}

/** -1 for left, 1 for right, 0 when neither or both are held. */
function heldDirection(intent: Intent): -1 | 0 | 1 {
  if (intent.left === intent.right) return 0;
  return intent.left ? -1 : 1;
}

/** True when this tick's held direction should move the pair: at once, after the delay, then at the rate. */
function repeatFires(pair: ActivePair, dir: -1 | 0 | 1): boolean {
  if (dir !== pair.repeatDir) {
    pair.repeatDir = dir;
    pair.repeatTimer = REPEAT_DELAY_TICKS;
    return dir !== 0;
  }
  if (dir === 0) return false;
  pair.repeatTimer -= 1;
  if (pair.repeatTimer > 0) return false;
  pair.repeatTimer = REPEAT_RATE_TICKS;
  return true;
}

/** @returns True when the pair moved sideways. */
function applySideways(pf: Playfield, pair: ActivePair, intent: Intent): boolean {
  const dir = heldDirection(intent);
  if (!repeatFires(pair, dir) || dir === 0) return false;
  const moved = shifted(pf.grid, pair.placement, dir);
  if (!moved) return false;
  pair.placement = moved;
  pf.events.emit({ type: 'piece.moved', seat: pf.config.seat, dx: dir });
  return true;
}

/** @returns True when the pair turned. Pressing both rotate buttons at once does nothing. */
function applyRotation(pf: Playfield, pair: ActivePair, intent: Intent): boolean {
  if (intent.rotateCw === intent.rotateCcw) return false;
  const dir = intent.rotateCw ? 'cw' : 'ccw';
  const turned = rotated(pf.grid, pair.placement, dir);
  if (!turned) return false;
  pair.placement = turned;
  pf.events.emit({ type: 'piece.rotated', seat: pf.config.seat, dir });
  return true;
}

/** What the downward step of a tick did: moved a row, tried and was blocked, or did not run. */
type FallOutcome = 'moved' | 'blocked' | 'idle';

function stepDown(pf: Playfield, pair: ActivePair): FallOutcome {
  const below = { ...pair.placement, row: pair.placement.row + 1 };
  if (!fits(pf.grid, below)) return 'blocked';
  pair.placement = below;
  return 'moved';
}

/** True when a soft-drop step runs this tick: on the tick down is first held, then every 2 ticks. */
function softDropFires(pair: ActivePair, held: boolean): boolean {
  if (!held) {
    pair.softDropTimer = 0;
    return false;
  }
  const fires = pair.softDropTimer === 0;
  if (fires) pair.softDropTimer = SOFT_DROP_TICKS;
  pair.softDropTimer -= 1;
  return fires;
}

/** Runs soft drop, else gravity. A soft-drop row restarts the gravity timer. */
function applyFall(pf: Playfield, pair: ActivePair, intent: Intent): FallOutcome {
  const resetGravity = () => {
    pair.gravityTimer = gravityTicks(pf.config.speed, pf.piecesLocked);
  };
  if (softDropFires(pair, intent.down)) {
    const outcome = stepDown(pf, pair);
    if (outcome === 'moved') resetGravity();
    return outcome;
  }
  pair.gravityTimer -= 1;
  if (pair.gravityTimer > 0) return 'idle';
  resetGravity();
  return stepDown(pf, pair);
}

/** What the pair did this tick that matters to the Modern lock delay. */
interface TickMotion {
  /** It slid or turned. */
  steered: boolean;
  /** It moved down a row, by gravity or soft drop. */
  fell: boolean;
}

/**
 * Modern lock delay for the end of a tick: counts grounded time and the lock timer. Moving down
 * restarts the timer without using one of the piece's restarts, so a pair that lands always gets
 * the full delay.
 *
 * @returns True when the pair locks this tick.
 */
function modernLockDue(pf: Playfield, pair: ActivePair, motion: TickMotion): boolean {
  const grounded = !fits(pf.grid, { ...pair.placement, row: pair.placement.row + 1 });
  if (!grounded) {
    pair.lockTimer = LOCK_DELAY_TICKS;
    return false;
  }
  pair.groundedTicks += 1;
  if (motion.fell) {
    pair.lockTimer = LOCK_DELAY_TICKS;
  } else if (motion.steered && pair.lockResets < LOCK_RESETS) {
    pair.lockTimer = LOCK_DELAY_TICKS;
    pair.lockResets += 1;
  } else {
    pair.lockTimer -= 1;
  }
  return pair.lockTimer <= 0 || pair.groundedTicks >= LOCK_CAP_TICKS;
}

/**
 * Applies one tick of intent and gravity to the playfield's active pair, emitting `piece.moved`
 * and `piece.rotated`.
 *
 * @returns The placement the pair locked at this tick and whether a hard drop did it, or null
 * while it is still falling.
 * @throws {Error} When there is no pair in play.
 */
export function steerPair(pf: Playfield, intent: Intent): { at: Placement; hard: boolean } | null {
  const pair = pf.active;
  if (!pair) throw new Error(`steerPair: seat ${pf.config.seat} has no pair in play`);
  const slid = applySideways(pf, pair, intent);
  const turned = applyRotation(pf, pair, intent);
  const modern = pf.config.pace === 'modern';
  if (modern && intent.hardDrop) {
    return { at: { ...pair.placement, row: dropRow(pf.grid, pair.placement) }, hard: true };
  }
  const fall = applyFall(pf, pair, intent);
  if (!modern) return fall === 'blocked' ? { at: pair.placement, hard: false } : null;
  const motion = { steered: slid || turned, fell: fall === 'moved' };
  return modernLockDue(pf, pair, motion) ? { at: pair.placement, hard: false } : null;
}
