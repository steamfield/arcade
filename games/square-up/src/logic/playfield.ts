/**
 * One seat's board and everything that happens on it, advanced a tick at a time: a pair enters,
 * falls under the seat's intent, locks, the board clears and settles, queued junk lands, and the
 * next pair enters. A playfield reads nothing outside itself, so any number can run side by side.
 */
import type { EventSink, Rng } from '@arcade/core';
import type { ActivePair } from './active.ts';
import type { GameEvent } from './events.ts';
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
  /** The piece sequence stream. */
  readonly sequence: Rng;
  /** The junk column stream. */
  readonly junk: Rng;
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
export function createPlayfield(_config: PlayfieldConfig, _events: EventSink<GameEvent>): Playfield {
  throw new Error('createPlayfield: not implemented');
}

/** Advances the playfield one tick. Does nothing once it is `cleared` or `toppedOut`. */
export function stepPlayfield(_pf: Playfield, _intent: Intent): void {
  throw new Error('stepPlayfield: not implemented');
}

/** Where the pair in play would land if dropped now, or null when there is none. */
export function ghostPlacement(_pf: Playfield): Placement | null {
  throw new Error('ghostPlacement: not implemented');
}

/** The board as text with the pair in play drawn in as squares. */
export function playfieldToAscii(_pf: Playfield): string {
  throw new Error('playfieldToAscii: not implemented');
}

/** A small, stable summary for scenarios and the HUD. */
export function summarizePlayfield(_pf: Playfield): PlayfieldSummary {
  throw new Error('summarizePlayfield: not implemented');
}
