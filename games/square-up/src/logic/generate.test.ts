import { describe, expect, it } from 'vitest';
import { generateBoard, triangleCount, triangleRows } from './generate.ts';
import { cellAt, gridToAscii } from './grid.ts';
import { COLOURS, COLS, type Colour, type Grid, ROWS } from './types.ts';

interface Triangle {
  col: number;
  row: number;
  colour: Colour;
}

function trianglesOf(grid: Grid): Triangle[] {
  const found: Triangle[] = [];
  for (let row = 0; row < ROWS; row++) {
    for (let col = 0; col < COLS; col++) {
      const cell = cellAt(grid, col, row);
      if (cell?.kind === 'triangle') found.push({ col, row, colour: cell.colour });
      else if (cell) throw new Error(`generateBoard placed a ${cell.kind} at (${col}, ${row}); only triangles belong`);
    }
  }
  return found;
}

const TWO_AWAY = [
  { dCol: 2, dRow: 0 },
  { dCol: -2, dRow: 0 },
  { dCol: 0, dRow: 2 },
  { dCol: 0, dRow: -2 },
];

function sharesColourTwoAway(grid: Grid, triangle: Triangle): boolean {
  return TWO_AWAY.some(({ dCol, dRow }) => {
    const other = cellAt(grid, triangle.col + dCol, triangle.row + dRow);
    return other !== null && other.colour === triangle.colour;
  });
}

describe('triangle count', () => {
  // 4 * (level + 1), with the level capped at 20.
  it.each([
    { level: 0, count: 4 },
    { level: 5, count: 24 },
    { level: 20, count: 84 },
    { level: 25, count: 84 },
  ])('level $level has $count triangles', ({ level, count }) => {
    expect(triangleCount(level)).toBe(count);
    expect(trianglesOf(generateBoard(level, 1))).toHaveLength(count);
  });
});

describe('triangle rows', () => {
  // 10 rows up to level 14, 11 for 15 and 16, 12 for 17 and 18, 13 from 19.
  it.each([
    { level: 0, rows: 10 },
    { level: 14, rows: 10 },
    { level: 15, rows: 11 },
    { level: 17, rows: 12 },
    { level: 19, rows: 13 },
  ])('level $level keeps every triangle in the bottom $rows rows', ({ level, rows }) => {
    expect(triangleRows(level)).toBe(rows);
    const highestAllowedRow = ROWS - rows;
    for (const seed of [1, 2, 3, 4, 5]) {
      const topmost = Math.min(...trianglesOf(generateBoard(level, seed)).map((triangle) => triangle.row));
      expect(topmost).toBeGreaterThanOrEqual(highestAllowedRow);
    }
  });
});

describe('colours', () => {
  const SEEDS = Array.from({ length: 40 }, (_, i) => i + 1);

  it.each([0, 10, 20])('level %i never puts a triangle two cells from one of its own colour', (level) => {
    for (const seed of SEEDS) {
      const grid = generateBoard(level, seed);
      const clashes = trianglesOf(grid).filter((triangle) => sharesColourTwoAway(grid, triangle));
      expect(clashes, `level ${level}, seed ${seed}:\n${gridToAscii(grid)}`).toEqual([]);
    }
  });

  it.each([0, 10, 20])('level %i uses all three colours', (level) => {
    for (const seed of SEEDS) {
      const used = new Set(trianglesOf(generateBoard(level, seed)).map((triangle) => triangle.colour));
      expect([...used].sort(), `level ${level}, seed ${seed}`).toEqual([...COLOURS].sort());
    }
  });
});

describe('seeds', () => {
  it('gives the same board for the same level and seed', () => {
    expect(gridToAscii(generateBoard(10, 7))).toBe(gridToAscii(generateBoard(10, 7)));
  });

  it('gives different boards for different seeds', () => {
    expect(gridToAscii(generateBoard(10, 7))).not.toBe(gridToAscii(generateBoard(10, 8)));
  });
});
