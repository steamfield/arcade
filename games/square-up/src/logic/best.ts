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
 * result counts; a tie does not).
 */
export function recordBest(_save: SaveData, _result: RunResult): { save: SaveData; isBest: boolean } {
  throw new Error('recordBest: not implemented');
}
