import { describe, expect, it } from 'vitest';
import { cellAt, createGrid, gridToAscii, linkCells, parseGrid } from './grid.ts';
import { fallStep, findLines, removeCells } from './resolve.ts';
import { ROWS } from './types.ts';

const FLOOR = ROWS - 1;

/** A board from rows given by their index from the top; every other row is empty. */
function boardRows(rows: Record<number, string>): string {
  return Array.from({ length: ROWS }, (_, row) => rows[row] ?? '........').join('\n');
}

describe('findLines', () => {
  it('finds four in a row', () => {
    expect(findLines(parseGrid('yyyy....'))).toEqual([
      {
        colour: 'y',
        cells: [
          { col: 0, row: FLOOR },
          { col: 1, row: FLOOR },
          { col: 2, row: FLOOR },
          { col: 3, row: FLOOR },
        ],
      },
    ]);
  });

  it('finds four in a column', () => {
    const lines = findLines(parseGrid('.p......\n.p......\n.p......\n.p......'));
    expect(lines).toEqual([
      {
        colour: 'p',
        cells: [
          { col: 1, row: 12 },
          { col: 1, row: 13 },
          { col: 1, row: 14 },
          { col: 1, row: FLOOR },
        ],
      },
    ]);
  });

  it('does not find three in a row or in a column', () => {
    expect(findLines(parseGrid('yyy.....'))).toEqual([]);
    expect(findLines(parseGrid('v.......\nv.......\nv.......'))).toEqual([]);
  });

  it('does not find a diagonal', () => {
    const diagonal = `
      p.......
      .p......
      ..p.....
      ...p....`;
    expect(findLines(parseGrid(diagonal))).toEqual([]);
  });

  it('does not join runs of different colours', () => {
    expect(findLines(parseGrid('yyvvyy..'))).toEqual([]);
  });

  it('finds five in a row as one line of five cells', () => {
    const lines = findLines(parseGrid('.vvvvv..'));
    expect(lines).toHaveLength(1);
    expect(lines[0]?.cells.map((cell) => cell.col)).toEqual([1, 2, 3, 4, 5]);
  });

  it('finds two lines when a row and a column share a cell', () => {
    const cross = `
      ..y.....
      ..y.....
      ..y.....
      ..yyyy..`;
    const lines = findLines(parseGrid(cross));
    expect(lines.map((line) => line.cells.length)).toEqual([4, 4]);
    expect(lines.map((line) => line.colour)).toEqual(['y', 'y']);
    expect(lines[0]?.cells.every((cell) => cell.row === FLOOR)).toBe(true);
    expect(lines[1]?.cells.every((cell) => cell.col === 2)).toBe(true);
  });

  it('mixes triangles and squares of one colour in a line', () => {
    const lines = findLines(parseGrid('YyyY....'));
    expect(lines).toHaveLength(1);
    expect(lines[0]?.cells).toHaveLength(4);
  });

  it('returns horizontal lines before vertical ones, whatever their position', () => {
    const board = parseGrid(
      boardRows({
        8: 'p.......',
        9: 'p.......',
        10: 'p.......',
        11: 'p.......',
        15: '..yyyy..',
      }),
    );
    expect(findLines(board).map((line) => line.colour)).toEqual(['y', 'p']);
  });

  it('orders horizontal lines top row first, then left to right within a row', () => {
    const board = parseGrid(
      boardRows({
        10: 'vvvv....',
        14: 'pppp....',
        15: 'yyyyvvvv',
      }),
    );
    expect(findLines(board).map((line) => [line.colour, line.cells[0]?.row, line.cells[0]?.col])).toEqual([
      ['v', 10, 0],
      ['p', 14, 0],
      ['y', 15, 0],
      ['v', 15, 4],
    ]);
  });
});

describe('removeCells', () => {
  it('returns the number of triangles removed and empties the cells', () => {
    const grid = parseGrid('Ppp.....');
    const removed = removeCells(grid, [
      { col: 0, row: FLOOR },
      { col: 1, row: FLOOR },
    ]);
    expect(removed).toBe(1);
    expect(gridToAscii(grid).split('\n')[FLOOR]).toBe('..p.....');
  });

  it('unlinks a surviving partner', () => {
    const grid = parseGrid('pyv.....');
    linkCells(grid, 0, FLOOR, 'right');
    removeCells(grid, [{ col: 0, row: FLOOR }]);
    expect(cellAt(grid, 1, FLOOR)).toEqual({ kind: 'square', colour: 'y', link: 'none' });
  });

  it('removes both halves of a pair', () => {
    const grid = parseGrid('pp......');
    linkCells(grid, 0, FLOOR, 'right');
    expect(
      removeCells(grid, [
        { col: 0, row: FLOOR },
        { col: 1, row: FLOOR },
      ]),
    ).toBe(0);
    expect(gridToAscii(grid)).toBe(gridToAscii(createGrid()));
  });
});

describe('fallStep', () => {
  it('moves a loose square down one row and returns true, then false once it rests', () => {
    const grid = parseGrid(boardRows({ 5: '...y....' }));
    const fallsToFloor = FLOOR - 5;
    for (let step = 1; step <= fallsToFloor; step++) {
      expect(fallStep(grid), `step ${step}`).toBe(true);
      expect(cellAt(grid, 3, 5 + step)?.colour).toBe('y');
    }
    expect(fallStep(grid)).toBe(false);
    expect(cellAt(grid, 3, FLOOR)?.colour).toBe('y');
  });

  it('keeps a linked horizontal pair up when only one half is supported', () => {
    const grid = parseGrid(boardRows({ 14: '...py...', 15: '...P....' }));
    linkCells(grid, 3, 14, 'right');
    const before = gridToAscii(grid);
    expect(fallStep(grid)).toBe(false);
    expect(gridToAscii(grid)).toBe(before);
  });

  it('drops a linked horizontal pair together when neither half is supported', () => {
    const grid = parseGrid(boardRows({ 10: '...py...' }));
    linkCells(grid, 3, 10, 'right');
    expect(fallStep(grid)).toBe(true);
    expect(gridToAscii(grid).split('\n')[11]).toBe('...py...');
    expect(gridToAscii(grid).split('\n')[10]).toBe('........');
  });

  it('drops a linked vertical pair as one', () => {
    const grid = parseGrid(boardRows({ 4: '..y.....', 5: '..p.....' }));
    linkCells(grid, 2, 5, 'up');
    expect(fallStep(grid)).toBe(true);
    expect(cellAt(grid, 2, 5)?.colour).toBe('y');
    expect(cellAt(grid, 2, 6)?.colour).toBe('p');
    expect(cellAt(grid, 2, 4)).toBeNull();
  });

  it('keeps a linked vertical pair up when its lower half rests on a triangle', () => {
    const grid = parseGrid(boardRows({ 13: '..y.....', 14: '..p.....', 15: '..P.....' }));
    linkCells(grid, 2, 14, 'up');
    expect(fallStep(grid)).toBe(false);
  });

  it('never moves a triangle, and a square resting on one stays', () => {
    const grid = parseGrid(boardRows({ 9: 'p.......', 10: 'V.......' }));
    expect(fallStep(grid)).toBe(false);
    expect(cellAt(grid, 0, 10)?.kind).toBe('triangle');
    expect(cellAt(grid, 0, 9)?.kind).toBe('square');
  });
});
