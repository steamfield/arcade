/**
 * One versus match between its setup and its match-over panel: the picks it was started from,
 * who steers each seat, and the wait between a game ending and its panel, so the board's burst or
 * grey-out plays first.
 */
import { type Handicap, stepUp } from '../../logic/difficulty.ts';
import type { Match } from '../../logic/match.ts';
import type { SeatInfo } from '../seats.ts';
import { type SeatControl, seatControls } from './seat-intents.ts';
import type { VersusResult } from './versus-panels.ts';
import type { VersusPicks } from './versus-setup.ts';

/** Ticks from a game ending to its result or match-over panel. */
export const VERSUS_RESULT_DELAY_TICKS = 60;

/** A versus match in progress. */
export interface VersusRun {
  picks: VersusPicks;
  /** How each seat is steered in the current game. */
  controls: SeatControl[];
  /** Ticks left before the panel shows, once the game has ended; null while it is played. */
  wait: number | null;
}

/** A versus run for `match`'s first game. */
export function createVersusRun(picks: VersusPicks, match: Match): VersusRun {
  return { picks, controls: seatControls(picks, match), wait: null };
}

/**
 * Counts the wait from a game ending to its panel, offline and online: starts it on the first
 * ended tick, and is true only on the tick it runs out. False while playing and once the wait is
 * spent, so a match that changes status after its panel opened (the rival leaving between games)
 * never opens a second one here; the caller swaps that panel itself.
 */
export function advanceEnding(run: { wait: number | null }, ended: boolean): boolean {
  if (!ended) return false;
  if (run.wait === null) {
    run.wait = VERSUS_RESULT_DELAY_TICKS;
    return false;
  }
  if (run.wait === 0) return false;
  run.wait -= 1;
  return run.wait === 0;
}

/** Clears the ending and gives the seats fresh controls, once the match has moved to its next game. */
export function startNextVersusGame(run: VersusRun, match: Match): void {
  run.wait = null;
  run.controls = seatControls(run.picks, match);
}

/** Each seat's handicap for the next game, or null when Even it out leaves them as they are. */
function nextHandicaps(match: Match): Handicap[] | null {
  const winner = match.lastWinner;
  if (match.status !== 'between' || !match.config.evenItOut || winner === null) return null;
  const current = match.handicaps[winner] as Handicap;
  const raised = stepUp(current);
  if (raised.level === current.level && raised.speed === current.speed) return null;
  return match.handicaps.map((handicap, seat) => (seat === winner ? raised : handicap));
}

/** What the result or match-over panel shows for the game just finished. */
export function versusResult(match: Match, seats: readonly SeatInfo[]): VersusResult {
  const winner = match.status === 'over' ? match.winner : match.lastWinner;
  return { seats, wins: [...match.wins], winner, nextHandicaps: nextHandicaps(match) };
}
