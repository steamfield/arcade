/** What happens to a board at rest: finding lines, removing them and letting squares fall. */
import { cellAt, setCell } from './grid.ts';
import { type Cell, type CellPos, COLS, type Colour, type Grid, ROWS } from './types.ts';

/** A horizontal or vertical run of four or more cells of one colour. */
export interface Line {
  colour: Colour;
  cells: CellPos[];
}

/** The shortest run of one colour that clears. */
const MIN_LINE = 4;

/**
 * Collects the runs of `MIN_LINE` or more along one row or column, given as the grid index of its
 * first cell, the index step between cells and its length. It walks indices rather than position
 * lists because the CPU calls this for every placement it weighs.
 */
function runsAlong(grid: Grid, first: number, step: number, length: number, lines: Line[]): void {
  let runColour: Colour | null = null;
  let runStart = 0;
  for (let at = 0; at <= length; at++) {
    const colour = at < length ? (grid[first + at * step]?.colour ?? null) : null;
    if (colour !== null && colour === runColour) continue;
    if (runColour !== null && at - runStart >= MIN_LINE) {
      const cells: CellPos[] = [];
      for (let inRun = runStart; inRun < at; inRun++) {
        const index = first + inRun * step;
        cells.push({ col: index % COLS, row: Math.floor(index / COLS) });
      }
      lines.push({ colour: runColour, cells });
    }
    runColour = colour;
    runStart = at;
  }
}

/** Every line on the board, rows first from the top, then columns from the left. */
export function findLines(grid: Grid): Line[] {
  const lines: Line[] = [];
  for (let row = 0; row < ROWS; row++) runsAlong(grid, row * COLS, 1, COLS, lines);
  for (let col = 0; col < COLS; col++) runsAlong(grid, col, COLS, ROWS, lines);
  return lines;
}

const LINK_OFFSETS = {
  left: { dCol: -1, dRow: 0 },
  right: { dCol: 1, dRow: 0 },
  up: { dCol: 0, dRow: -1 },
  down: { dCol: 0, dRow: 1 },
} as const;

/** Where a linked square's partner sits, or null for a loose cell. */
function partnerOf(cell: Cell, col: number, row: number): CellPos | null {
  if (cell.link === 'none') return null;
  const offset = LINK_OFFSETS[cell.link];
  return { col: col + offset.dCol, row: row + offset.dRow };
}

/**
 * Empties the given cells and unlinks any square whose partner was among them.
 *
 * @returns How many of the removed cells were triangles.
 */
export function removeCells(grid: Grid, cells: readonly CellPos[]): number {
  let triangles = 0;
  for (const { col, row } of cells) {
    const cell = cellAt(grid, col, row);
    if (!cell) continue;
    if (cell.kind === 'triangle') triangles++;
    const partnerPos = partnerOf(cell, col, row);
    const partner = partnerPos && cellAt(grid, partnerPos.col, partnerPos.row);
    if (partner) partner.link = 'none';
    setCell(grid, col, row, null);
  }
  return triangles;
}

function isEmpty(grid: Grid, col: number, row: number): boolean {
  return row < ROWS && cellAt(grid, col, row) === null;
}

/** Moves a cell one row down. The caller has checked the cell below is empty. */
function dropOne(grid: Grid, col: number, row: number): void {
  setCell(grid, col, row + 1, cellAt(grid, col, row));
  setCell(grid, col, row, null);
}

/**
 * Drops the square at a position one row if it, and the partner it falls with, are unsupported.
 * Halves that move with a partner handled elsewhere (an upper or right half) are left to it.
 *
 * @returns True when something moved.
 */
function dropIfUnsupported(grid: Grid, col: number, row: number): boolean {
  const cell = cellAt(grid, col, row);
  if (cell?.kind !== 'square' || cell.link === 'down' || cell.link === 'left') return false;
  if (!isEmpty(grid, col, row + 1)) return false;
  if (cell.link === 'right') {
    if (!isEmpty(grid, col + 1, row + 1)) return false;
    dropOne(grid, col, row);
    dropOne(grid, col + 1, row);
    return true;
  }
  dropOne(grid, col, row);
  if (cell.link === 'up') dropOne(grid, col, row - 1);
  return true;
}

/**
 * Moves every unsupported square down one row. A linked horizontal pair falls only when both halves
 * are unsupported; a linked vertical pair falls as one. Triangles never fall.
 *
 * @returns False when nothing moved, which means the board is at rest.
 */
export function fallStep(grid: Grid): boolean {
  let moved = false;
  // Bottom up, so a stack of squares over a gap falls together rather than one cell at a time.
  for (let row = ROWS - 2; row >= 0; row--) {
    for (let col = 0; col < COLS; col++) {
      if (dropIfUnsupported(grid, col, row)) moved = true;
    }
  }
  return moved;
}

/** True when `fallStep` would move something. The board is not changed. */
export function canFall(grid: Grid): boolean {
  return fallStep([...grid]);
}
