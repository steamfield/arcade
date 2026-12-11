/**
 * Following another seat's playfield from its move records alone. The replica never sees the
 * other player's input: each record says where a piece ended up, and the board's hash afterwards
 * proves both sides agree.
 *
 * A replica never spawns ahead. Between records it rests as the live board was at `move.settled`:
 * no pair in play, phase `entering`. Only piece 0, spawned by `createPlayfield`, is in play before
 * its record arrives. Each record then lands the junk it counts, spawns, locks and resolves.
 */
import { enterNextPair, spawnCellsFree } from './active.ts';
import { hashPlayfield } from './hash.ts';
import { canRest } from './pair.ts';
import type { Playfield } from './playfield.ts';
import { completeSettleStep, finish, isFinished, lockPair, resolveBoard } from './settle.ts';
import type { FinishRecord, MoveRecord } from './types.ts';

/**
 * Whether a record applied cleanly. `order` means it was not the next piece; `placement` means the
 * piece cannot rest where the record puts it; `hash` means the boards differ.
 */
export type ApplyResult = { ok: true } | { ok: false; reason: 'hash' | 'order' | 'placement' };

const OK: ApplyResult = { ok: true };
const OUT_OF_ORDER: ApplyResult = { ok: false, reason: 'order' };
const HASH_MISMATCH: ApplyResult = { ok: false, reason: 'hash' };
const BAD_PLACEMENT: ApplyResult = { ok: false, reason: 'placement' };

/** Puts the replica back at rest between records, with no pair in play. */
function rest(pf: Playfield): void {
  if (isFinished(pf)) return;
  pf.active = null;
  pf.phase = 'entering';
  pf.phaseTimer = 0;
}

/** Leaves the replica at rest and reports why the record was refused. */
function refuse(pf: Playfield, result: ApplyResult): ApplyResult {
  rest(pf);
  return result;
}

/** The piece the replica's next lock record must carry, including the pair spawned at creation. */
export function nextLockIndex(pf: Playfield): number {
  return pf.active ? pf.pieceIndex - 1 : pf.pieceIndex;
}

/**
 * True when the record's piece and junk count follow on from what the replica has applied: the
 * next piece, no fewer batches than already landed, and the missing ones waiting in the inbox.
 * Piece 0 is already in play, so no junk can have landed before it.
 */
function followsOn(pf: Playfield, index: number, junkApplied: number): boolean {
  const preSpawned = pf.active !== null;
  const missing = junkApplied - pf.junkApplied;
  if (index !== nextLockIndex(pf) || missing < 0 || missing > pf.inbox.length) return false;
  return !preSpawned || missing === 0;
}

/** Lands inbox batches until `junkApplied` have landed in total, resolving each with no waiting. */
function landJunkUpTo(pf: Playfield, junkApplied: number): void {
  while (pf.junkApplied < junkApplied && !isFinished(pf)) {
    completeSettleStep(pf, 'junk');
    resolveBoard(pf);
  }
}

/**
 * Applies one move record to a replica: lands inbox batches until `junkApplied` matches the
 * record, places the piece where the record says, resolves it, and compares hashes. On any
 * failure the replica is left at rest with no pair in play.
 */
export function applyMove(pf: Playfield, record: MoveRecord): ApplyResult {
  if (isFinished(pf) || !followsOn(pf, record.index, record.junkApplied)) return OUT_OF_ORDER;
  pf.tick = record.tick;
  landJunkUpTo(pf, record.junkApplied);
  const at = { col: record.col, row: record.row, orientation: record.orientation };
  // The live board went on to lock this piece, so junk ending the board or a blocked spawn means they differ.
  if (isFinished(pf)) return refuse(pf, HASH_MISMATCH);
  if (!canRest(pf.grid, at)) return refuse(pf, BAD_PLACEMENT);
  if (!pf.active && !enterNextPair(pf)) return refuse(pf, HASH_MISMATCH);
  lockPair(pf, at, false);
  resolveBoard(pf);
  rest(pf);
  return hashPlayfield(pf) === record.hash ? OK : HASH_MISMATCH;
}

/**
 * Brings a replica to the end the record describes: lands inbox batches until `junkApplied`
 * matches, then checks the replica is in the record's final phase with the same hash. After a move
 * that itself cleared the board this only checks.
 */
export function applyFinish(pf: Playfield, record: FinishRecord): ApplyResult {
  if (!isFinished(pf)) {
    if (pf.active || !followsOn(pf, record.index, record.junkApplied)) return OUT_OF_ORDER;
    pf.tick = record.tick;
    landJunkUpTo(pf, record.junkApplied);
    // The live board's next spawn was blocked; if the replica's spawn cells are free they differ.
    if (!isFinished(pf) && !spawnCellsFree(pf)) finish(pf, 'toppedOut');
  } else if (record.index !== pf.pieceIndex) {
    return OUT_OF_ORDER;
  }
  if (pf.phase !== record.outcome || hashPlayfield(pf) !== record.hash) return HASH_MISMATCH;
  return OK;
}
