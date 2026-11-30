/**
 * What follows a lock: writing the pair onto the board, then clearing lines, letting squares fall,
 * counting the chain, scoring, sending junk and landing queued junk. `nextSettleStep` is the one
 * place that orders these steps; the ticked playfield walks it with a wait before each step's
 * completion, and the instant paths (`settleLock`, the replica) walk it with no waiting, so the
 * paths cannot disagree about the result.
 */
import { enterNextPair } from './active.ts';
import type { ClearedCell } from './events.ts';
import { cellAt, setCell } from './grid.ts';
import { hashPlayfield } from './hash.ts';
import { junkColumns, junkFor } from './junk.ts';
import { canRest, pairCells } from './pair.ts';
import type { Playfield } from './playfield.ts';
import { canFall, fallStep, findLines, removeCells } from './resolve.ts';
import { comboPoints, nextStreak, streakAt, streakPoints, trianglePoints } from './scoring.ts';
import { type CellPos, COLS, type Colour, type FinishRecord, type MoveRecord, type Placement } from './types.ts';

/** The lock a move resolution started from: everything its `MoveRecord` needs but the hash. */
export type LockedMove = Omit<MoveRecord, 'hash'>;

/** The move or junk batch whose clears are being worked through. */
export interface Resolution {
  /** The lock that started it, or null when a junk batch did. */
  move: LockedMove | null;
  /** The colour of each line cleared so far, in clear order. */
  lineColours: Colour[];
  /** Triangles cleared so far, which sets what the next one scores. */
  triangles: number;
}

/**
 * The next thing that happens after a lock: squares falling a row, a clear, a queued junk batch
 * landing, the next pair entering, or nothing because the playfield has ended or has a pair in play.
 */
export type SettleStep = 'fall' | 'clear' | 'junk' | 'spawn' | 'done';

/** True once the playfield has cleared its board or topped out. */
export function isFinished(pf: Playfield): boolean {
  return pf.phase === 'cleared' || pf.phase === 'toppedOut';
}

/**
 * Writes the active pair onto the board at `at`, emits `piece.locked` and starts resolving the
 * move. A half above row 0 is discarded and its partner left loose.
 *
 * @throws {Error} When there is no active pair.
 */
export function lockPair(pf: Playfield, at: Placement, hard: boolean): void {
  const pair = pf.active;
  if (!pair) throw new Error(`lockPair: seat ${pf.config.seat} has no pair in play`);
  const index = pf.pieceIndex - 1;
  pf.events.emit({ type: 'piece.locked', seat: pf.config.seat, index, hard });
  const halves = pairCells(pair.colours, at);
  const bothOnBoard = halves.every((half) => half.row >= 0);
  for (const half of halves) {
    if (half.row < 0) continue;
    const link = bothOnBoard ? half.link : 'none';
    setCell(pf.grid, half.col, half.row, { kind: 'square', colour: half.colour, link });
  }
  pf.active = null;
  pf.piecesLocked += 1;
  pf.chain = 0;
  const move: LockedMove = { index, ...at, tick: pf.tick, junkApplied: pf.junkApplied };
  pf.resolution = { move, lineColours: [], triangles: 0 };
}

/**
 * Decides the next step after a lock and does whatever happens at its start: a clear emits its
 * events and marks its cells, and a stable board with no lines ends the resolution. The caller
 * completes the step with `completeSettleStep`, at once or after the step's wait.
 */
export function nextSettleStep(pf: Playfield): SettleStep {
  if (isFinished(pf) || pf.active) return 'done';
  if (pf.resolution) {
    if (canFall(pf.grid)) return 'fall';
    if (startClearStep(pf, pf.resolution)) return 'clear';
    finishResolution(pf, pf.resolution);
    if (isFinished(pf)) return 'done';
  }
  return pf.junkDue > 0 && pf.inbox.length > 0 ? 'junk' : 'spawn';
}

/** Finishes a step `nextSettleStep` started. */
export function completeSettleStep(pf: Playfield, step: Exclude<SettleStep, 'done'>): void {
  if (step === 'fall') fallStep(pf.grid);
  else if (step === 'clear') finishClearStep(pf);
  else if (step === 'junk') dropBatch(pf);
  else spawnOrTopOut(pf);
}

/**
 * Runs falls and clears with no waiting until the board is stable with no lines.
 *
 * @returns The step that follows: a junk batch, the next spawn, or done.
 */
export function resolveBoard(pf: Playfield): 'junk' | 'spawn' | 'done' {
  for (;;) {
    const step = nextSettleStep(pf);
    if (step !== 'fall' && step !== 'clear') return step;
    completeSettleStep(pf, step);
  }
}

function clearedCell(pf: Playfield, pos: CellPos): ClearedCell {
  const cell = cellAt(pf.grid, pos.col, pos.row);
  if (!cell) throw new Error(`clearedCell: (${pos.col}, ${pos.row}) on seat ${pf.config.seat} is empty`);
  return { col: pos.col, row: pos.row, colour: cell.colour, kind: cell.kind };
}

/**
 * Looks for lines on the settled board. When there are any it counts a chain step, emits
 * `chain.step` (from the second step on) and one `line.cleared` per line, and marks their cells
 * as clearing.
 *
 * @returns False when the board has no lines.
 */
function startClearStep(pf: Playfield, resolution: Resolution): boolean {
  const lines = findLines(pf.grid);
  if (lines.length === 0) return false;
  pf.chain += 1;
  const seat = pf.config.seat;
  if (pf.chain >= 2) pf.events.emit({ type: 'chain.step', seat, chain: pf.chain });
  const clearing = new Map<number, CellPos>();
  for (const line of lines) {
    resolution.lineColours.push(line.colour);
    const cells = line.cells.map((pos) => clearedCell(pf, pos));
    pf.events.emit({ type: 'line.cleared', seat, colour: line.colour, cells, chain: pf.chain });
    // A cell where a row line crosses a column line is cleared once.
    for (const pos of line.cells) clearing.set(pos.row * COLS + pos.col, pos);
  }
  pf.clearing = [...clearing.values()];
  return true;
}

