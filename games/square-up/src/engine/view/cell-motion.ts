/**
 * Visual-only motion of a board's settled cells: squares that slide down as they fall, junk that
 * drops in from above and squashes where it comes to rest, and squashes when a pair locks. Moves
 * are found by diffing the grid with the last frame, column by column. A frame that covers more
 * than a couple of logic ticks snaps everything to its cell instead, since the in-between steps
 * were never seen. State lives in typed arrays sized once, so a frame allocates nothing.
 */
import { FALL_STEP_TICKS } from '../../logic/speed.ts';
import { type Cell, COLOURS, COLS, type Grid, ROWS } from '../../logic/types.ts';

/** How far a soft lock flattens the pair, as a share of its height. */
export const SQUASH_DEPTH = 0.12;
/** How far a hard drop or landing junk flattens a cell. */
export const HARD_SQUASH_DEPTH = 0.22;
/** A frame more than this many ticks after the last one snaps instead of animating. */
export const MAX_TICK_GAP = 2;
/** One logic tick in milliseconds. */
export const TICK_MS = 1000 / 60;
/** The time the logic takes to drop a square one row. A slide never takes longer per row. */
const FALL_STEP_MS = FALL_STEP_TICKS * TICK_MS;
const SQUASH_MS = 90;
/** How much a squash widens a cell for each unit it flattens it. */
const SQUASH_WIDEN = 0.6;
const CELLS = COLS * ROWS;

/** Where a cell is drawn this frame: its centre in board pixels and its scale. */
export interface PlacedCell {
  x: number;
  y: number;
  sx: number;
  sy: number;
}

/** Slide and squash state for every cell of one board. */
export class CellMotion {
  /** Where `place` last put a cell. The object is reused. */
  readonly placed: PlacedCell = { x: 0, y: 0, sx: 1, sy: 1 };
  /** Board indices of the squares the last `diff` saw appear that were not junk: a locked pair. */
  readonly landed = new Int16Array(CELLS);
  /** How many entries of `landed` the last `diff` filled. */
  landedCount = 0;
  private readonly reducedMotion: boolean;
  private grid: Grid = [];
  private lastTick = 0;
  /** Last frame's cells as codes (0 empty), for finding squares that moved. */
  private readonly lastCodes = new Int8Array(CELLS);
  private readonly slideRows = new Float32Array(CELLS);
  private readonly slideStart = new Float64Array(CELLS);
  private readonly slideMs = new Float32Array(CELLS);
  /** 1 when the slide continues an earlier one, so it runs at an even speed instead of easing in. */
  private readonly slideLinear = new Uint8Array(CELLS);
  /** 1 when the square squashes once it comes to rest: junk that dropped in. */
  private readonly squashOnRest = new Uint8Array(CELLS);
  private readonly squashStart = new Float64Array(CELLS);
  private readonly squashDepth = new Float32Array(CELLS);
  private readonly squashAnchorX = new Float32Array(CELLS);
  private readonly squashAnchorY = new Float32Array(CELLS);
  private readonly junkDue = new Uint8Array(COLS);
  private readonly before = new Int16Array(ROWS);
  private readonly after = new Int16Array(ROWS);

  constructor(reducedMotion: boolean) {
    this.reducedMotion = reducedMotion;
  }

  /** Starts over from a grid at a tick with nothing moving, as for a new playfield or a skipped stretch. */
  reset(grid: Grid, tick: number): void {
    this.grid = grid;
    this.lastTick = tick;
    this.landedCount = 0;
    this.remember(grid);
    for (let i = 0; i < CELLS; i++) this.clearState(i);
    this.junkDue.fill(0);
  }

  /** True when a frame at `tick` comes too long after the last one to animate the steps between. */
  isStale(tick: number): boolean {
    return tick - this.lastTick > MAX_TICK_GAP;
  }

  /** Records that a cell was cleared: it went away rather than moved, so no square pairs with it. */
  forgetCell(index: number): void {
    this.lastCodes[index] = 0;
  }

  /** Records that a junk square lands in a column this frame, so it drops in from above. */
  expectJunk(col: number): void {
    this.junkDue[col] = (this.junkDue[col] ?? 0) + 1;
  }

  /** Squashes a cell from `start` toward an anchor point in board pixels (the bottom of what landed). */
  squash(index: number, start: number, depth: number, anchorX: number, anchorY: number): void {
    if (this.reducedMotion) return;
    this.squashStart[index] = start;
    this.squashDepth[index] = depth;
    this.squashAnchorX[index] = anchorX;
    this.squashAnchorY[index] = anchorY;
  }

  /**
   * Compares each column with the last frame and starts the slides that explain it. Square rows
   * before and after are paired bottom first, in order, since squares never pass each other; a
   * square that ends up lower slides down from where it was drawn, and extra squares at the top
   * are new: junk when junk was expected in that column, otherwise a pair that locked.
   *
   * @returns True when the frame was too long after the last one and everything snapped instead.
   */
  diff(grid: Grid, tick: number, now: number): boolean {
    if (this.isStale(tick)) {
      this.reset(grid, tick);
      return true;
    }
    this.grid = grid;
    this.lastTick = tick;
    this.landedCount = 0;
    for (let col = 0; col < COLS; col++) this.diffColumn(grid, col, now);
    this.remember(grid);
    this.junkDue.fill(0);
    return false;
  }

