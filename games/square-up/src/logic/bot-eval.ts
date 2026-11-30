/**
 * How the CPU judges a placement: lock the pair on a copy of the board, let it clear and fall as
 * the playfield's own lock and settle steps would (sharing their pair writing, line finding,
 * clearing and falling), and score what is left. Pure functions of a grid, so they never touch a
 * live playfield.
 */
import { SPAWN } from './active.ts';
import { cellAt } from './grid.ts';
import { MAX_JUNK, MIN_ATTACK_LINES } from './junk.ts';
import { fits, writePair } from './pair.ts';
import { fallStep, findLines, removeCells } from './resolve.ts';
import { COLS, type Colour, type Grid, type PairColours, type Placement, ROWS } from './types.ts';

/** What a placement does to a board once everything has cleared and fallen. */
export interface Outcome {
  grid: Grid;
  triangles: number;
  /** Lines cleared across the whole move, every chain step; two or more is what sends junk. */
  lines: number;
  chainSteps: number;
}

/** A copy of the grid whose cells can be changed without touching the original. */
function copyGrid(grid: Grid): Grid {
  return grid.map((cell) => (cell ? { ...cell } : null));
}

/** Locks the pair on a copy of the grid and clears and drops until it is stable, as a lock on the playfield does. */
export function resolveOnCopy(grid: Grid, colours: PairColours, at: Placement): Outcome {
  const copy = copyGrid(grid);
  writePair(copy, colours, at);
  const outcome: Outcome = { grid: copy, triangles: 0, lines: 0, chainSteps: 0 };
  for (;;) {
    while (fallStep(copy));
    const lines = findLines(copy);
    if (lines.length === 0) return outcome;
    outcome.chainSteps += 1;
    outcome.lines += lines.length;
    // A cell where a row line crosses a column line is listed twice; the second removal finds it empty.
    outcome.triangles += removeCells(
      copy,
      lines.flatMap((line) => line.cells),
    );
  }
}

/** Tuned weights; see the notes on `scoreOutcome`. */
const TRIANGLE_WEIGHT = 1000;
const LINE_WEIGHT = 120;
const CHAIN_WEIGHT = 150;
/** Per line, up to four, of a move that clears two or more lines across its chain: it sends junk. */
const ATTACK_WEIGHT = 90;
const TOP_OUT_PENALTY = 100000;
const HEIGHT_WEIGHT = 3;
const HOLE_WEIGHT = 4;

/** Rows from the floor to the top of the highest column. */
function stackHeight(grid: Grid): number {
  const topRow = grid.findIndex((cell) => cell !== null);
  return topRow === -1 ? 0 : ROWS - Math.floor(topRow / COLS);
}

/** Empty cells with something above them in the same column. */
function holeCount(grid: Grid): number {
  let holes = 0;
  for (let col = 0; col < COLS; col++) {
    let covered = false;
    for (let row = 0; row < ROWS; row++) {
      if (cellAt(grid, col, row)) covered = true;
      else if (covered) holes += 1;
    }
  }
  return holes;
}

/** Score for a run of two or three same-colour cells, by length; a run holding a triangle is worth double. */
const RUN_WEIGHTS: readonly number[] = [0, 0, 8, 50];

/** The `runScore` of one row or column, given as the index of its first cell, the step between cells and its length. */
function scanRuns(grid: Grid, first: number, step: number, length: number): number {
  let score = 0;
  let colour: Colour | null = null;
  let run = 0;
  let hasTriangle = false;
  for (let at = 0; at <= length; at++) {
    const cell = at < length ? (grid[first + at * step] ?? null) : null;
    if (cell && cell.colour === colour) {
      run += 1;
      hasTriangle ||= cell.kind === 'triangle';
      continue;
    }
    score += (RUN_WEIGHTS[run] ?? 0) * (hasTriangle ? 2 : 1);
    colour = cell?.colour ?? null;
    run = cell ? 1 : 0;
    hasTriangle = cell?.kind === 'triangle';
  }
  return score;
}

/** Rewards runs of matching cells that are one or two squares short of a line, triangles most of all. */
function runScore(grid: Grid): number {
  let score = 0;
  for (let row = 0; row < ROWS; row++) score += scanRuns(grid, row * COLS, 1, COLS);
  for (let col = 0; col < COLS; col++) score += scanRuns(grid, col, COLS, ROWS);
  return score;
}

/**
 * How good a resolved board is: triangles and lines cleared first, a bonus for a move that clears
 * two or more lines across its chain (it sends `min(lines, 4)` junk, as `junkFor` does), then a
 * tidy low stack.
 */
export function scoreOutcome({ grid, triangles, lines, chainSteps }: Outcome): number {
  const clearing = triangles * TRIANGLE_WEIGHT + lines * LINE_WEIGHT + Math.max(0, chainSteps - 1) * CHAIN_WEIGHT;
  const attack = lines >= MIN_ATTACK_LINES ? Math.min(lines, MAX_JUNK) * ATTACK_WEIGHT : 0;
  const blocked = fits(grid, SPAWN) ? 0 : TOP_OUT_PENALTY;
  return (
    clearing + attack - blocked - stackHeight(grid) * HEIGHT_WEIGHT - holeCount(grid) * HOLE_WEIGHT + runScore(grid)
  );
}
