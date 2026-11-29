/**
 * Visual-only motion of a board's settled cells: squares that slide down after a clear, junk that
 * drops in from above, and squashes when something lands. Moves are found by diffing the grid
 * with the last frame, column by column. State lives in typed arrays sized once, so a frame
 * allocates nothing. Nothing here reads or writes logic state beyond the grid it is handed.
 */
import { type Cell, COLOURS, COLS, type Grid, ROWS } from '../../logic/types.ts';

/** How far a soft lock flattens the pair, as a share of its height. */
export const SQUASH_DEPTH = 0.12;
/** How far a hard drop or landing junk flattens a cell. */
export const HARD_SQUASH_DEPTH = 0.22;
const SQUASH_MS = 90;
/** How much a squash widens a cell for each unit it flattens it. */
const SQUASH_WIDEN = 0.6;
const SLIDE_MS_PER_ROW = 30;
const SLIDE_MS_MIN = 60;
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
  private readonly reducedMotion: boolean;
  /** Last frame's cells as codes (0 empty), for finding squares that moved. */
  private readonly lastCodes = new Int8Array(CELLS);
  private readonly slideRows = new Float32Array(CELLS);
  private readonly slideStart = new Float64Array(CELLS);
  private readonly slideMs = new Float32Array(CELLS);
  private readonly squashStart = new Float64Array(CELLS).fill(Number.NEGATIVE_INFINITY);
  private readonly squashDepth = new Float32Array(CELLS);
  private readonly squashAnchorX = new Float32Array(CELLS);
  private readonly squashAnchorY = new Float32Array(CELLS);
  private readonly junkDue = new Uint8Array(COLS);
  private readonly vanished = new Int16Array(ROWS);
  private readonly appeared = new Int16Array(ROWS);
  /** How many rows of `vanished` the current column filled. */
  private vanishedCount = 0;

  constructor(reducedMotion: boolean) {
    this.reducedMotion = reducedMotion;
  }

  /** Starts over from a grid with nothing moving, as for a new playfield. */
  reset(grid: Grid): void {
    this.remember(grid);
    this.slideRows.fill(0);
    this.squashStart.fill(Number.NEGATIVE_INFINITY);
    this.junkDue.fill(0);
  }

  /** Records that a cell was cleared: it went away rather than moved, so no square matches it. */
  forgetCell(index: number): void {
    this.lastCodes[index] = 0;
  }

  /** Records that a junk square is about to land in a column, so it drops in from above. */
  expectJunk(col: number): void {
    this.junkDue[col] = (this.junkDue[col] ?? 0) + 1;
  }

  /** Squashes a cell from `start`, toward an anchor point in board pixels (the bottom of what landed). */
  squash(index: number, start: number, depth: number, anchorX: number, anchorY: number): void {
    if (this.reducedMotion) return;
    this.squashStart[index] = start;
    this.squashDepth[index] = depth;
    this.squashAnchorX[index] = anchorX;
    this.squashAnchorY[index] = anchorY;
  }

  /**
   * Compares each column with the last frame. A square that left one cell and the same colour
   * that turned up lower in the column, in order, is one square that fell: it slides down from
   * where it was drawn. A square that turned up unmatched in a column junk just landed in drops in
   * from above the board.
   */
  diff(grid: Grid, now: number, cell: number): void {
    for (let col = 0; col < COLS; col++) {
      const appearedCount = this.collectChanges(grid, col);
      let v = 0;
      for (let a = 0; a < appearedCount; a++) {
        const row = this.appeared[a] ?? 0;
        const index = row * COLS + col;
        while (v < this.vanishedCount && (this.vanished[v] ?? 0) >= row) v++;
        const from = v < this.vanishedCount ? (this.vanished[v] ?? 0) : -1;
        if (from >= 0 && this.lastCodes[from * COLS + col] === codeOf(grid[index] ?? null)) {
          v++;
          this.slide(index, row - from + this.slideOffset(from * COLS + col, now), now);
        } else if ((this.junkDue[col] ?? 0) > 0) {
          this.junkDue[col] = (this.junkDue[col] ?? 1) - 1;
          const duration = this.slide(index, row + 1, now);
          this.squash(index, now + duration, HARD_SQUASH_DEPTH, (col + 0.5) * cell, (row + 1) * cell);
        }
      }
    }
    this.remember(grid);
  }

  /** Writes into `placed` where a cell is drawn: its centre, lifted by any slide and squashed toward its anchor. */
  place(index: number, now: number, cell: number): void {
    const { placed } = this;
    placed.x = ((index % COLS) + 0.5) * cell;
    placed.y = (Math.floor(index / COLS) + 0.5 - this.slideOffset(index, now)) * cell;
    placed.sx = 1;
    placed.sy = 1;
    const t = (now - (this.squashStart[index] ?? 0)) / SQUASH_MS;
    if (t < 0 || t >= 1) return;
    const amount = (this.squashDepth[index] ?? 0) * Math.sin(Math.PI * t);
    const anchorX = this.squashAnchorX[index] ?? placed.x;
    const anchorY = this.squashAnchorY[index] ?? placed.y;
    placed.sx = 1 + amount * SQUASH_WIDEN;
    placed.sy = 1 - amount;
    placed.x = anchorX + (placed.x - anchorX) * placed.sx;
    placed.y = anchorY + (placed.y - anchorY) * placed.sy;
  }

  /** Fills `vanished` and `appeared` with the column's changed square rows, bottom first. */
  private collectChanges(grid: Grid, col: number): number {
    this.vanishedCount = 0;
    let appearedCount = 0;
    for (let row = ROWS - 1; row >= 0; row--) {
      const index = row * COLS + col;
      const before = this.lastCodes[index] ?? 0;
      const after = codeOf(grid[index] ?? null);
      if (before === after) continue;
      if (isSquareCode(before)) this.vanished[this.vanishedCount++] = row;
      if (isSquareCode(after)) this.appeared[appearedCount++] = row;
    }
    return appearedCount;
  }

  /** Starts a cell sliding down from `rows` above its cell, returning how long the slide takes. */
  private slide(index: number, rows: number, now: number): number {
    const duration = SLIDE_MS_MIN + SLIDE_MS_PER_ROW * rows;
    if (this.reducedMotion) return duration;
    this.slideRows[index] = rows;
    this.slideStart[index] = now;
    this.slideMs[index] = duration;
    return duration;
  }

  /** How many rows above its cell a sliding square is drawn now. */
  private slideOffset(index: number, now: number): number {
    const rows = this.slideRows[index] ?? 0;
    if (rows === 0) return 0;
    const t = Math.min(1, (now - (this.slideStart[index] ?? 0)) / (this.slideMs[index] ?? 1));
    if (t >= 1) this.slideRows[index] = 0;
    return rows * (1 - t * t);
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
