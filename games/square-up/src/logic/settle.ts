/**
 * What follows a lock: writing the pair onto the board, then clearing lines, letting squares fall,
 * counting the chain, scoring, sending junk and landing queued junk. Each step exists once and is
 * called both by the ticked playfield, which waits between steps, and by the instant path a replica
 * uses, so the two cannot disagree about the result.
 */

import { enterNextPair } from './active.ts';
import type { ClearedCell } from './events.ts';
import { cellAt, setCell } from './grid.ts';
import { hashPlayfield } from './hash.ts';
import { junkColumns, junkFor } from './junk.ts';
import { fits, pairCells } from './pair.ts';
import type { Playfield } from './playfield.ts';
import { fallStep, findLines, removeCells } from './resolve.ts';
import { trianglePoints } from './scoring.ts';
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
    setCell(pf.grid, half.col, half.row, {
      kind: 'square',
      colour: half.colour,
      link: bothOnBoard ? half.link : 'none',
    });
  }
  pf.active = null;
  pf.piecesLocked += 1;
  pf.chain = 0;
  const move: LockedMove = { index, ...at, tick: pf.tick, junkApplied: pf.junkApplied };
  pf.resolution = { move, lineColours: [], triangles: 0 };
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
 * @returns False when the board has no lines, which ends the resolution's clearing.
 */
export function startClearStep(pf: Playfield): boolean {
  const resolution = currentResolution(pf);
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

/** Removes the clearing cells and scores their triangles on the resolution's ladder. */
export function finishClearStep(pf: Playfield): void {
  const resolution = currentResolution(pf);
  const triangles = removeCells(pf.grid, pf.clearing);
  for (let i = 0; i < triangles; i++) {
    resolution.triangles += 1;
    pf.score += trianglePoints(resolution.triangles, pf.config.speed);
  }
  pf.trianglesLeft -= triangles;
  pf.clearing = [];
}

/**
 * Ends the resolution once the board is stable with no lines. A move emits `move.settled`, sends
 * junk for two or more lines, and fixes how many queued batches land before the next spawn. Then,
 * with no triangles left, the playfield is cleared.
 *
 * @returns The move's record, or null when the resolution was a junk batch.
 */
export function finishResolution(pf: Playfield): MoveRecord | null {
  const { move, lineColours, triangles } = currentResolution(pf);
  pf.resolution = undefined;
  pf.chain = 0;
  let record: MoveRecord | null = null;
  if (move) {
    const seat = pf.config.seat;
    record = { ...move, hash: hashPlayfield(pf) };
    pf.events.emit({ type: 'move.settled', seat, record, lines: lineColours.length, triangles });
    const batch = junkFor(lineColours);
    if (batch) {
      pf.outbox.push(batch);
      pf.events.emit({ type: 'junk.sent', seat, colours: batch.colours });
    }
    pf.junkDue = pf.inbox.length;
  }
  if (pf.trianglesLeft === 0) finish(pf, 'cleared');
  return record;
}

/** True when a queued batch is due to land before the next spawn. */
export function junkWaiting(pf: Playfield): boolean {
  return (pf.junkDue ?? 0) > 0 && pf.inbox.length > 0;
}

/**
 * Lands the oldest inbox batch: one loose square at row 0 of each of its columns, skipped where
 * that cell is taken. Emits `junk.dropped` and starts resolving the batch on a fresh scoring ladder.
 *
 * @throws {Error} When the inbox is empty.
 */
export function dropBatch(pf: Playfield): void {
  const batch = pf.inbox.shift();
  if (!batch) throw new Error(`dropBatch: seat ${pf.config.seat} has no junk queued`);
  const columns: number[] = [];
  const colours: Colour[] = [];
  junkColumns(batch.colours.length, pf.junk).forEach((col, i) => {
    const colour = batch.colours[i] as Colour;
    if (cellAt(pf.grid, col, 0)) return;
    setCell(pf.grid, col, 0, { kind: 'square', colour, link: 'none' });
    columns.push(col);
    colours.push(colour);
  });
  pf.junkApplied += 1;
  pf.junkDue = Math.max(0, (pf.junkDue ?? 0) - 1);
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
 * Runs the current resolution to its end with no waiting: falls, clears and chain steps until the
 * board is stable with no lines, then `finishResolution`.
 *
 * @returns The move's record, or null for a junk batch.
 */
export function resolveNow(pf: Playfield): MoveRecord | null {
  for (;;) {
    while (fallStep(pf.grid));
    if (!startClearStep(pf)) break;
    finishClearStep(pf);
  }
  return finishResolution(pf);
}

/** Lands one queued batch and resolves it with no waiting. */
export function landBatchNow(pf: Playfield): void {
  dropBatch(pf);
  resolveNow(pf);
}

/**
 * Places the playfield's active pair at `at` and resolves everything it causes with no waiting:
 * clears, falls, chains, score, `move.settled`, then queued junk, then the next spawn or a final
 * phase. Emits the same events the ticked path would.
 *
 * @throws {Error} When there is no active pair or the placement does not fit the board.
 */
export function settleLock(pf: Playfield, at: Placement): void {
  if (!pf.active) throw new Error(`settleLock: seat ${pf.config.seat} has no pair in play`);
  if (!fits(pf.grid, at)) {
    throw new Error(`settleLock: placement (${at.col}, ${at.row}, ${at.orientation}) does not fit the board`);
  }
  lockPair(pf, at, false);
  resolveNow(pf);
  while (!isFinished(pf) && junkWaiting(pf)) landBatchNow(pf);
  if (!isFinished(pf)) spawnOrTopOut(pf);
}

function currentResolution(pf: Playfield): Resolution {
  if (!pf.resolution) throw new Error(`settle: seat ${pf.config.seat} is not resolving a move or junk batch`);
  return pf.resolution;
}