  /** Writes into `placed` where a cell is drawn: its centre, lifted by any slide and squashed toward its anchor. */
  place(index: number, now: number, cell: number): void {
    const { placed } = this;
    placed.x = ((index % COLS) + 0.5) * cell;
    placed.y = (Math.floor(index / COLS) + 0.5 - this.slideOffset(index, now)) * cell;
    placed.sx = 1;
    placed.sy = 1;
    if (this.squashOnRest[index] === 1 && this.slideRows[index] === 0 && this.isResting(index)) {
      this.squashOnRest[index] = 0;
      const end = (this.slideStart[index] ?? now) + (this.slideMs[index] ?? 0);
      this.squash(index, end, HARD_SQUASH_DEPTH, placed.x, placed.y + cell / 2);
    }
    const t = (now - (this.squashStart[index] ?? 0)) / SQUASH_MS;
    if (this.squashDepth[index] === 0 || t < 0 || t >= 1) return;
    const amount = (this.squashDepth[index] ?? 0) * Math.sin(Math.PI * t);
    const anchorX = this.squashAnchorX[index] ?? placed.x;
    const anchorY = this.squashAnchorY[index] ?? placed.y;
    placed.sx = 1 + amount * SQUASH_WIDEN;
    placed.sy = 1 - amount;
    placed.x = anchorX + (placed.x - anchorX) * placed.sx;
    placed.y = anchorY + (placed.y - anchorY) * placed.sy;
  }

  private diffColumn(grid: Grid, col: number, now: number): void {
    let beforeCount = 0;
    let afterCount = 0;
    for (let row = ROWS - 1; row >= 0; row--) {
      const index = row * COLS + col;
      if (isSquareCode(this.lastCodes[index] ?? 0)) this.before[beforeCount++] = row;
      if (isSquareCode(codeOf(grid[index] ?? null))) this.after[afterCount++] = row;
    }
    const paired = Math.min(beforeCount, afterCount);
    for (let i = paired; i < beforeCount; i++) this.clearState((this.before[i] ?? 0) * COLS + col);
    for (let i = 0; i < paired; i++)
      this.follow((this.before[i] ?? 0) * COLS + col, (this.after[i] ?? 0) * COLS + col, now);
    for (let i = paired; i < afterCount; i++) this.arrive((this.after[i] ?? 0) * COLS + col, now);
  }

  /** Carries a square's motion from the cell it was in to the one it is in now. */
  private follow(from: number, to: number, now: number): void {
    if (from === to) return;
    const rows = Math.floor(to / COLS) - Math.floor(from / COLS);
    const behind = this.slideOffset(from, now);
    const wasMoving =
      behind > 0 || now - ((this.slideStart[from] ?? 0) + (this.slideMs[from] ?? 0)) <= FALL_STEP_MS / 2;
    const onRest = this.squashOnRest[from] === 1;
    this.clearState(from);
    this.clearState(to);
    if (rows > 0) this.slide(to, rows + behind, now, wasMoving, onRest);
  }

  /** Starts a square that turned up from nowhere: dropping in when it is junk, else noted as landed. */
  private arrive(index: number, now: number): void {
    this.clearState(index);
    const col = index % COLS;
    if ((this.junkDue[col] ?? 0) === 0) {
      this.landed[this.landedCount++] = index;
      return;
    }
    this.junkDue[col] = (this.junkDue[col] ?? 1) - 1;
    this.slide(index, Math.floor(index / COLS) + 1, now, false, true);
  }

  /**
   * Starts a slide `rows` above the cell. A slide that continues an earlier one takes one fall step
   * at an even speed, so a falling square stays within about a row of its cell; a fresh one eases in
   * over one fall step per row.
   */
  private slide(index: number, rows: number, now: number, continues: boolean, squashOnRest: boolean): void {
    if (this.reducedMotion) return;
    this.slideRows[index] = rows;
    this.slideStart[index] = now;
    this.slideMs[index] = continues ? FALL_STEP_MS : FALL_STEP_MS * Math.max(1, rows);
    this.slideLinear[index] = continues ? 1 : 0;
    this.squashOnRest[index] = squashOnRest ? 1 : 0;
  }

  /** How many rows above its cell a sliding square is drawn now. */
  private slideOffset(index: number, now: number): number {
    const rows = this.slideRows[index] ?? 0;
    if (rows === 0) return 0;
    const t = Math.min(1, (now - (this.slideStart[index] ?? 0)) / (this.slideMs[index] ?? 1));
    if (t >= 1) this.slideRows[index] = 0;
    const travelled = this.slideLinear[index] === 1 ? t : t * t;
    return rows * (1 - travelled);
  }

  /** True when nothing under the square will let it fall further: the floor, a triangle, or a settled stack. */
  private isResting(index: number): boolean {
    const col = index % COLS;
    for (let row = Math.floor(index / COLS) + 1; row < ROWS; row++) {
      const below = row * COLS + col;
      const cell = this.grid[below];
      if (!cell) return false;
      if (cell.kind === 'triangle') return true;
      if ((this.slideRows[below] ?? 0) > 0) return false;
    }
    return true;
  }

  private clearState(index: number): void {
    this.slideRows[index] = 0;
    this.slideStart[index] = Number.NEGATIVE_INFINITY;
    this.slideMs[index] = 0;
    this.slideLinear[index] = 0;
    this.squashOnRest[index] = 0;
    this.squashDepth[index] = 0;
  }

  private remember(grid: Grid): void {
    for (let i = 0; i < CELLS; i++) this.lastCodes[i] = codeOf(grid[i] ?? null);
  }
}

/** A cell as a small number: 0 for empty, otherwise colour and kind. Links are left out. */
function codeOf(cell: Cell | null): number {
  if (!cell) return 0;
  return 1 + COLOURS.indexOf(cell.colour) * 2 + (cell.kind === 'triangle' ? 1 : 0);
}

function isSquareCode(code: number): boolean {
  return code > 0 && (code - 1) % 2 === 0;
}
