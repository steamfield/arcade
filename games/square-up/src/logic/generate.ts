/** Places a level's triangles on an empty board from a seed. */
import type { Grid } from './types.ts';

/** How many triangles a level starts with: `4 * (level + 1)`, with the level capped at 20. */
export function triangleCount(_level: number): number {
  throw new Error('triangleCount: not implemented');
}

/** How many rows, counted up from the bottom, a level's triangles may occupy. */
export function triangleRows(_level: number): number {
  throw new Error('triangleRows: not implemented');
}

/**
 * A board holding the level's triangles and nothing else. No triangle shares its colour with a cell
 * exactly two away in its row or column. The same level and seed always give the same board.
 *
 * @throws {Error} When no legal cell is left for a triangle.
 */
export function generateBoard(_level: number, _seed: number): Grid {
  throw new Error('generateBoard: not implemented');
}
