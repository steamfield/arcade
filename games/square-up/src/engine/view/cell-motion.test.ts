import { describe, expect, it } from 'vitest';
import { createGrid, setCell } from '../../logic/grid.ts';
import { FALL_STEP_TICKS } from '../../logic/speed.ts';
import { COLS, type Grid, ROWS } from '../../logic/types.ts';
import { CellMotion, HARD_SQUASH_DEPTH, TICK_MS } from './cell-motion.ts';

const CELL = 36;

/** A board from `col,row` keys: `s` for a yellow square, `T` for a yellow triangle. */
function board(cells: Record<string, 's' | 'T'>): Grid {
  const grid = createGrid();
  for (const [at, kind] of Object.entries(cells)) {
    const [col, row] = at.split(',').map(Number) as [number, number];
    setCell(grid, col, row, { kind: kind === 's' ? 'square' : 'triangle', colour: 'y', link: 'none' });
  }
  return grid;
}

/** Drives a motion tick by tick, one rendered frame per tick, and reads where cells are drawn. */
class Frames {
  readonly motion: CellMotion;
  tick = 0;
  /** Wall time that passed without a tick, as when a frame's timing drifts from the logic clock. */
  private drift = 0;

  constructor(grid: Grid, reducedMotion = false) {
    this.motion = new CellMotion(reducedMotion);
    this.motion.reset(grid, 0);
  }

  get now(): number {
    return this.tick * TICK_MS + this.drift;
  }

  /** Renders a frame a whole tick of wall time later in which no logic tick ran. */
  idle(grid: Grid): void {
    this.drift += TICK_MS;
    this.motion.diff(grid, this.tick, this.now);
  }

  /** Renders the next tick with this grid. */
  step(grid: Grid): boolean {
    this.tick++;
    return this.motion.diff(grid, this.tick, this.now);
  }

  /** Renders `ticks` frames of the same grid. */
  hold(grid: Grid, ticks: number): void {
    for (let i = 0; i < ticks; i++) this.step(grid);
  }

  /** How many rows above its cell the square at (col,row) is drawn now. */
  behind(col: number, row: number): number {
    this.motion.place(row * COLS + col, this.now, CELL);
    return row + 0.5 - this.motion.placed.y / CELL;
  }

  /** The vertical scale the cell at (col,row) is drawn with now. */
  scaleY(col: number, row: number): number {
    this.motion.place(row * COLS + col, this.now, CELL);
    return this.motion.placed.sy;
  }
}

describe('CellMotion', () => {
  it('slides each square of a same-colour stack one row when the stack falls one row', () => {
    const frames = new Frames(board({ '0,4': 's', '0,5': 's' }));
    frames.step(board({ '0,5': 's', '0,6': 's' }));
    expect(frames.behind(0, 6)).toBeCloseTo(1, 5);
    expect(frames.behind(0, 5)).toBeCloseTo(1, 5);
  });

  it('keeps a 10-row chained fall within a row of its cell and arrives one fall step after the last move', () => {
    let row = 2;
    const frames = new Frames(board({ [`0,${row}`]: 's' }));
    let worst = 0;
    while (row < 12) {
      frames.hold(board({ [`0,${row}`]: 's' }), FALL_STEP_TICKS - 1);
      row++;
      frames.step(board({ [`0,${row}`]: 's' }));
      worst = Math.max(worst, frames.behind(0, row));
    }
    expect(worst).toBeLessThanOrEqual(1.01);
    frames.hold(board({ [`0,${row}`]: 's' }), FALL_STEP_TICKS);
    expect(frames.behind(0, row)).toBe(0);
  });

  it('drops junk in at row 0 and squashes it only once it comes to rest', () => {
    const floor = { '0,15': 'T' } as const;
    const frames = new Frames(board(floor));
    frames.motion.expectJunk(0);
    frames.step(board({ ...floor, '0,0': 's' }));
    expect(frames.behind(0, 0)).toBeCloseTo(1, 5);
    const squashedWhileFalling: number[] = [];
    for (let row = 0; row < 14; ) {
      for (let t = 0; t < FALL_STEP_TICKS - 1; t++) {
        frames.step(board({ ...floor, [`0,${row}`]: 's' }));
        if (frames.scaleY(0, row) !== 1) squashedWhileFalling.push(row);
      }
      frames.idle(board({ ...floor, [`0,${row}`]: 's' }));
      if (frames.scaleY(0, row) !== 1) squashedWhileFalling.push(row);
      row++;
      frames.step(board({ ...floor, [`0,${row}`]: 's' }));
      if (frames.scaleY(0, row) !== 1) squashedWhileFalling.push(row);
    }
    expect(squashedWhileFalling).toEqual([]);
    frames.hold(board({ ...floor, '0,14': 's' }), FALL_STEP_TICKS + 2);
    expect(frames.scaleY(0, 14)).toBeLessThan(1);
    expect(frames.behind(0, 14)).toBeLessThan(HARD_SQUASH_DEPTH);
  });

  it('forgets expected junk that did not land, so the next lock in that column does not drop in', () => {
    const frames = new Frames(board({}));
    frames.motion.expectJunk(3);
    frames.step(board({}));
    frames.step(board({ '3,10': 's', '3,9': 's' }));
    expect(frames.behind(3, 10)).toBe(0);
    expect(frames.behind(3, 9)).toBe(0);
    expect([...frames.motion.landed.slice(0, frames.motion.landedCount)].sort()).toEqual([9 * COLS + 3, 10 * COLS + 3]);
  });

  it('slides a square into the cell a cleared square left in the same frame', () => {
    const frames = new Frames(board({ '0,15': 's', '0,14': 's' }));
    frames.motion.forgetCell(15 * COLS);
    frames.step(board({ '0,15': 's' }));
    expect(frames.behind(0, 15)).toBeCloseTo(1, 5);
  });

  it('snaps every cell when a frame comes more than two ticks after the last one', () => {
    const frames = new Frames(board({ '0,4': 's' }));
    frames.step(board({ '0,5': 's' }));
    expect(frames.behind(0, 5)).toBeGreaterThan(0);
    frames.tick += 4;
    expect(frames.step(board({ '0,8': 's' }))).toBe(true);
    expect(frames.behind(0, 8)).toBe(0);
    expect(frames.motion.landedCount).toBe(0);
  });

  it('draws every cell at its centre with scale 1 under reduced motion', () => {
    const frames = new Frames(board({ '0,4': 's', '1,15': 'T' }), true);
    frames.motion.expectJunk(1);
    frames.step(board({ '0,5': 's', '1,15': 'T', '1,0': 's' }));
    frames.motion.squash(5 * COLS, frames.now, HARD_SQUASH_DEPTH, 0, 0);
    for (let index = 0; index < COLS * ROWS; index++) {
      frames.motion.place(index, frames.now, CELL);
      const { x, y, sx, sy } = frames.motion.placed;
      expect({ x, y, sx, sy }).toEqual({
        x: ((index % COLS) + 0.5) * CELL,
        y: (Math.floor(index / COLS) + 0.5) * CELL,
        sx: 1,
        sy: 1,
      });
    }
  });
});
