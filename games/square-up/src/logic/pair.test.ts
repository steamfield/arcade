import { describe, expect, it } from 'vitest';
import { createGrid, parseGrid } from './grid.ts';
import { dropRow, fits, pairCells, rotated, shifted } from './pair.ts';
import type { Grid, PairColours, Placement } from './types.ts';

const COLOURS_PY: PairColours = { a: 'p', b: 'y' };

/** An otherwise empty board holding loose squares at the given positions. */
function boardWithSquares(...squares: [col: number, row: number][]): Grid {
  const rows = Array.from({ length: 16 }, () => [...'........']);
  for (const [col, row] of squares) (rows[row] as string[])[col] = 'v';
  return parseGrid(rows.map((row) => row.join('')).join('\n'));
}

describe('pairCells', () => {
  it.each([
    {
      orientation: 0 as const,
      cells: [
        { col: 3, row: 5, colour: 'p', link: 'right' },
        { col: 4, row: 5, colour: 'y', link: 'left' },
      ],
    },
    {
      orientation: 1 as const,
      cells: [
        { col: 3, row: 5, colour: 'p', link: 'up' },
        { col: 3, row: 4, colour: 'y', link: 'down' },
      ],
    },
    {
      orientation: 2 as const,
      cells: [
        { col: 4, row: 5, colour: 'p', link: 'left' },
        { col: 3, row: 5, colour: 'y', link: 'right' },
      ],
    },
    {
      orientation: 3 as const,
      cells: [
        { col: 3, row: 4, colour: 'p', link: 'down' },
        { col: 3, row: 5, colour: 'y', link: 'up' },
      ],
    },
  ])('orientation $orientation lists half a then half b with their links', ({ orientation, cells }) => {
    expect(pairCells(COLOURS_PY, { col: 3, row: 5, orientation })).toEqual(cells);
  });
});

describe('fits', () => {
  const empty = createGrid();

  it('is true in the middle of an empty board', () => {
    expect(fits(empty, { col: 3, row: 5, orientation: 0 })).toBe(true);
  });

  it.each([
    { edge: 'left', placement: { col: -1, row: 5, orientation: 0 } as Placement },
    { edge: 'right', placement: { col: 7, row: 5, orientation: 0 } as Placement },
    { edge: 'bottom', placement: { col: 3, row: 16, orientation: 0 } as Placement },
  ])('is false past the $edge edge', ({ placement }) => {
    expect(fits(empty, placement)).toBe(false);
  });

  it('is false on an occupied cell', () => {
    expect(fits(boardWithSquares([4, 5]), { col: 3, row: 5, orientation: 0 })).toBe(false);
  });

  it('is true for a vertical pair whose upper half is above row 0', () => {
    expect(fits(empty, { col: 3, row: 0, orientation: 1 })).toBe(true);
  });
});

describe('shifted', () => {
  it('moves one column when the way is free', () => {
    expect(shifted(createGrid(), { col: 3, row: 5, orientation: 0 }, 1)).toEqual({ col: 4, row: 5, orientation: 0 });
  });

  it('returns null into a wall', () => {
    expect(shifted(createGrid(), { col: 0, row: 5, orientation: 0 }, -1)).toBeNull();
    expect(shifted(createGrid(), { col: 6, row: 5, orientation: 0 }, 1)).toBeNull();
  });

  it('returns null into a square', () => {
    expect(shifted(boardWithSquares([5, 5]), { col: 3, row: 5, orientation: 0 }, 1)).toBeNull();
  });
});

describe('rotated', () => {
  const start: Placement = { col: 3, row: 5, orientation: 0 };

  it('four counter-clockwise turns pass through 1, 2, 3 and return to the start', () => {
    const grid = createGrid();
    const seen: Placement[] = [];
    let current: Placement | null = start;
    for (let turn = 0; turn < 4; turn++) {
      current = current && rotated(grid, current, 'ccw');
      if (current) seen.push(current);
    }
    expect(seen.map((placement) => placement.orientation)).toEqual([1, 2, 3, 0]);
    expect(seen.at(-1)).toEqual(start);
  });

  it('four clockwise turns are the reverse: 3, 2, 1, then the start', () => {
    const grid = createGrid();
    const seen: Placement[] = [];
    let current: Placement | null = start;
    for (let turn = 0; turn < 4; turn++) {
      current = current && rotated(grid, current, 'cw');
      if (current) seen.push(current);
    }
    expect(seen.map((placement) => placement.orientation)).toEqual([3, 2, 1, 0]);
    expect(seen.at(-1)).toEqual(start);
  });

  it.each([
    { dir: 'ccw' as const, from: 1 as const, to: 2 as const },
    { dir: 'cw' as const, from: 1 as const, to: 0 as const },
  ])('kicks one column left when turning $dir to horizontal against the right wall', ({ dir, from, to }) => {
    const againstWall: Placement = { col: 7, row: 5, orientation: from };
    expect(rotated(createGrid(), againstWall, dir)).toEqual({ col: 6, row: 5, orientation: to });
  });

  it('kicks left when a square is on the right and the left is free', () => {
    const grid = boardWithSquares([4, 5]);
    expect(rotated(grid, { col: 3, row: 5, orientation: 1 }, 'ccw')).toEqual({ col: 2, row: 5, orientation: 2 });
  });

  it('does nothing when both sides are blocked', () => {
    const grid = boardWithSquares([4, 5], [2, 5]);
    expect(rotated(grid, { col: 3, row: 5, orientation: 1 }, 'ccw')).toBeNull();
  });

  it.each(['cw', 'ccw'] as const)('is blocked turning %s to vertical under an occupied cell', (dir) => {
    const grid = boardWithSquares([3, 4]);
    expect(rotated(grid, start, dir)).toBeNull();
  });

  it('turns to vertical in the top row because the cell above counts as free', () => {
    expect(rotated(createGrid(), { col: 3, row: 0, orientation: 0 }, 'ccw')).toEqual({
      col: 3,
      row: 0,
      orientation: 1,
    });
  });
});

describe('dropRow', () => {
  it('lands on the floor', () => {
    expect(dropRow(createGrid(), { col: 3, row: 0, orientation: 0 })).toBe(15);
    expect(dropRow(createGrid(), { col: 3, row: 0, orientation: 1 })).toBe(15);
  });

  it('lands on a stack under either half', () => {
    expect(dropRow(boardWithSquares([3, 10]), { col: 3, row: 0, orientation: 0 })).toBe(9);
    expect(dropRow(boardWithSquares([4, 12]), { col: 3, row: 0, orientation: 0 })).toBe(11);
  });

  it('stays above an overhang with empty space beneath it', () => {
    const overhang = boardWithSquares([3, 8]);
    expect(dropRow(overhang, { col: 3, row: 0, orientation: 0 })).toBe(7);
    expect(dropRow(overhang, { col: 3, row: 0, orientation: 1 })).toBe(7);
  });
});
