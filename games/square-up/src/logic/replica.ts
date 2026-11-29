/**
 * Following another seat's playfield from its move records alone. The replica never sees the
 * other player's input: each record says where a piece ended up, and the board's hash afterwards
 * proves both sides agree.
 */
import type { Playfield } from './playfield.ts';
import type { FinishRecord, MoveRecord } from './types.ts';

/** Whether a record applied cleanly. `order` means it was not the next piece; `hash` means the boards differ. */
export type ApplyResult = { ok: true } | { ok: false; reason: 'hash' | 'order' };

/**
 * Applies one move record to a replica: lands inbox batches until `junkApplied` matches the
 * record, places the piece where the record says, resolves it, and compares hashes.
 */
export function applyMove(_pf: Playfield, _record: MoveRecord): ApplyResult {
  throw new Error('applyMove: not implemented');
}

/**
 * Brings a replica to the end the record describes: lands inbox batches until `junkApplied`
 * matches, then checks the replica is in the record's final phase with the same hash. After a move
 * that itself cleared the board this only checks.
 */
export function applyFinish(_pf: Playfield, _record: FinishRecord): ApplyResult {
  throw new Error('applyFinish: not implemented');
}
