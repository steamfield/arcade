/**
 * Win rates of one CPU skill against another over many seeded first-to-3 matches: the number the
 * ladder checks and the unequal-skill table are built on.
 */
import { difficulty, type Handicap } from '../difficulty.ts';
import { simulateMatch } from './sim.ts';

/** What a series of matches between two skills came to. */
export interface SeriesResult {
  /** Matches won by the first skill named. */
  winsA: number;
  /** Matches won by the second skill named. */
  winsB: number;
  /** Matches that never produced a winner. */
  stalemates: number;
  /** Matches won by seat 0, whichever skill sat there. */
  seat0Wins: number;
  matches: number;
}

/** Options for a series. */
export interface SeriesConfig {
  skillA: number;
  skillB: number;
  matches: number;
  /** Both seats start here unless `seats` says otherwise. Defaults to Chill. */
  handicap?: Handicap;
  seats?: [Handicap, Handicap];
  evenItOut?: boolean;
  /** First seed; the series uses `firstSeed .. firstSeed + matches - 1`. Defaults to 1. */
  firstSeed?: number;
}

/** The longest one game may run before it counts as a draw: five minutes. */
const GAME_TICK_CAP = 18_000;
/** Games after which a match that keeps drawing is a stalemate. */
const MAX_GAMES = 12;

/**
 * Plays `matches` first-to-3 matches. When the skills differ, skill A sits in seat 0 on odd seeds
 * and seat 1 on even ones, so a seat advantage cannot favour either.
 */
export function playSeries(config: SeriesConfig): SeriesResult {
  const chill = difficulty('chill');
  const handicap = config.handicap ?? { level: chill.level, speed: chill.speed };
  const seats = config.seats ?? [handicap, handicap];
  const firstSeed = config.firstSeed ?? 1;
  const result: SeriesResult = { winsA: 0, winsB: 0, stalemates: 0, seat0Wins: 0, matches: config.matches };
  for (let seed = firstSeed; seed < firstSeed + config.matches; seed++) {
    const aInSeat1 = config.skillA !== config.skillB && seed % 2 === 0;
    const match = simulateMatch({
      seed,
      pace: 'classic',
      seats,
      skills: aInSeat1 ? [config.skillB, config.skillA] : [config.skillA, config.skillB],
      winsNeeded: 3,
      evenItOut: config.evenItOut ?? false,
      maxTicksPerGame: GAME_TICK_CAP,
      maxGames: MAX_GAMES,
    });
    if (match.winner === null) {
      result.stalemates += 1;
      continue;
    }
    if (match.winner === 0) result.seat0Wins += 1;
    const aWon = (match.winner === 1) === aInSeat1;
    if (aWon) result.winsA += 1;
    else result.winsB += 1;
  }
  return result;
}
