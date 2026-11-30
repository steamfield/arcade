/**
 * How one online game is decided, the same on both screens from the same facts. Each side sends
 * at most these per game: its finish (its board cleared or topped out), a yield (it heard the
 * other's finish while playing and froze), a claim (it had sent nothing, and the other side went
 * away or silent), and a concede (it was claimed against before it had sent anything).
 *
 * - A claim answered by a concede wins for the claimer. Two claims that cross are a draw.
 * - A claim answered by a finish is dropped: the claimer yields, and the finish decides.
 * - A finish against a yield: a clear wins for the finisher, a top-out loses for them.
 * - Of two finishes, a clear beats a top-out however far apart they are, as in local play. Two
 *   clears or two top-outs within `DRAW_WINDOW_TICKS` are a draw; further apart, the earlier of two
 *   clears wins and the later of two top-outs wins.
 * - Anything else is not decided yet; in particular a claim with no answer is not a result.
 */
import type { GameResult, OnlineSeat } from './contracts.ts';
import type { ClaimReason } from './messages.ts';

/** How a board ended and on which of its own ticks. */
export interface FinishFact {
  outcome: 'cleared' | 'toppedOut';
  tick: number;
}

/** What is known of one side's messages for the current game. */
export interface SideFacts {
  finish: FinishFact | null;
  yielded: boolean;
  claim: ClaimReason | null;
  conceded: boolean;
}

/** A side that has said nothing yet this game. */
export const NO_FACTS: SideFacts = { finish: null, yielded: false, claim: null, conceded: false };

/** Two finishes of the same outcome at most this many ticks apart are a draw. */
export const DRAW_WINDOW_TICKS = 120;

const DRAW: GameResult = { winner: null, reason: 'draw' };

/** True once the side has sent anything about this game, so it may no longer claim or concede. */
export function hasSpoken(side: SideFacts): boolean {
  return side.finish !== null || side.yielded || side.claim !== null || side.conceded;
}

/** The seat across the table. */
export function otherSeat(seat: OnlineSeat): OnlineSeat {
  return seat === 0 ? 1 : 0;
}

/** A finish against a side that yielded: the finisher's outcome decides. */
function finishAgainstYield(finisher: OnlineSeat, outcome: FinishFact['outcome']): GameResult {
  return outcome === 'cleared'
    ? { winner: finisher, reason: 'cleared' }
    : { winner: otherSeat(finisher), reason: 'toppedOut' };
}

/** Seat 0's finish against seat 1's. */
function twoFinishes(first: FinishFact, second: FinishFact): GameResult {
  if (first.outcome !== second.outcome) {
    return { winner: first.outcome === 'cleared' ? 0 : 1, reason: 'cleared' };
  }
  if (Math.abs(first.tick - second.tick) <= DRAW_WINDOW_TICKS) return DRAW;
  const firstIsEarlier = first.tick < second.tick;
  if (first.outcome === 'cleared') return { winner: firstIsEarlier ? 0 : 1, reason: 'cleared' };
  return { winner: firstIsEarlier ? 1 : 0, reason: 'toppedOut' };
}

/** A claim that stands: answered by a concede, or crossed by the other side's claim. */
function claimResult([seat0, seat1]: readonly [SideFacts, SideFacts]): GameResult | null {
  if (seat0.claim && seat1.conceded) return { winner: 0, reason: seat0.claim };
  if (seat1.claim && seat0.conceded) return { winner: 1, reason: seat1.claim };
  if (seat0.claim && seat1.claim) return DRAW;
  return null;
}

/** The result once both sides have finished or yielded, or null before. */
function boardResult([seat0, seat1]: readonly [SideFacts, SideFacts]): GameResult | null {
  const done0 = seat0.finish !== null || seat0.yielded;
  const done1 = seat1.finish !== null || seat1.yielded;
  if (!done0 || !done1) return null;
  if (seat0.finish && seat1.finish) return twoFinishes(seat0.finish, seat1.finish);
  if (seat0.finish) return finishAgainstYield(0, seat0.finish.outcome);
  if (seat1.finish) return finishAgainstYield(1, seat1.finish.outcome);
  return DRAW;
}

/** The result of the game from what both seats have sent, indexed by seat, or null while it is open. */
export function decideGame(facts: readonly [SideFacts, SideFacts]): GameResult | null {
  return claimResult(facts) ?? boardResult(facts);
}
