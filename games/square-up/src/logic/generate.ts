/** Places a level's triangles, and on harder levels a few loose squares, on an empty board from a seed. */
import { createRng, type Rng } from '@arcade/core';
import { cellAt, createGrid, setCell } from './grid.ts';
import { type CellPos, COLOURS, COLS, type Colour, type Grid, ROWS } from './types.ts';

/** Levels above this play like it: same triangle count and rows. */
const TOP_LEVEL = 20;
/** Random cells tried for one triangle before falling back to a scan of every cell. */
const RANDOM_TRIES = 2000;
/** The first level that starts with loose squares in the way, and the most it ever gets. */
const FIRST_CLUTTER_LEVEL = 7;
const MAX_CLUTTER = 12;
/** Loose squares never go above this row, so the spawn rows stay clear. */
const HIGHEST_CLUTTER_ROW = 2;

/** How many triangles a level starts with: `4 * (level + 1)`, with the level capped at 20. */
export function triangleCount(level: number): number {
  return 4 * (Math.min(level, TOP_LEVEL) + 1);
}

/** How many rows, counted up from the bottom, a level's triangles may occupy. */
export function triangleRows(level: number): number {
  if (level <= 14) return 10;
  if (level <= 16) return 11;
  if (level <= 18) return 12;
  return 13;
}

/** True when no cell exactly two away in the row or column already has this colour. */
function colourAllowed(grid: Grid, { col, row }: CellPos, colour: Colour): boolean {
  const twoAway = [
    cellAt(grid, col - 2, row),
    cellAt(grid, col + 2, row),
    cellAt(grid, col, row - 2),
    cellAt(grid, col, row + 2),
  ];
  return twoAway.every((cell) => cell?.colour !== colour);
}

/** The i-th triangle tries `COLOURS[i % 3]` first, then the other two in their usual order. */
function colourPreference(index: number): Colour[] {
  const first = COLOURS[index % COLOURS.length] as Colour;
  return [first, ...COLOURS.filter((colour) => colour !== first)];
}

function firstAllowedColour(grid: Grid, pos: CellPos, preference: readonly Colour[]): Colour | null {
  return preference.find((colour) => colourAllowed(grid, pos, colour)) ?? null;
}

/** The empty cells from `topRow` down, top row first and left to right. */
function freeCells(grid: Grid, topRow: number): CellPos[] {
  const cells: CellPos[] = [];
  for (let row = topRow; row < ROWS; row++) {
    for (let col = 0; col < COLS; col++) if (!cellAt(grid, col, row)) cells.push({ col, row });
  }
  return cells;
}

interface Spot {
  pos: CellPos;
  colour: Colour;
}

/** A free cell and a legal colour for the next triangle: random cells first, then every cell in order. */
function pickSpot(grid: Grid, topRow: number, index: number, rng: Rng): Spot | null {
  const free = freeCells(grid, topRow);
  if (free.length === 0) return null;
  const preference = colourPreference(index);
  for (let attempt = 0; attempt < RANDOM_TRIES; attempt++) {
    const pos = rng.pick(free);
    const colour = firstAllowedColour(grid, pos, preference);
    if (colour) return { pos, colour };
  }
  for (const pos of free) {
    const colour = firstAllowedColour(grid, pos, preference);
    if (colour) return { pos, colour };
  }
  return null;
}

/**
 * A board holding the level's triangles and nothing else. No triangle shares its colour with a cell
 * exactly two away in its row or column. The same level and seed always give the same board.
 *
 * @throws {Error} When no legal cell is left for a triangle.
 */
export function generateBoard(level: number, seed: number): Grid {
  return placeTriangles(level, seed).grid;
}

/**
 * The board a level starts on: `generateBoard`'s triangles, then `clutterCount(level)` loose
 * squares drawn from the same rng after the last triangle (see `placeClutter`). Below level 7 it
 * draws nothing more, so those boards are exactly `generateBoard`'s.
 *
 * @throws {Error} When no legal cell is left for a triangle or a loose square.
 */
export function generateLevelBoard(level: number, seed: number): Grid {
  const { grid, rng } = placeTriangles(level, seed);
  placeClutter(grid, ROWS - triangleRows(level), clutterCount(level), rng);
  return grid;
}

/** The triangles of a level on an empty board, and the rng left where the last triangle left it. */
function placeTriangles(level: number, seed: number): { grid: Grid; rng: Rng } {
  const grid = createGrid();
  const rng = createRng(seed);
  const topRow = ROWS - triangleRows(level);
  const count = triangleCount(level);
  for (let index = 0; index < count; index++) {
    const spot = pickSpot(grid, topRow, index, rng);
    if (!spot) {
      throw new Error(
        `generateBoard: no legal cell for triangle ${index + 1} of ${count} (level ${level}, seed ${seed})`,
      );
    }
    setCell(grid, spot.pos.col, spot.pos.row, { kind: 'triangle', colour: spot.colour, link: 'none' });
  }
  return { grid, rng };
}

/** How many loose squares a level starts with: none below level 7, then `min(level - 5, 12)`. */
export function clutterCount(level: number): number {
  if (level < FIRST_CLUTTER_LEVEL) return 0;
  return Math.min(level - 5, MAX_CLUTTER);
}

/**
 * Places `count` loose squares, each drawn from every legal (cell, colour) choice: an empty cell
 * resting on the floor or a filled cell, in a colour that makes no run of three. Choices come from
 * the triangle rows; when those have none left, the area grows upward one row at a time, never
 * above `HIGHEST_CLUTTER_ROW`. Draws nothing when `count` is 0.
 *
 * @throws {Error} When no legal choice is left even with every allowed row open.
 */
function placeClutter(grid: Grid, topRow: number, count: number, rng: Rng): void {
  let top = topRow;
  for (let placed = 0; placed < count; placed++) {
    let choices = clutterChoices(grid, top);
    while (choices.length === 0 && top > HIGHEST_CLUTTER_ROW) {
      top -= 1;
      choices = clutterChoices(grid, top);
    }
    if (choices.length === 0) {
      throw new Error(`generateLevelBoard: no legal cell for loose square ${placed + 1} of ${count} above row ${top}`);
    }
    const { pos, colour } = rng.pick(choices);
    setCell(grid, pos.col, pos.row, { kind: 'square', colour, link: 'none' });
  }
}

/** Every legal place and colour for the next loose square from `topRow` down, top row first, left to right, in colour order. */
function clutterChoices(grid: Grid, topRow: number): Spot[] {
  const choices: Spot[] = [];
  for (const pos of freeCells(grid, topRow)) {
    if (!isSupported(grid, pos)) continue;
    for (const colour of COLOURS) if (longestRunWith(grid, pos, colour) < 3) choices.push({ pos, colour });
  }
  return choices;
}

function isSupported(grid: Grid, { col, row }: CellPos): boolean {
  return row === ROWS - 1 || cellAt(grid, col, row + 1) !== null;
}

/** The longest run of `colour` through `pos`, along its row or column, if `pos` held that colour. */
function longestRunWith(grid: Grid, pos: CellPos, colour: Colour): number {
  const runAlong = (dCol: number, dRow: number): number => {
    let length = 1;
    for (const sign of [1, -1]) {
      let k = 1;
      while (cellAt(grid, pos.col + sign * k * dCol, pos.row + sign * k * dRow)?.colour === colour) k++;
      length += k - 1;
    }
    return length;
  };
  return Math.max(runAlong(1, 0), runAlong(0, 1));
}
