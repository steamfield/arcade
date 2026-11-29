/** Places a level's triangles on an empty board from a seed. */
import { createRng, type Rng } from '@arcade/core';
import { cellAt, createGrid, setCell } from './grid.ts';
import { type CellPos, COLOURS, COLS, type Colour, type Grid, ROWS } from './types.ts';

/** Levels above this play like it: same triangle count and rows. */
const TOP_LEVEL = 20;
/** Random cells tried for one triangle before falling back to a scan of every cell. */
const RANDOM_TRIES = 2000;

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
  return grid;
}
