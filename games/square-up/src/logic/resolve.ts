/** What happens to a board at rest: finding lines, removing them and letting squares fall. */
import type { CellPos, Colour, Grid } from './types.ts';

/** A horizontal or vertical run of four or more cells of one colour. */
export interface Line {
  colour: Colour;
  cells: CellPos[];
}

/** Every line on the board, rows first from the top, then columns from the left. */
export function findLines(_grid: Grid): Line[] {
  throw new Error('findLines: not implemented');
}

/**
 * Empties the given cells and unlinks any square whose partner was among them.
 *
 * @returns How many of the removed cells were triangles.
 */
export function removeCells(_grid: Grid, _cells: readonly CellPos[]): number {
  throw new Error('removeCells: not implemented');
}

/**
 * Moves every unsupported square down one row. A linked horizontal pair falls only when both halves
 * are unsupported; a linked vertical pair falls as one. Triangles never fall.
 *
 * @returns False when nothing moved, which means the board is at rest.
 */
export function fallStep(_grid: Grid): boolean {
  throw new Error('fallStep: not implemented');
}
