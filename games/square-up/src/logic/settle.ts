/**
 * What follows a lock: writing the pair onto the board, then clearing lines, letting squares fall,
 * counting the chain, scoring, sending junk and landing queued junk. Each step exists once and is
 * called both by the ticked playfield, which waits between steps, and by the instant path a replica
 * uses, so the two cannot disagree about the result.
 */
import type { Playfield } from './playfield.ts';
import type { Placement } from './types.ts';

/**
 * Places the playfield's active pair at `at` and resolves everything it causes with no waiting:
 * clears, falls, chains, score, `move.settled`, then queued junk, then the next spawn or a final
 * phase. Emits the same events the ticked path would.
 *
 * @throws {Error} When there is no active pair or the placement does not fit the board.
 */
export function settleLock(_pf: Playfield, _at: Placement): void {
  throw new Error('settleLock: not implemented');
}
