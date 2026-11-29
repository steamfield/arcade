/**
 * Pair geometry: which cells a placement covers, and the moves and rotations a pair may make on a
 * board. A cell above row 0 counts as free, so a vertical pair can stand in the top row.
 */
import type { CellPos, Colour, Grid, Link, PairColours, Placement } from './types.ts';

/** One half of a pair as it would sit on the board. */
export interface PairCell extends CellPos {
  colour: Colour;
  link: Link;
}

/**
 * The two cells of a pair, half a first. Orientation 0 is a at `(col,row)` with b to its right;
 * 1 is a at `(col,row)` with b above; 2 is b at `(col,row)` with a to its right; 3 is b at
 * `(col,row)` with a above.
 */
export function pairCells(_colours: PairColours, _placement: Placement): [PairCell, PairCell] {
  throw new Error('pairCells: not implemented');
}

/** True when both cells are inside the side walls and floor and neither is occupied. */
export function fits(_grid: Grid, _placement: Placement): boolean {
  throw new Error('fits: not implemented');
}

/** The placement one column over, or null when it does not fit. */
export function shifted(_grid: Grid, _placement: Placement, _dx: -1 | 1): Placement | null {
  throw new Error('shifted: not implemented');
}

/**
 * The placement after a quarter turn, or null when the turn is blocked. A turn to horizontal that
 * is blocked on the right moves one column left when that fits.
 */
export function rotated(_grid: Grid, _placement: Placement, _dir: 'cw' | 'ccw'): Placement | null {
  throw new Error('rotated: not implemented');
}

/** The row the placement would come to rest on if it fell straight down. */
export function dropRow(_grid: Grid, _placement: Placement): number {
  throw new Error('dropRow: not implemented');
}
