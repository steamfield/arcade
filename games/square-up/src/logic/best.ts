/** A finished solo run and how it compares with the saved best for its difficulty. */
import type { DifficultyId } from './difficulty.ts';
import type { SaveData } from './save.ts';

/** What a solo run reached. */
export interface RunResult {
  difficulty: DifficultyId;
  /** The level the run ended on (or just cleared). */
  level: number;
  score: number;
  /** Triangles cleared in the run. */
  triangles: number;
  /** The longest chain, in steps. */
  bestChain: number;
  /** Ticks spent playing, pauses left out. */
  ticks: number;
}

/**
 * A copy of `save` with the result folded into that difficulty's best: the higher score and the
 * higher level are kept separately. `isBest` is true when the score beat the saved one (a first
 * result counts; a tie or a score of zero does not).
 */
export function recordBest(save: SaveData, result: RunResult): { save: SaveData; isBest: boolean } {
  const saved = save.solo.best[result.difficulty];
  const merged = saved
    ? { score: Math.max(saved.score, result.score), level: Math.max(saved.level, result.level) }
    : { score: result.score, level: result.level };
  return {
    save: { ...save, solo: { ...save.solo, best: { ...save.solo.best, [result.difficulty]: merged } } },
    isBest: result.score > (saved?.score ?? 0),
  };
}
