/**
 * How the CPU judges a placement: lock the pair on a copy of the board, let it clear and fall as
 * `settleLock` would, and score what is left. Pure functions of a grid, so they never touch a
 * live playfield.
 */
import { cellAt, setCell } from './grid.ts';
import { pairCells } from './pair.ts';
import { fallStep, removeCells } from './resolve.ts';
import { type CellPos, COLS, type Colour, type Grid, type PairColours, type Placement, ROWS } from './types.ts';

/** Where every pair enters; a board where it cannot is a lost one. */
export const SPAWN: Placement = { col: 3, row: 0, orientation: 0 };

/** The shortest run that clears, as in `findLines`. */
const MIN_LINE = 4;

/** What a placement does to a board once everything has cleared and fallen. */
export interface Outcome {
  grid: Grid;
  triangles: number;
  lines: number;
  chainSteps: number;
  /** The most lines one chain step cleared; two or more is what sends junk. */
  bestStep: number;
}

/** A copy of the grid whose cells can be changed without touching the original. */
function copyGrid(grid: Grid): Grid {
  return grid.map((cell) => (cell ? { ...cell } : null));
}

/**
 * Marks every cell of every run of `MIN_LINE` or more along one row or column, given as the index
 * of its first cell, the step between cells and its length. Returns how many runs.
 */
function markRuns(grid: Grid, marked: boolean[], first: number, step: number, length: number): number {
  let runs = 0;
  let colour: Colour | null = null;
  let start = 0;
  for (let at = 0; at <= length; at++) {
    const cell = at < length ? grid[first + at * step] : null;
    if (cell && cell.colour === colour) continue;
    if (colour !== null && at - start >= MIN_LINE) {
      runs += 1;
      for (let inRun = start; inRun < at; inRun++) marked[first + inRun * step] = true;
    }
    colour = cell?.colour ?? null;
    start = at;
  }
  return runs;
}

/** Marks the cells of every line on the board and returns how many lines there are. */
function markLines(grid: Grid, marked: boolean[]): number {
  let lines = 0;
  for (let row = 0; row < ROWS; row++) lines += markRuns(grid, marked, row * COLS, 1, COLS);
  for (let col = 0; col < COLS; col++) lines += markRuns(grid, marked, col, COLS, ROWS);
  return lines;
}

/** The positions of the marked cells. */
function markedPositions(marked: readonly boolean[]): CellPos[] {
  const positions: CellPos[] = [];
  marked.forEach((isMarked, index) => {
    if (isMarked) positions.push({ col: index % COLS, row: Math.floor(index / COLS) });
  });
  return positions;
}

/** Locks the pair on a copy of the grid and clears and drops until it is stable, as `settleLock` does. */
export function resolveOnCopy(grid: Grid, colours: PairColours, at: Placement): Outcome {
  const copy = copyGrid(grid);
  const halves = pairCells(colours, at);
  const bothOnBoard = halves.every((half) => half.row >= 0);
  for (const half of halves) {
    if (half.row < 0) continue;
    setCell(copy, half.col, half.row, { kind: 'square', colour: half.colour, link: bothOnBoard ? half.link : 'none' });
  }
  const outcome: Outcome = { grid: copy, triangles: 0, lines: 0, chainSteps: 0, bestStep: 0 };
  for (;;) {
    while (fallStep(copy));
    const marked: boolean[] = new Array<boolean>(COLS * ROWS).fill(false);
    const lines = markLines(copy, marked);
    if (lines === 0) return outcome;
    outcome.chainSteps += 1;
    outcome.lines += lines;
    outcome.bestStep = Math.max(outcome.bestStep, lines);
    outcome.triangles += removeCells(copy, markedPositions(marked));
  }
}

/** Tuned weights; see the notes on `scoreOutcome`. */
const TRIANGLE_WEIGHT = 1000;
const LINE_WEIGHT = 120;
const CHAIN_WEIGHT = 150;
/** Per line of a move that clears two or more at once: it sends junk. */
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

/** True when a pair could still enter at the spawn cells. */
function spawnIsFree(grid: Grid): boolean {
  return cellAt(grid, SPAWN.col, SPAWN.row) === null && cellAt(grid, SPAWN.col + 1, SPAWN.row) === null;
}

/**
 * How good a resolved board is: triangles and lines cleared first, a bonus for a step that clears
 * two or more lines at once (it sends junk), then a tidy low stack.
 */
export function scoreOutcome({ grid, triangles, lines, chainSteps, bestStep }: Outcome): number {
  const clearing = triangles * TRIANGLE_WEIGHT + lines * LINE_WEIGHT + Math.max(0, chainSteps - 1) * CHAIN_WEIGHT;
  const attack = bestStep >= 2 ? Math.min(bestStep, 4) * ATTACK_WEIGHT : 0;
  const blocked = spawnIsFree(grid) ? 0 : TOP_OUT_PENALTY;
  return (
    clearing + attack - blocked - stackHeight(grid) * HEIGHT_WEIGHT - holeCount(grid) * HOLE_WEIGHT + runScore(grid)
  );
}
