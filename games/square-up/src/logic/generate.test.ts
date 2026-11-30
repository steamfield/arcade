import { describe, expect, it } from 'vitest';
import { clutterCount, generateBoard, generateLevelBoard, triangleCount, triangleRows } from './generate.ts';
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

describe('seeded squares', () => {
  const MANY_SEEDS = Array.from({ length: 200 }, (_, i) => i + 1);
  const CLUTTERED_LEVELS = Array.from({ length: 14 }, (_, i) => i + 7);
  const NEIGHBOURS = [
    { dCol: -1, dRow: 0 },
    { dCol: 1, dRow: 0 },
    { dCol: 0, dRow: -1 },
    { dCol: 0, dRow: 1 },
  ];

  function cellsOfKind(grid: Grid, kind: 'triangle' | 'square'): Triangle[] {
    return grid.flatMap((cell, i) =>
      cell?.kind === kind ? [{ col: i % COLS, row: Math.floor(i / COLS), colour: cell.colour }] : [],
    );
  }

  function hasEmptyNeighbour(grid: Grid, col: number, row: number): boolean {
    return NEIGHBOURS.some(({ dCol, dRow }) => {
      const [c, r] = [col + dCol, row + dRow];
      return c >= 0 && c < COLS && r >= 0 && r < ROWS && cellAt(grid, c, r) === null;
    });
  }

  /** The longest run of one colour through a cell, along its row or its column. */
  function longestRunThrough(grid: Grid, col: number, row: number): number {
    const colour = cellAt(grid, col, row)?.colour;
    const run = (dCol: number, dRow: number) => {
      let length = 1;
      for (const sign of [1, -1]) {
        for (let k = 1; cellAt(grid, col + sign * k * dCol, row + sign * k * dRow)?.colour === colour; k++) length++;
      }
      return length;
    };
    return Math.max(run(1, 0), run(0, 1));
  }

  // 0 below level 7, then min(level - 5, 12): 2 at Fly, 5 at Rad, 9 at Wicked, 12 at Gnarly.
  it.each([
    { level: 0, count: 0 },
    { level: 6, count: 0 },
    { level: 7, count: 2 },
    { level: 10, count: 5 },
    { level: 14, count: 9 },
    { level: 17, count: 12 },
    { level: 18, count: 12 },
    { level: 25, count: 12 },
  ])('level $level asks for $count loose squares and keeps its usual triangles', ({ level, count }) => {
    expect(clutterCount(level)).toBe(count);
    for (const seed of [1, 2, 3]) {
      const grid = generateLevelBoard(level, seed);
      expect(cellsOfKind(grid, 'square').length, `level ${level}, seed ${seed}`).toBeLessThanOrEqual(count);
      expect(cellsOfKind(grid, 'triangle')).toHaveLength(triangleCount(level));
      expect(grid.every((cell) => cell === null || cell.link === 'none')).toBe(true);
    }
  });

  // Dense boards above level 11 often have fewer legal cells than the count; those get what fits.
  it.each([7, 8, 9, 10])('level %i places its full count on every seed', (level) => {
    for (const seed of MANY_SEEDS) {
      const squares = cellsOfKind(generateLevelBoard(level, seed), 'square');
      expect(squares, `level ${level}, seed ${seed}`).toHaveLength(clutterCount(level));
    }
  });

  it('leaves boards below level 7 exactly as the triangles-only generator makes them', () => {
    for (let level = 0; level <= 6; level++) {
      for (const seed of MANY_SEEDS.slice(0, 50)) {
        expect(generateLevelBoard(level, seed), `level ${level}, seed ${seed}`).toEqual(generateBoard(level, seed));
      }
    }
  });

  it('keeps the triangles where the triangles-only generator put them', () => {
    const trianglesOnly = (grid: Grid) => gridToAscii(grid).replace(/[pyv]/g, '.');
    for (const level of [7, 14, 20]) {
      expect(trianglesOnly(generateLevelBoard(level, 9))).toBe(gridToAscii(generateBoard(level, 9)));
    }
  });

  it('puts every square on support in the triangle rows, with no three of a colour and no triangle walled in', () => {
    for (const level of CLUTTERED_LEVELS) {
      const topRow = ROWS - triangleRows(level);
      for (const seed of MANY_SEEDS) {
        const before = generateBoard(level, seed);
        const grid = generateLevelBoard(level, seed);
        const where = `level ${level}, seed ${seed}:\n${gridToAscii(grid)}`;
        for (const square of cellsOfKind(grid, 'square')) {
          expect(square.row, where).toBeGreaterThanOrEqual(topRow);
          expect(square.row === ROWS - 1 || cellAt(grid, square.col, square.row + 1) !== null, where).toBe(true);
          expect(longestRunThrough(grid, square.col, square.row), where).toBeLessThan(3);
        }
        const walledIn = cellsOfKind(before, 'triangle').filter(
          ({ col, row }) => hasEmptyNeighbour(before, col, row) && !hasEmptyNeighbour(grid, col, row),
        );
        expect(walledIn, where).toEqual([]);
      }
    }
  });

  it('gives the same board for the same level and seed', () => {
    expect(generateLevelBoard(14, 31)).toEqual(generateLevelBoard(14, 31));
  });
});
