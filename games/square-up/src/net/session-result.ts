/**
 * How one online game is decided, the same on both screens from the same facts. Each side sends
 * at most these per game: its finish (its board cleared or topped out), a yield (it heard the
 * other's finish while playing and froze), and a claim (the other side went away or silent).
 *
 * - One side claimed and nothing at all came from the other: the claim wins.
 * - Otherwise both sides must have said something. A claim from a side with no finish or yield
 *   stands as a yield, because it crossed the other's finish and both drop it.
 * - A finish against a yield: a clear wins for the finisher, a top-out loses for them.
 * - Two finishes within `DRAW_WINDOW_TICKS` are a draw; otherwise a clear beats a top-out, the
 *   earlier of two clears wins, and the later of two top-outs wins.
 * - Neither side finished (two claims crossed): a draw.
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
}

/** A side that has said nothing yet this game. */
export const NO_FACTS: SideFacts = { finish: null, yielded: false, claim: null };

/** Two finishes at most this many ticks apart are a draw. */
export const DRAW_WINDOW_TICKS = 120;

const DRAW: GameResult = { winner: null, reason: 'draw' };

/** True once the side has sent anything that ends its part in the game. */
export function hasSpoken(side: SideFacts): boolean {
  return side.finish !== null || side.yielded || side.claim !== null;
}

function other(seat: OnlineSeat): OnlineSeat {
  return seat === 0 ? 1 : 0;
}

/** A finish against a side that yielded: the finisher's outcome decides. */
function finishAgainstYield(finisher: OnlineSeat, outcome: FinishFact['outcome']): GameResult {
  return outcome === 'cleared'
    ? { winner: finisher, reason: 'cleared' }
    : { winner: other(finisher), reason: 'toppedOut' };
}

function twoFinishes(first: FinishFact, second: FinishFact): GameResult {
  if (Math.abs(first.tick - second.tick) <= DRAW_WINDOW_TICKS) return DRAW;
  if (first.outcome !== second.outcome) {
    return { winner: first.outcome === 'cleared' ? 0 : 1, reason: 'cleared' };
  }
  const firstIsEarlier = first.tick < second.tick;
  if (first.outcome === 'cleared') return { winner: firstIsEarlier ? 0 : 1, reason: 'cleared' };
  return { winner: firstIsEarlier ? 1 : 0, reason: 'toppedOut' };
}

/**
 * The result of the game from what both seats have sent, indexed by seat, or null while it is
 * not decided yet. A claim win can later give way to a finish or yield that crossed it.
 */
export function decideGame(facts: readonly [SideFacts, SideFacts]): GameResult | null {
  const [seat0, seat1] = facts;
  const spoke0 = hasSpoken(seat0);
  const spoke1 = hasSpoken(seat1);
  if (spoke0 !== spoke1) {
    const speaker: OnlineSeat = spoke0 ? 0 : 1;
    const claim = facts[speaker].claim;
    return claim ? { winner: speaker, reason: claim } : null;
  }
  if (!spoke0) return null;
  if (seat0.finish && seat1.finish) return twoFinishes(seat0.finish, seat1.finish);
  if (seat0.finish) return finishAgainstYield(0, seat0.finish.outcome);
  if (seat1.finish) return finishAgainstYield(1, seat1.finish.outcome);
  return DRAW;
}
