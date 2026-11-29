/**
 * One seat's board and everything that happens on it, advanced a tick at a time: a pair enters,
 * falls under the seat's intent, locks, the board clears and settles, queued junk lands, and the
 * next pair enters. A playfield reads nothing outside itself, so any number can run side by side.
 */
import { createRng, type EventSink, type Rng } from '@arcade/core';
import { type ActivePair, drawPair, steerPair } from './active.ts';
import type { GameEvent } from './events.ts';
import { generateBoard } from './generate.ts';
import { gridToAscii, setCell } from './grid.ts';
import { dropRow, pairCells } from './pair.ts';
import { canFall, fallStep } from './resolve.ts';
import {
  dropBatch,
  finishClearStep,
  finishResolution,
  isFinished,
  junkWaiting,
  lockPair,
  type Resolution,
  spawnOrTopOut,
  startClearStep,
} from './settle.ts';
import { CLEAR_TICKS, ENTRY_TICKS, FALL_STEP_TICKS } from './speed.ts';
import type { CellPos, Grid, Intent, JunkBatch, Pace, PairColours, Placement, Speed } from './types.ts';

/** What a playfield is built from. */
export interface PlayfieldConfig {
  /**
   * The player's global seat number, stamped on every event. It must be the same on every browser
   * in an online match, since the junk stream is seeded from it.
   */
  seat: number;
  level: number;
  speed: Speed;
  pace: Pace;
  /** Seeds the triangle layout. */
  boardSeed: number;
  /** Seeds the piece sequence. Seats in one game share it. */
  sequenceSeed: number;
  /** Seeds the columns incoming junk lands in. */
  junkSeed: number;
  /** Score carried in from earlier levels. Defaults to 0. */
  score?: number;
}

/**
 * Where a playfield is in its turn. `entering` is the short wait before a pair appears, `falling`
 * has a pair in play, `clearing` shows lines about to go, `settling` has squares falling, and
 * `cleared` and `toppedOut` are final.
 */
export type PlayfieldPhase = 'entering' | 'falling' | 'clearing' | 'settling' | 'cleared' | 'toppedOut';

/** One seat's whole state. Plain data apart from the two rng streams. */
export interface Playfield {
  readonly config: PlayfieldConfig;
  readonly events: EventSink<GameEvent>;
  grid: Grid;
  phase: PlayfieldPhase;
  /** The pair in play, or null outside `falling`. */
  active: ActivePair | null;
  /** The pair that spawns next. */
  next: PairColours;
  /** How many pairs have spawned. The pair in play has index `pieceIndex - 1`. */
  pieceIndex: number;
  /** Pairs locked this level, which sets the gravity speed-up. */
  piecesLocked: number;
  score: number;
  trianglesLeft: number;
  /** The chain step of the move being resolved: 0 before any line, 1 for the first clear. */
  chain: number;
  /** Cells shown as clearing during the `clearing` phase. */
  clearing: CellPos[];
  /** Ticks left in the current `entering`, `clearing` or `settling` step. */
  phaseTimer: number;
  /** Junk batches waiting to land before the next spawn, oldest first. */
  inbox: JunkBatch[];
  /** Junk batches this playfield's moves have sent and nobody has collected yet. */
  outbox: JunkBatch[];
  /** How many inbox batches have landed in total. */
  junkApplied: number;
  /** Ticks this playfield has been stepped. */
  tick: number;
  /**
   * The piece sequence stream. Not readonly because a replica rewinds it when it takes back a
   * pair it spawned before learning that junk landed first.
   */
  sequence: Rng;
  /** The junk column stream. */
  readonly junk: Rng;
  /** The move or junk batch being resolved after a lock; absent otherwise. */
  resolution?: Resolution;
  /**
   * Inbox batches that land before the next spawn: those queued when the last move settled, minus
   * the ones landed since. Absent counts as 0.
   */
  junkDue?: number;
}

/** The fields scenarios and the HUD read. */
export interface PlayfieldSummary {
  phase: PlayfieldPhase;
  level: number;
  trianglesLeft: number;
  score: number;
  pieceIndex: number;
  chain: number;
}

