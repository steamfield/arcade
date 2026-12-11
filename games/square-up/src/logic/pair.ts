/**
 * Pair geometry: which cells a placement covers, and the moves and rotations a pair may make on a
 * board. A cell above row 0 counts as free, so a vertical pair can stand in the top row.
 */
import { cellAt, setCell } from './grid.ts';
import {
  type CellPos,
  COLS,
  type Colour,
  type Grid,
  type Link,
  type Orientation,
  type PairColours,
  type Placement,
  ROWS,
} from './types.ts';

/** One half of a pair as it would sit on the board. */
export interface PairCell extends CellPos {
  colour: Colour;
  link: Link;
}

/** Where each half sits relative to the placement's cell, and which way its partner lies. */
interface HalfOffset {
  readonly dCol: number;
  readonly dRow: number;
  readonly link: Link;
}

interface HalfOffsets {
  readonly a: HalfOffset;
  readonly b: HalfOffset;
}

const HALVES: Record<Orientation, HalfOffsets> = {
  0: { a: { dCol: 0, dRow: 0, link: 'right' }, b: { dCol: 1, dRow: 0, link: 'left' } },
  1: { a: { dCol: 0, dRow: 0, link: 'up' }, b: { dCol: 0, dRow: -1, link: 'down' } },
  2: { a: { dCol: 1, dRow: 0, link: 'left' }, b: { dCol: 0, dRow: 0, link: 'right' } },
  3: { a: { dCol: 0, dRow: -1, link: 'down' }, b: { dCol: 0, dRow: 0, link: 'up' } },
};

/** Shared read-only geometry for callers that reuse their own cell storage. */
export function pairOffsets(orientation: Orientation): HalfOffsets {
  return HALVES[orientation];
}

/**
 * The two cells of a pair, half a first. Orientation 0 is a at `(col,row)` with b to its right;
 * 1 is a at `(col,row)` with b above; 2 is b at `(col,row)` with a to its right; 3 is b at
 * `(col,row)` with a above.
 */
export function pairCells(colours: PairColours, placement: Placement): [PairCell, PairCell] {
  const { a, b } = pairOffsets(placement.orientation);
  const { col, row } = placement;
  return [
    { col: col + a.dCol, row: row + a.dRow, colour: colours.a, link: a.link },
    { col: col + b.dCol, row: row + b.dRow, colour: colours.b, link: b.link },
  ];
}

/**
 * Writes a pair's halves onto the grid as squares at `at`. A half above row 0 is discarded and its
 * partner left loose. The caller has checked the placement fits.
 */
export function writePair(grid: Grid, colours: PairColours, at: Placement): void {
  const halves = pairCells(colours, at);
  const bothOnBoard = halves.every((half) => half.row >= 0);
  for (const half of halves) {
    if (half.row < 0) continue;
    setCell(grid, half.col, half.row, { kind: 'square', colour: half.colour, link: bothOnBoard ? half.link : 'none' });
  }
}

/** True when a pair half could sit here: inside the walls and floor, and empty or above the board. */
function isFree(grid: Grid, col: number, row: number): boolean {
  if (col < 0 || col >= COLS || row >= ROWS) return false;
  return row < 0 || cellAt(grid, col, row) === null;
}

/** The two positions a placement covers, ignoring colours. */
function coveredCells(placement: Placement): [CellPos, CellPos] {
  return pairCells({ a: 'p', b: 'p' }, placement);
}

/** True when both cells are inside the side walls and floor and neither is occupied. */
export function fits(grid: Grid, placement: Placement): boolean {
  return coveredCells(placement).every((cell) => isFree(grid, cell.col, cell.row));
}

/** The placement one column over, or null when it does not fit. */
export function shifted(grid: Grid, placement: Placement, dx: -1 | 1): Placement | null {
  const moved = { ...placement, col: placement.col + dx };
  return fits(grid, moved) ? moved : null;
}

/** Counter-clockwise walks orientations 0, 1, 2, 3; clockwise walks them backwards. */
function turnedOrientation(orientation: Orientation, dir: 'cw' | 'ccw'): Orientation {
  const step = dir === 'ccw' ? 1 : 3;
  return ((orientation + step) % 4) as Orientation;
}

/**
 * The placement after a quarter turn, or null when the turn is blocked. A turn to horizontal that
 * is blocked on the right moves one column left when that fits.
 */
export function rotated(grid: Grid, placement: Placement, dir: 'cw' | 'ccw'): Placement | null {
  const turned: Placement = { ...placement, orientation: turnedOrientation(placement.orientation, dir) };
  if (fits(grid, turned)) return turned;
  const toHorizontal = turned.orientation === 0 || turned.orientation === 2;
  if (!toHorizontal) return null;
  const kicked = { ...turned, col: turned.col - 1 };
  return fits(grid, kicked) ? kicked : null;
}

/**
 * True when a pair could lock here: it fits, it cannot move down a row, and at least one half is
 * on the board.
 */
export function canRest(grid: Grid, placement: Placement): boolean {
  if (!fits(grid, placement)) return false;
  if (fits(grid, { ...placement, row: placement.row + 1 })) return false;
  return coveredCells(placement).some((cell) => cell.row >= 0);
}

/** The row the placement would come to rest on if it fell straight down. */
export function dropRow(grid: Grid, placement: Placement): number {
  let row = placement.row;
  while (fits(grid, { ...placement, row: row + 1 })) row++;
  return row;
}
