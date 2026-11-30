/**
 * One seat's board and everything that happens on it, advanced a tick at a time: a pair enters,
 * falls under the seat's intent, locks, the board clears and settles, queued junk lands, and the
 * next pair enters. A playfield reads nothing outside itself, so any number can run side by side.
 */
import { createRng, type EventSink, type Rng } from '@arcade/core';
import { type ActivePair, drawPair, steerPair } from './active.ts';
import type { GameEvent } from './events.ts';
import { generateLevelBoard } from './generate.ts';
import { gridToAscii, setCell } from './grid.ts';
import { dropRow, pairCells } from './pair.ts';
import type { StreakState } from './scoring.ts';
import {
  completeSettleStep,
  isFinished,
  lockPair,
  nextSettleStep,
  type Resolution,
  type SettleStep,
  spawnOrTopOut,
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
  /**
   * A copy of another browser's board, advanced only by `applyMove` and `applyFinish`, never by
   * ticks. Defaults to false.
   */
  replica?: boolean;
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
  /** The move or junk batch being resolved after a lock, or null. */
  resolution: Resolution | null;
  /** Inbox batches that land before the next spawn: those queued when the last move settled, minus the ones landed since. */
  junkDue: number;
  /**
   * The streak and the tick its window closes, moved only by triangle-clearing move locks (see
   * `nextStreak`), so a replica rebuilds it from record ticks. Starts at 0, closed, each level.
   */
  streak: StreakState;
}

/** The parts of a playfield that every board starts afresh: everything but its identity, streams and running counts. */
export type BoardStart = Omit<
  Playfield,
  'config' | 'events' | 'sequence' | 'junk' | 'next' | 'pieceIndex' | 'score' | 'tick'
>;

/**
 * The state a playfield starts a board in, before its first pair enters: nothing in play,
 * nothing queued, no chain and the streak at 0, closed. `createPlayfield` builds every playfield
 * from it, and the tutorial resets its board with it, so the two cannot drift apart.
 */
export function boardStart(grid: Grid): BoardStart {
  return {
    grid,
    phase: 'entering',
    active: null,
    piecesLocked: 0,
    trianglesLeft: grid.filter((cell) => cell?.kind === 'triangle').length,
    chain: 0,
    clearing: [],
    phaseTimer: 0,
    inbox: [],
    outbox: [],
    junkApplied: 0,
    resolution: null,
    junkDue: 0,
    streak: { streak: 0, expiresAt: 0 },
  };
}

/**
 * A playfield at the start of a level: triangles placed, the first pair spawned (with
 * `piece.spawned` emitted) and the next one drawn.
 */
export function createPlayfield(config: PlayfieldConfig, events: EventSink<GameEvent>): Playfield {
  const sequence = createRng(config.sequenceSeed);
  const pf: Playfield = {
    ...boardStart(generateLevelBoard(config.level, config.boardSeed)),
    config,
    events,
    next: drawPair(sequence),
    pieceIndex: 0,
    score: config.score ?? 0,
    tick: 0,
    sequence,
    junk: createRng(config.junkSeed),
  };
  spawnOrTopOut(pf);
  return pf;
}

/** The phase a step waits in and for how long. A junk batch lands with no wait. */
const STEP_WAITS: Record<Exclude<SettleStep, 'done' | 'junk'>, { phase: PlayfieldPhase; ticks: number }> = {
  fall: { phase: 'settling', ticks: FALL_STEP_TICKS },
  clear: { phase: 'clearing', ticks: CLEAR_TICKS },
  spawn: { phase: 'entering', ticks: ENTRY_TICKS },
};

/** The step a waiting phase completes when its timer runs out. */
const PHASE_STEPS: Partial<Record<PlayfieldPhase, Exclude<SettleStep, 'done' | 'junk'>>> = {
  settling: 'fall',
  clearing: 'clear',
  entering: 'spawn',
};

/** Walks `nextSettleStep` until a step needs waiting for, and starts that wait. */
function startNextWait(pf: Playfield): void {
  for (;;) {
    const step = nextSettleStep(pf);
    if (step === 'done') return;
    if (step === 'junk') {
      completeSettleStep(pf, step);
      continue;
    }
    pf.phase = STEP_WAITS[step].phase;
    pf.phaseTimer = STEP_WAITS[step].ticks;
    return;
  }
}

/**
 * Advances the playfield one tick. Does nothing once it is `cleared` or `toppedOut`.
 *
 * @throws {Error} When the playfield is a replica, which only records advance.
 */
export function stepPlayfield(pf: Playfield, intent: Intent): void {
  if (pf.config.replica) {
    throw new Error(`stepPlayfield: seat ${pf.config.seat} is a replica; advance it with applyMove`);
  }
  if (isFinished(pf)) return;
  pf.tick += 1;
  if (pf.phase === 'falling') {
    const locked = steerPair(pf, intent);
    if (!locked) return;
    lockPair(pf, locked.at, locked.hard);
    startNextWait(pf);
    return;
  }
  const step = PHASE_STEPS[pf.phase];
  if (!step) return;
  pf.phaseTimer -= 1;
  if (pf.phaseTimer > 0) return;
  completeSettleStep(pf, step);
  startNextWait(pf);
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
