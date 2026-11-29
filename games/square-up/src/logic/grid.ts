/**
 * The board as data: making one, reading and writing cells, and the ASCII form tests and
 * `debugState()` use. Triangles are `P`, `Y`, `V`; squares are `p`, `y`, `v`; empty is `.`.
 */
import { type Cell, COLS, type Colour, type Grid, ROWS } from './types.ts';

/** An empty board. */
export function createGrid(): Grid {
  return new Array<Cell | null>(COLS * ROWS).fill(null);
}

/** True when the position is on the board. */
export function inBounds(col: number, row: number): boolean {
  return col >= 0 && col < COLS && row >= 0 && row < ROWS;
}

/** The cell at a position, or null when it is empty or off the board. */
export function cellAt(grid: Grid, col: number, row: number): Cell | null {
  return inBounds(col, row) ? (grid[row * COLS + col] ?? null) : null;
}

/**
 * Writes a cell, or clears it with null.
 *
 * @throws {Error} When the position is off the board.
 */
export function setCell(grid: Grid, col: number, row: number, cell: Cell | null): void {
  if (!inBounds(col, row)) throw new Error(`setCell: (${col}, ${row}) is off the board`);
  grid[row * COLS + col] = cell;
}

const TRIANGLE_LETTERS: Record<string, Colour> = { P: 'p', Y: 'y', V: 'v' };
const SQUARE_LETTERS: Record<string, Colour> = { p: 'p', y: 'y', v: 'v' };

/**
 * Builds a board from rows of text. Lines are trimmed and blank lines dropped, so a test can indent
 * its board. A board with fewer than `ROWS` lines sits at the bottom. Squares come out loose; join
 * two with `linkCells`.
 *
 * @throws {Error} When a line is not `COLS` wide, there are too many lines, or a letter is unknown.
 */
export function parseGrid(ascii: string): Grid {
  const lines = ascii
    .split('\n')
    .map((line) => line.trim())
    .filter((line) => line.length > 0);
  if (lines.length > ROWS) throw new Error(`parseGrid: ${lines.length} rows, the board has ${ROWS}`);
  const grid = createGrid();
  const top = ROWS - lines.length;
  lines.forEach((line, i) => {
    if (line.length !== COLS) throw new Error(`parseGrid: row "${line}" is not ${COLS} wide`);
    [...line].forEach((letter, col) => {
      if (letter === '.') return;
      const triangle = TRIANGLE_LETTERS[letter];
      const square = SQUARE_LETTERS[letter];
      if (!triangle && !square) throw new Error(`parseGrid: unknown letter "${letter}"`);
      const cell: Cell = triangle
        ? { kind: 'triangle', colour: triangle, link: 'none' }
        : { kind: 'square', colour: square as Colour, link: 'none' };
      setCell(grid, col, top + i, cell);
    });
  });
  return grid;
}

/**
 * Joins the square at a position to its right or upper neighbour, as the two halves of one pair.
 *
 * @throws {Error} When either cell is not a square.
 */
export function linkCells(grid: Grid, col: number, row: number, to: 'right' | 'up'): void {
  const [otherCol, otherRow] = to === 'right' ? [col + 1, row] : [col, row - 1];
  const here = cellAt(grid, col, row);
  const there = cellAt(grid, otherCol, otherRow);
  if (here?.kind !== 'square' || there?.kind !== 'square') {
    throw new Error(`linkCells: (${col}, ${row}) and its ${to} neighbour must both be squares`);
  }
  here.link = to;
  there.link = to === 'right' ? 'left' : 'down';
}

/** The board as `ROWS` lines of text, top row first. Links are not shown. */
export function gridToAscii(grid: Grid): string {
  const lines: string[] = [];
  for (let row = 0; row < ROWS; row++) {
    let line = '';
    for (let col = 0; col < COLS; col++) {
      const cell = cellAt(grid, col, row);
      if (!cell) line += '.';
      else line += cell.kind === 'triangle' ? cell.colour.toUpperCase() : cell.colour;
    }
    lines.push(line);
  }
  return lines.join('\n');
}
