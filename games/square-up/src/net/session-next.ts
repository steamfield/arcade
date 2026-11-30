/**
 * The handshake between online games: each seat asks for the next game with a `next` message, and
 * the next game starts once both have. A side that won by claim is owed the opponent's `next`
 * once it has asked itself, since a rival who went away or silent may never answer.
 */
import type { GameResult, OnlineSeat } from './contracts.ts';
import { otherSeat } from './session-result.ts';

/** Which seats have asked for the next game, by seat. */
export type NextReady = [boolean, boolean];

/** Nobody has asked yet: how every result starts. */
export function nobodyReady(): NextReady {
  return [false, false];
}

/** The asks with `seat`'s added. */
export function withReady(ready: Readonly<NextReady>, seat: OnlineSeat): NextReady {
  const next: NextReady = [ready[0], ready[1]];
  next[seat] = true;
  return next;
}

/** True once both seats have asked, so the next game can start. */
export function bothReady(ready: Readonly<NextReady>): boolean {
  return ready[0] && ready[1];
}

/** True when the local seat won the last game by claim and has asked for the next one, but the opponent has not. */
export function nextOwed(decided: GameResult | null, localSeat: OnlineSeat, ready: Readonly<NextReady>): boolean {
  const claimWon = decided?.winner === localSeat && (decided.reason === 'away' || decided.reason === 'silent');
  return claimWon && ready[localSeat] && !ready[otherSeat(localSeat)];
}
