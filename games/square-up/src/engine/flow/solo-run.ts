/**
 * One solo run between the difficulty pick and its game-over panel: which difficulty, its stats,
 * and the wait between a level ending and its panel, so the board's burst or grey-out plays first.
 */
import type { RunResult } from '../../logic/best.ts';
import type { DifficultyId } from '../../logic/difficulty.ts';
import type { Match } from '../../logic/match.ts';
import { advanceEnding } from './ending-wait.ts';
import { createRunStats, type RunStats, startLevelStats } from './run-stats.ts';

/** Which results panel a finished level leads to. */
export type RunEnding = 'levelClear' | 'gameOver';

/** Ticks from a board clearing to the level-clear panel: the burst. */
export const LEVEL_CLEAR_DELAY_TICKS = 40;
/** Ticks from a top-out to the game-over panel: the grey-out. */
export const GAME_OVER_DELAY_TICKS = 60;

/** A solo run in progress. */
export interface SoloRun {
  difficulty: DifficultyId;
  stats: RunStats;
  /** Ticks left before the results panel shows, once the level has ended; null while it is played. */
  wait: number | null;
}

/** A run at its first level. */
export function createSoloRun(difficulty: DifficultyId): SoloRun {
  return { difficulty, stats: createRunStats(), wait: null };
}

/**
 * Counts down to the results panel once the match has left `playing` (the level clear's wait or
 * the grey-out's), and returns which panel to show on the tick the wait runs out. Returns null
 * while playing and on every other tick.
 */
export function advanceRunEnding(run: SoloRun, match: Match): RunEnding | null {
  const kind: RunEnding = match.status === 'between' ? 'levelClear' : 'gameOver';
  const delay = kind === 'levelClear' ? LEVEL_CLEAR_DELAY_TICKS : GAME_OVER_DELAY_TICKS;
  return advanceEnding(run, match.status !== 'playing', delay) ? kind : null;
}

/** Clears the ending and starts the next level's tally, once the match has moved to its next level. */
export function startNextLevel(run: SoloRun): void {
  run.wait = null;
  startLevelStats(run.stats);
}

/** The result for a results panel: the level just played (`level`) or the whole run (`run`). */
export function runResult(run: SoloRun, match: Match, scope: 'level' | 'run'): RunResult {
  const tally = run.stats[scope];
  return {
    difficulty: run.difficulty,
    level: match.handicaps[0]?.level ?? 0,
    score: match.seats[0]?.score ?? 0,
    triangles: tally.triangles,
    bestChain: tally.bestChain,
    ticks: tally.ticks,
  };
}