/**
 * A playfield at the start of a level: triangles placed, the first pair spawned (with
 * `piece.spawned` emitted) and the next one drawn.
 */
export function createPlayfield(config: PlayfieldConfig, events: EventSink<GameEvent>): Playfield {
  const grid = generateBoard(config.level, config.boardSeed);
  const sequence = createRng(config.sequenceSeed);
  const pf: Playfield = {
    config,
    events,
    grid,
    phase: 'entering',
    active: null,
    next: drawPair(sequence),
    pieceIndex: 0,
    piecesLocked: 0,
    score: config.score ?? 0,
    trianglesLeft: grid.filter((cell) => cell?.kind === 'triangle').length,
    chain: 0,
    clearing: [],
    phaseTimer: 0,
    inbox: [],
    outbox: [],
    junkApplied: 0,
    tick: 0,
    sequence,
    junk: createRng(config.junkSeed),
  };
  spawnOrTopOut(pf);
  return pf;
}

/** Puts the playfield in a waiting phase for `ticks` steps. */
function waitIn(pf: Playfield, phase: 'clearing' | 'settling' | 'entering', ticks: number): void {
  pf.phase = phase;
  pf.phaseTimer = ticks;
}

/**
 * Picks the next step of a resolution once the board has changed: squares falling, a clear, or,
 * when the board is stable with no lines, the end of the resolution followed by the next junk
 * batch or the wait before the next pair.
 */
function continueResolution(pf: Playfield): void {
  for (;;) {
    if (canFall(pf.grid)) {
      waitIn(pf, 'settling', FALL_STEP_TICKS);
      return;
    }
    if (startClearStep(pf)) {
      waitIn(pf, 'clearing', CLEAR_TICKS);
      return;
    }
    finishResolution(pf);
    if (isFinished(pf)) return;
    if (!junkWaiting(pf)) break;
    dropBatch(pf);
  }
  waitIn(pf, 'entering', ENTRY_TICKS);
}

/** True when the phase's wait ran out on this tick. */
function waitOver(pf: Playfield): boolean {
  pf.phaseTimer -= 1;
  return pf.phaseTimer <= 0;
}

/**
 * Runs this tick's part of the current phase.
 *
 * @returns True when the board changed in a way the resolution must follow up on.
 */
function advancePhase(pf: Playfield, intent: Intent): boolean {
  switch (pf.phase) {
    case 'falling': {
      const locked = steerPair(pf, intent);
      if (locked) lockPair(pf, locked.at, locked.hard);
      return locked !== null;
    }
    case 'clearing':
      if (!waitOver(pf)) return false;
      finishClearStep(pf);
      return true;
    case 'settling':
      if (!waitOver(pf)) return false;
      fallStep(pf.grid);
      return true;
    case 'entering':
      if (waitOver(pf)) spawnOrTopOut(pf);
      return false;
    default:
      return false;
  }
}

/** Advances the playfield one tick. Does nothing once it is `cleared` or `toppedOut`. */
export function stepPlayfield(pf: Playfield, intent: Intent): void {
  if (isFinished(pf)) return;
  pf.tick += 1;
  if (advancePhase(pf, intent)) continueResolution(pf);
}

/** Where the pair in play would land if dropped now, or null when there is none. */
export function ghostPlacement(pf: Playfield): Placement | null {
  if (!pf.active) return null;
  const { placement } = pf.active;
  return { ...placement, row: dropRow(pf.grid, placement) };
}

/** The board as text with the pair in play drawn in as squares. */
export function playfieldToAscii(pf: Playfield): string {
  if (!pf.active) return gridToAscii(pf.grid);
  const picture = [...pf.grid];
  for (const half of pairCells(pf.active.colours, pf.active.placement)) {
    if (half.row >= 0) setCell(picture, half.col, half.row, { kind: 'square', colour: half.colour, link: half.link });
  }
  return gridToAscii(picture);
}

/** A small, stable summary for scenarios and the HUD. */
export function summarizePlayfield(pf: Playfield): PlayfieldSummary {
  return {
    phase: pf.phase,
    level: pf.config.level,
    trianglesLeft: pf.trianglesLeft,
    score: pf.score,
    pieceIndex: pf.pieceIndex,
    chain: pf.chain,
  };
}