/**
 * Removes the clearing cells and scores their triangles on the resolution's ladder. A move's
 * triangles are multiplied by the streak as it stood at the move's lock tick; junk's are not.
 */
function finishClearStep(pf: Playfield): void {
  const resolution = pf.resolution;
  if (!resolution) throw new Error(`finishClearStep: seat ${pf.config.seat} is not resolving a move or junk batch`);
  const triangles = removeCells(pf.grid, pf.clearing);
  const streak = resolution.move ? streakAt(pf.streak, resolution.move.tick) : 0;
  for (let i = 0; i < triangles; i++) {
    resolution.triangles += 1;
    pf.score += streakPoints(trianglePoints(resolution.triangles, pf.config.speed), streak);
  }
  pf.trianglesLeft -= triangles;
  pf.clearing = [];
}

/**
 * Ends a resolution once the board is stable with no lines. A move scores its combo, moves the
 * streak and restarts its window when it cleared a triangle (emitting `streak.changed` only when
 * the value moved), emits `move.settled`, sends junk for two or more lines, and fixes how many
 * queued batches land before the next spawn. Then, with no triangles left, the playfield is
 * cleared. Junk batches do none of the move's part.
 */
function finishResolution(pf: Playfield, { move, lineColours, triangles }: Resolution): void {
  pf.resolution = null;
  pf.chain = 0;
  if (move) {
    const seat = pf.config.seat;
    const lines = lineColours.length;
    const combo = comboPoints(lines, pf.config.speed);
    pf.score += combo;
    if (triangles > 0) {
      const before = pf.streak.streak;
      pf.streak = nextStreak(pf.streak, move.tick, pf.config.speed);
      if (pf.streak.streak !== before) pf.events.emit({ type: 'streak.changed', seat, ...pf.streak });
    }
    const record: MoveRecord = { ...move, hash: hashPlayfield(pf) };
    pf.events.emit({ type: 'move.settled', seat, record, lines, triangles, combo });
    const batch = junkFor(lineColours);
    if (batch) {
      pf.outbox.push(batch);
      pf.events.emit({ type: 'junk.sent', seat, colours: [...batch.colours] });
    }
    pf.junkDue = pf.inbox.length;
  }
  if (pf.trianglesLeft === 0) finish(pf, 'cleared');
}

/**
 * Lands the oldest inbox batch: one loose square at row 0 of each of its columns, skipped where
 * that cell is taken (the column is still drawn). Emits `junk.dropped` and starts resolving the
 * batch on a fresh scoring ladder.
 *
 * @throws {Error} When the inbox is empty or the batch is not 2 to 4 squares; the inbox is left as it was.
 */
export function dropBatch(pf: Playfield): void {
  const batch = pf.inbox[0];
  if (!batch) throw new Error(`dropBatch: seat ${pf.config.seat} has no junk queued`);
  const drawn = junkColumns(batch.colours.length, pf.junk);
  pf.inbox.shift();
  const columns: number[] = [];
  const colours: Colour[] = [];
  drawn.forEach((col, i) => {
    const colour = batch.colours[i] as Colour;
    if (cellAt(pf.grid, col, 0)) return;
    setCell(pf.grid, col, 0, { kind: 'square', colour, link: 'none' });
    columns.push(col);
    colours.push(colour);
  });
  pf.junkApplied += 1;
  pf.junkDue = Math.max(0, pf.junkDue - 1);
  pf.chain = 0;
  pf.resolution = { move: null, lineColours: [], triangles: 0 };
  pf.events.emit({ type: 'junk.dropped', seat: pf.config.seat, columns, colours });
}

/** Ends the playfield, emitting the final event with its `FinishRecord`. */
export function finish(pf: Playfield, outcome: FinishRecord['outcome']): void {
  pf.phase = outcome;
  pf.active = null;
  const record: FinishRecord = {
    outcome,
    index: pf.pieceIndex,
    tick: pf.tick,
    junkApplied: pf.junkApplied,
    hash: hashPlayfield(pf),
  };
  const seat = pf.config.seat;
  if (outcome === 'cleared') pf.events.emit({ type: 'playfield.cleared', seat, finish: record });
  else pf.events.emit({ type: 'playfield.toppedOut', seat, finish: record });
}

/** Puts the next pair in play, or tops out when a spawn cell is taken. */
export function spawnOrTopOut(pf: Playfield): void {
  if (!enterNextPair(pf)) finish(pf, 'toppedOut');
}

/**
 * Places the playfield's active pair at `at` and resolves everything it causes with no waiting:
 * clears, falls, chains, score, `move.settled`, then queued junk, then the next spawn or a final
 * phase. Emits the same events the ticked path would.
 *
 * @throws {Error} When there is no active pair, or the placement does not fit, could still fall,
 * or has no half on the board.
 */
export function settleLock(pf: Playfield, at: Placement): void {
  if (!pf.active) throw new Error(`settleLock: seat ${pf.config.seat} has no pair in play`);
  if (!canRest(pf.grid, at)) {
    throw new Error(
      `settleLock: placement (${at.col}, ${at.row}, ${at.orientation}) must fit, rest on something and be on the board`,
    );
  }
  lockPair(pf, at, false);
  for (let step = nextSettleStep(pf); step !== 'done'; step = nextSettleStep(pf)) completeSettleStep(pf, step);
}
