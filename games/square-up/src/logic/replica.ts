/**
 * Following another seat's playfield from its move records alone. The replica never sees the
 * other player's input: each record says where a piece ended up, and the board's hash afterwards
 * proves both sides agree.
 *
 * A replica spawns the next pair as soon as a move settles, as the live board does when no junk
 * is due. When a later record shows junk landed before that pair entered, the replica takes the
 * pair back, lands the junk, and spawns again. A blocked spawn is left pending rather than called
 * a top-out, because junk the record has not reported yet might clear the spawn cells.
 */
import { enterNextPair, withdrawPair } from './active.ts';
import { hashPlayfield } from './hash.ts';
import { fits } from './pair.ts';
import type { Playfield } from './playfield.ts';
import { finish, isFinished, landBatchNow, lockPair, resolveNow } from './settle.ts';
import type { FinishRecord, MoveRecord } from './types.ts';

/** Whether a record applied cleanly. `order` means it was not the next piece; `hash` means the boards differ. */
export type ApplyResult = { ok: true } | { ok: false; reason: 'hash' | 'order' };

const OK: ApplyResult = { ok: true };
const OUT_OF_ORDER: ApplyResult = { ok: false, reason: 'order' };
const HASH_MISMATCH: ApplyResult = { ok: false, reason: 'hash' };

/** Pieces whose moves the replica has already settled. */
function settledPieces(pf: Playfield): number {
  return pf.active ? pf.pieceIndex - 1 : pf.pieceIndex;
}

/**
 * Lands inbox batches until the replica has applied `junkApplied` in total, taking back a pair it
 * spawned early so the junk lands first, as it did on the live board.
 *
 * @returns False when the inbox does not hold enough batches or the count has gone backwards.
 */
function catchUpJunk(pf: Playfield, junkApplied: number): boolean {
  const missing = junkApplied - pf.junkApplied;
  if (missing < 0 || missing > pf.inbox.length) return false;
  if (missing === 0) return true;
  if (pf.active) withdrawPair(pf);
  for (let landed = 0; landed < missing && !isFinished(pf); landed++) landBatchNow(pf);
  return true;
}

/**
 * Applies one move record to a replica: lands inbox batches until `junkApplied` matches the
 * record, places the piece where the record says, resolves it, and compares hashes.
 */
export function applyMove(pf: Playfield, record: MoveRecord): ApplyResult {
  if (isFinished(pf) || record.index !== settledPieces(pf)) return OUT_OF_ORDER;
  pf.tick = record.tick;
  if (!catchUpJunk(pf, record.junkApplied) || isFinished(pf)) return OUT_OF_ORDER;
  if (!pf.active && !enterNextPair(pf)) return OUT_OF_ORDER;
  const at = { col: record.col, row: record.row, orientation: record.orientation };
  if (!fits(pf.grid, at)) return HASH_MISMATCH;
  lockPair(pf, at, false);
  const settled = resolveNow(pf);
  // Junk the live board landed after this move shows up in the next record's `junkApplied`.
  pf.junkDue = 0;
  if (settled?.hash !== record.hash) return HASH_MISMATCH;
  if (isFinished(pf)) return OK;
  pf.phase = 'entering';
  pf.phaseTimer = 0;
  enterNextPair(pf);
  return OK;
}

/**
 * Brings a replica to the end the record describes: lands inbox batches until `junkApplied`
 * matches, then checks the replica is in the record's final phase with the same hash. After a move
 * that itself cleared the board this only checks.
 */
export function applyFinish(pf: Playfield, record: FinishRecord): ApplyResult {
  if (record.index !== settledPieces(pf)) return OUT_OF_ORDER;
  if (!isFinished(pf)) {
    pf.tick = record.tick;
    if (!catchUpJunk(pf, record.junkApplied)) return OUT_OF_ORDER;
    if (!isFinished(pf) && !pf.active && !enterNextPair(pf)) finish(pf, 'toppedOut');
  }
  if (pf.phase !== record.outcome || hashPlayfield(pf) !== record.hash) return HASH_MISMATCH;
  return OK;
}
