/**
 * The versus match behind an online session, and the words for what went wrong when the
 * opponent's frames stop fitting it. Pure: the session builds the match and warns with these.
 */
import { difficulty } from '../logic/difficulty.ts';
import type { MatchConfig } from '../logic/match.ts';
import type { FinishRecord, MoveRecord } from '../logic/types.ts';
import type { DesyncReason, OnlineSeat, StartInfo } from './contracts.ts';

/** Game wins that take an online match. */
export const WINS_NEEDED = 3;

/** The versus match a start describes, with the opponent's seat a replica. */
export function matchConfig(start: StartInfo, remoteSeat: OnlineSeat): MatchConfig {
  return {
    mode: 'versus',
    seed: start.seed,
    pace: start.pace,
    seats: start.picks.map((pick) => {
      const { level, speed } = difficulty(pick);
      return { level, speed };
    }),
    winsNeeded: WINS_NEEDED,
    evenItOut: start.evenItOut,
    replicaSeats: [remoteSeat],
  };
}

/** What was wrong with an opponent's record that the replica refused, for the desync warning. */
export function recordProblem(
  kind: 'lock' | 'finish',
  record: MoveRecord | FinishRecord,
  reason: DesyncReason,
): string {
  const what = `their ${kind} for piece ${record.index} (tick ${record.tick})`;
  if (reason === 'order') return `${what} does not follow on from the last record applied`;
  if (reason === 'placement') return `${what} puts the pair where it cannot rest`;
  return `${what} leaves a board whose hash differs from theirs`;
}

/** What was wrong with binary that does not decode, for the desync warning. */
export function frameProblem(bytes: Uint8Array): string {
  return `${bytes.length} bytes of binary with tag ${bytes[0] ?? 'none'} do not decode`;
}
