/**
 * Draws one playfield inside a board rectangle and animates it from that seat's events. A scene
 * makes one per seat, so a second board or a mini view is another instance.
 *
 * Every frame `sync` draws the board from the playfield and any rival pose, then layers visual-only motion on
 * top: the falling pair glides, locked pairs squash, squares that fall slide and junk drops in
 * (both from `CellMotion`), and a topped-out stack greys. A frame that covers more than a couple of
 * logic ticks, as every capture does, snaps everything to the playfield instead. Settled squares
 * are drawn loose, as in the mocks; only the falling pair is drawn joined. All images are made once
 * and reused.
 */
import type Phaser from 'phaser';
import type { ClearedCell, GameEvent } from '../../logic/events.ts';
import type { Playfield } from '../../logic/playfield.ts';
import { type Cell, COLS, type Colour, type Link, type Placement, ROWS } from '../../logic/types.ts';
import type { PairPose } from '../../net/pose.ts';
import type { BoardRect } from '../layout.ts';
import { CellMotion, HARD_SQUASH_DEPTH, SQUASH_DEPTH, TICK_MS } from './cell-motion.ts';
import { BoardFx, FX_DEPTH } from './fx.ts';
import type { Palette } from './palette.ts';
import { rivalPairCells } from './rival-pair.ts';
import {
  CLEARING_SQUARE_KEY,
  CLEARING_TRIANGLE_KEY,
  ghostKey,
  PANEL_STRIPE_KEY,
  squareKey,
  squareShadowKey,
  TRIANGLE_SHADOW_KEY,
  textureGeneration,
  triangleKey,
} from './textures.ts';

/** How a playfield view is set up. */
export interface PlayfieldViewOptions {
  seat: number;
  palette: Palette;
  /** Draw the landing outline for the pair in play. */
  ghost: boolean;
  /** Skip all motion and show only the end state. */
  reducedMotion: boolean;
  /** A miniature: drawn at the textures' cell size and scaled down, with no callouts. Feed it no events. */
  mini?: boolean;
}

/** Mock sizes at a 36 px cell: hard shadow offset and board frame. */
const SHADOW = 3 / 36;
const FRAME = 3 / 36;
/** The striped shadow panel sits down and right of the board by a third of a cell. */
const PANEL_OFFSET = 1 / 3;
const GLIDE_MS = 50;
const GREY_TICKS_PER_ROW = 3;
const CELLS = COLS * ROWS;
/** The board sits under the effects layer; the pair in play sits over it. */
const BOARD_DEPTH = FX_DEPTH - 1;
const PAIR_DEPTH = FX_DEPTH + 1;

/** The two halves of the pair in play, as board cells with their link textures. */
const PAIR_LINKS: Record<Placement['orientation'], [Link, Link]> = {
  0: ['right', 'left'],
  1: ['up', 'down'],
  2: ['left', 'right'],
  3: ['down', 'up'],
};

/** One half of the falling pair: where it is drawn, in cells, and where it is gliding to. */
interface Half {
  col: number;
  row: number;
  fromCol: number;
  fromRow: number;
  toCol: number;
  toRow: number;
  /** Where it was drawn last frame; the shadow follows this, a frame behind. */
  lastCol: number;
  lastRow: number;
  /** When the current glide started, in Phaser clock ms. */
  startMs: number;
}

/** A board cell written by `halfCell`, reused so the per-frame pair code allocates nothing. */
const halfAt = { col: 0, row: 0 };

/** One board on screen. */
export class PlayfieldView {
  private readonly scene: Phaser.Scene;
  private readonly options: PlayfieldViewOptions;
  private readonly fx: BoardFx;
  private readonly motion: CellMotion;
  private readonly root: Phaser.GameObjects.Container;
  private readonly pairLayer: Phaser.GameObjects.Container;
  private readonly panel: Phaser.GameObjects.TileSprite;
  private readonly back: Phaser.GameObjects.Graphics;
  private readonly frame: Phaser.GameObjects.Graphics;
  /** Every image whose texture changes per frame, with the key it shows, so unchanged keys are not set again. */
  private readonly images: Phaser.GameObjects.Image[] = [];
  private readonly keys: string[] = [];
  private textures = -1;
  private rect: BoardRect = { x: 0, y: 0, width: 0, height: 0, cell: 0 };
  private readonly clearingNow = new Uint8Array(CELLS);
  private readonly halves: [Half, Half] = [newHalf(), newHalf()];
  private readonly pendingPops: (readonly ClearedCell[])[] = [];
  private pendingLock: 'soft' | 'hard' | null = null;
  private lastPlayfield: Playfield | null = null;
  private lastPieceIndex = -1;
  /** The top row of the last cleared line, where the chain callout goes once the line is gone. */
  private clearedRow = ROWS - 1;
  /** When the stack topped out, as a playfield tick and a clock time; -Infinity greys it all at once. */
  private greyTick = Number.NEGATIVE_INFINITY;
  private greyMs = Number.NEGATIVE_INFINITY;
  private lastNow = 0;
  private current: Playfield | null = null;
  private readonly rowIsEmpty = (row: number): boolean => this.isRowEmpty(row);

  constructor(scene: Phaser.Scene, options: PlayfieldViewOptions) {
    this.scene = scene;
    this.options = options;
    this.motion = new CellMotion(options.reducedMotion);
    for (let i = 0; i < 2 * CELLS + 6; i++) {
      this.images.push(scene.add.image(0, 0, '__DEFAULT').setVisible(false));
      this.keys.push('');
    }
    this.panel = scene.add.tileSprite(0, 0, 1, 1, '__DEFAULT').setOrigin(0);
    this.back = scene.add.graphics();
    this.frame = scene.add.graphics();
    const cells = this.images.slice(0, 2 * CELLS);
    this.root = scene.add.container(0, 0, [this.panel, this.back, ...cells, this.frame]).setDepth(BOARD_DEPTH);
    this.fx = new BoardFx(scene, { palette: options.palette, reducedMotion: options.reducedMotion });
    this.pairLayer = scene.add.container(0, 0, this.images.slice(2 * CELLS)).setDepth(PAIR_DEPTH);
  }

  /**
   * Moves and resizes the board, redrawing its field, grid, frame and shadow panel. A miniature
   * passes the cell size of the textures too, and draws at that size under a scaled container.
   */
  layout(target: BoardRect, textureCell = target.cell): void {
    const rect = this.options.mini ? boardAt(target, textureCell) : target;
    this.rect = rect;
    const scale = target.cell / rect.cell;
    this.root.setScale(scale);
    this.pairLayer.setScale(scale);
    this.fx.layout(rect);
    if (this.textures !== textureGeneration()) {
      this.textures = textureGeneration();
      this.keys.fill('');
    }
    const { palette } = this.options;
    const { cell, width, height } = rect;
    const frame = Math.max(1, cell * FRAME);
    const offset = cell * PANEL_OFFSET;
    this.panel.setTexture(PANEL_STRIPE_KEY).setPosition(offset, offset).setSize(width, height);
    this.back.clear().lineStyle(frame, palette.ink).strokeRect(offset, offset, width, height);
    this.back.fillStyle(palette.paper).fillRect(0, 0, width, height);
    this.back.lineStyle(Math.max(1, Math.round(cell / 36)), palette.grid);
    for (let col = 1; col < COLS; col++) this.back.lineBetween(col * cell, 0, col * cell, height);
    for (let row = 1; row < ROWS; row++) this.back.lineBetween(0, row * cell, width, row * cell);
    this.frame.clear().lineStyle(frame, palette.ink).strokeRect(0, 0, width, height);
  }

  /** Redraws from the playfield and the latest pose for a replica. Call once per rendered frame. */
  sync(pf: Playfield, rivalPair: PairPose | null = null): void {
    const now = this.scene.time.now;
    const deltaMs = Math.min(100, Math.max(0, now - this.lastNow));
    this.lastNow = now;
    this.current = pf;
    if (pf !== this.lastPlayfield) this.forget(pf);
    const caughtUp = this.motion.isStale(pf.tick);
    if (caughtUp) this.catchUp(pf);
    this.popCleared(pf);
    this.motion.diff(pf.grid, pf.tick, now);
    this.squashLockedPair(now);
    this.drawCells(pf, now);
    this.drawPair(pf, now, caughtUp, rivalPair);
    if (!this.options.mini) this.showCallout(pf);
    this.fx.update(deltaMs);
    const shake = this.fx.shakeOffset();
    this.root.setPosition(this.rect.x + shake.x, this.rect.y + shake.y);
    this.pairLayer.setPosition(this.rect.x + shake.x, this.rect.y + shake.y);
  }

  /** Feeds the events drained since the last frame; the view picks out its own seat's. */
  onEvents(events: readonly GameEvent[]): void {
    for (const event of events) {
      if (event.seat !== this.options.seat) continue;
      if (event.type === 'piece.locked') this.pendingLock = event.hard ? 'hard' : 'soft';
      else if (event.type === 'line.cleared') this.lineCleared(event.cells);
      else if (event.type === 'chain.step') this.fx.chainStep(event.chain);
      else if (event.type === 'junk.dropped') for (const col of event.columns) this.motion.expectJunk(col);
      else if (event.type === 'playfield.toppedOut') this.toppedOut(event.finish.tick);
      else if (event.type === 'playfield.cleared') this.fx.celebrate();
      else if (event.type === 'level.started') this.lastPlayfield = null;
    }
  }

  /** Removes everything the view created. */
  destroy(): void {
    this.fx.destroy();
    this.root.destroy();
    this.pairLayer.destroy();
  }

  /** Starts a new playfield with no motion or effects carried over from the last one. */
  private forget(pf: Playfield): void {
    this.lastPlayfield = pf;
    this.motion.reset(pf.grid, pf.tick);
    this.fx.reset();
    this.pendingPops.length = 0;
    this.pendingLock = null;
    this.lastPieceIndex = -1;
    this.clearedRow = ROWS - 1;
    this.greyTick = Number.NEGATIVE_INFINITY;
    this.halves[0] = newHalf();
    this.halves[1] = newHalf();
  }

  /** After a frame that skipped ticks, drops the motion that frame would have shown. */
  private catchUp(pf: Playfield): void {
    this.motion.reset(pf.grid, pf.tick);
    this.pendingPops.length = 0;
    this.pendingLock = null;
    this.greyTick = Number.NEGATIVE_INFINITY;
  }

  private lineCleared(cells: readonly ClearedCell[]): void {
    this.pendingPops.push(cells);
    for (const cell of cells) this.clearedRow = Math.min(this.clearedRow, cell.row);
  }

  private toppedOut(tick: number): void {
    this.greyTick = tick;
    this.greyMs = this.scene.time.now;
  }

  /** Pops the cells of cleared lines once the board has stopped showing them as clearing. */
  private popCleared(pf: Playfield): void {
    if (pf.phase === 'clearing' || this.pendingPops.length === 0) return;
    for (const cells of this.pendingPops) {
      for (const cell of cells) {
        this.fx.popCell(cell.col, cell.row, cell.colour, cell.kind === 'triangle');
        this.motion.forgetCell(cell.row * COLS + cell.col);
      }
    }
    this.pendingPops.length = 0;
  }

  /** Squashes the squares that appeared this frame after a lock, as one block, from their bottom. */
  private squashLockedPair(now: number): void {
    const lock = this.pendingLock;
    this.pendingLock = null;
    const { landed, landedCount } = this.motion;
    if (!lock || landedCount === 0) return;
    let left = COLS;
    let right = 0;
    let bottom = 0;
    for (let i = 0; i < landedCount; i++) {
      const index = landed[i] ?? 0;
      left = Math.min(left, index % COLS);
      right = Math.max(right, index % COLS);
      bottom = Math.max(bottom, Math.floor(index / COLS));
    }
    const { cell } = this.rect;
    const anchorX = ((left + right) / 2 + 0.5) * cell;
    const anchorY = (bottom + 1) * cell;
    const depth = lock === 'hard' ? HARD_SQUASH_DEPTH : SQUASH_DEPTH;
    for (let i = 0; i < landedCount; i++) this.motion.squash(landed[i] ?? 0, now, depth, anchorX, anchorY);
    if (lock === 'hard') this.fx.dust(anchorX, anchorY);
  }

  private drawCells(pf: Playfield, now: number): void {
    this.clearingNow.fill(0);
    if (pf.phase === 'clearing') for (const pos of pf.clearing) this.clearingNow[pos.row * COLS + pos.col] = 1;
    const greyRows = pf.phase === 'toppedOut' ? this.greyRows(pf, now) : 0;
    for (let index = 0; index < CELLS; index++) {
      const content = pf.grid[index] ?? null;
      if (content) this.drawCell(index, content, greyRows, now);
      else {
        this.images[index]?.setVisible(false);
        this.images[CELLS + index]?.setVisible(false);
      }
    }
  }

  /**
   * How many rows from the bottom have greyed since the stack topped out. Counted in playfield
   * ticks, or in clock time when the playfield has stopped ticking, which a final state may do.
   */
  private greyRows(pf: Playfield, now: number): number {
    if (this.options.reducedMotion) return ROWS;
    const ticks = Math.max(pf.tick - this.greyTick, (now - this.greyMs) / TICK_MS);
    return Math.floor(ticks / GREY_TICKS_PER_ROW) + 1;
  }

  /** Draws one settled cell and its shadow where its slide and squash put it this frame. */
  private drawCell(index: number, content: Cell, greyRows: number, now: number): void {
    const { cell } = this.rect;
    const shadow = cell * SHADOW;
    this.motion.place(index, now, cell);
    const { placed } = this.motion;
    const onBoard = placed.y > -cell / 2;
    const triangle = content.kind === 'triangle';
    this.show(CELLS + index, this.cellTexture(index, content, greyRows), placed.x, placed.y, onBoard);
    this.images[CELLS + index]?.setScale(placed.sx, placed.sy);
    const shadowKey = triangle ? TRIANGLE_SHADOW_KEY : squareShadowKey('none');
    this.show(index, shadowKey, placed.x + shadow, placed.y + shadow, onBoard);
    this.images[index]?.setScale(placed.sx, placed.sy);
  }

  /** The texture for a cell, always drawn loose: clearing stripes, grey once the grey-out reaches its row, or its colour. */
  private cellTexture(index: number, content: Cell, greyRows: number): string {
    const triangle = content.kind === 'triangle';
    if (this.clearingNow[index] === 1) return triangle ? CLEARING_TRIANGLE_KEY : CLEARING_SQUARE_KEY;
    const grey = ROWS - Math.floor(index / COLS) <= greyRows;
    return triangle ? triangleKey(content.colour, grey) : squareKey(content.colour, 'none', grey);
  }

  /** Shows image `i` with a texture at a board position, setting the texture only when it changed. */
  private show(i: number, key: string, x: number, y: number, visible: boolean): void {
    const image = this.images[i];
    if (!image) return;
    if (this.keys[i] !== key) {
      image.setTexture(key);
      this.keys[i] = key;
    }
    image.setPosition(x, y).setVisible(visible);
  }

  /** Draws the pair in play gliding toward its cells, its lagging shadow, and its ghost. */
  private drawPair(pf: Playfield, now: number, caughtUp: boolean, rivalPair: PairPose | null): void {
    for (let i = 2 * CELLS; i < this.images.length; i++) this.images[i]?.setVisible(false);
    if (pf.config.replica) {
      if (!rivalPair) return;
      const cells = rivalPairCells(pf, rivalPair);
      for (let i = 0; i < this.halves.length; i++) {
        const half = this.halves[i];
        const cell = cells[i];
        if (!half || !cell) continue;
        this.glide(half, cell.col, cell.row, now, true);
        this.drawHalf(i, half, cell.colour, cell.link);
      }
      return;
    }
    const active = pf.phase === 'falling' ? pf.active : null;
    if (!active) return;
    const { placement, colours } = active;
    const snap = caughtUp || pf.pieceIndex !== this.lastPieceIndex || this.options.reducedMotion;
    this.lastPieceIndex = pf.pieceIndex;
    const landing = this.landingRow(pf, placement);
    for (let i = 0; i < 2; i++) {
      const half = this.halves[i] as Half;
      const colour = i === 0 ? colours.a : colours.b;
      halfCell(placement, i, placement.row);
      this.glide(half, halfAt.col, halfAt.row, now, snap);
      if (halfAt.row < 0) continue;
      if (this.options.ghost && landing !== placement.row) this.drawGhost(i, colour, placement, landing);
      this.drawHalf(i, half, colour, PAIR_LINKS[placement.orientation][i] as Link);
    }
  }

  private drawGhost(i: number, colour: Colour, placement: Placement, landing: number): void {
    const { cell } = this.rect;
    halfCell(placement, i, landing);
    if (halfAt.row < 0) return;
    this.show(2 * CELLS + i, ghostKey(colour), (halfAt.col + 0.5) * cell, (halfAt.row + 0.5) * cell, true);
  }

  /** Draws one half at its glide position, with its shadow where the half was last frame. */
  private drawHalf(i: number, half: Half, colour: Colour, link: Link): void {
    const { cell } = this.rect;
    const shadow = cell * SHADOW;
    const shadowX = (half.lastCol + 0.5) * cell + shadow;
    const shadowY = (half.lastRow + 0.5) * cell + shadow;
    this.show(2 * CELLS + 2 + i, squareShadowKey(link), shadowX, shadowY, true);
    const bodyKey = squareKey(colour, link, false);
    this.show(2 * CELLS + 4 + i, bodyKey, (half.col + 0.5) * cell, (half.row + 0.5) * cell, true);
    half.lastCol = half.col;
    half.lastRow = half.row;
  }

  /** Moves a half's drawn position along a short ease toward its cell, restarting on a new cell. */
  private glide(half: Half, col: number, row: number, now: number, snap: boolean): void {
    if (snap) {
      half.fromCol = half.toCol = half.col = half.lastCol = col;
      half.fromRow = half.toRow = half.row = half.lastRow = row;
      half.startMs = now;
      return;
    }
    if (col !== half.toCol || row !== half.toRow) {
      half.fromCol = half.col;
      half.fromRow = half.row;
      half.toCol = col;
      half.toRow = row;
      half.startMs = now;
    }
    const t = Math.min(1, (now - half.startMs) / GLIDE_MS);
    const eased = 1 - (1 - t) * (1 - t);
    half.col = half.fromCol + (half.toCol - half.fromCol) * eased;
    half.row = half.fromRow + (half.toRow - half.fromRow) * eased;
  }

  /** The lowest row the pair could fall to from its placement in a straight drop. */
  private landingRow(pf: Playfield, placement: Placement): number {
    let row = placement.row;
    while (fitsAt(pf, placement, row + 1)) row++;
    return row;
  }

  /**
   * Shows the callout beside the cleared line while a move resolves a chain of two or more, or has
   * cleared two or more lines (a combo; junk clears never count).
   */
  private showCallout(pf: Playfield): void {
    const resolving = pf.phase === 'clearing' || pf.phase === 'settling';
    const lines = pf.resolution?.move ? pf.resolution.lineColours.length : 0;
    if (!resolving || (pf.chain < 2 && lines < 2)) {
      this.fx.hideCallout();
      return;
    }
    let row = pf.clearing.length > 0 ? ROWS - 1 : this.clearedRow;
    for (const pos of pf.clearing) row = Math.min(row, pos.row);
    this.fx.showCallout(pf.chain, lines, row, this.rowIsEmpty);
  }

  private isRowEmpty(row: number): boolean {
    const grid = this.current?.grid;
    if (!grid) return true;
    for (let col = 0; col < COLS; col++) if (grid[row * COLS + col]) return false;
    return true;
  }
}

/** `rect`'s origin with cells of `cell` pixels: where a miniature draws itself before scaling. */
function boardAt(rect: BoardRect, cell: number): BoardRect {
  return { x: rect.x, y: rect.y, cell, width: cell * COLS, height: cell * ROWS };
}

function newHalf(): Half {
  return { col: 0, row: 0, fromCol: 0, fromRow: 0, toCol: 0, toRow: 0, lastCol: 0, lastRow: 0, startMs: 0 };
}

/**
 * Writes into `halfAt` the cell of half `i` (0 for a, 1 for b) with the placement moved to `row`.
 * Orientation 0 has a at the placement and b to its right; 1 has b above; 2 and 3 swap the halves.
 */
function halfCell(placement: Placement, i: number, row: number): void {
  const atPlacement = placement.orientation < 2 ? i === 0 : i === 1;
  const horizontal = placement.orientation % 2 === 0;
  halfAt.col = !atPlacement && horizontal ? placement.col + 1 : placement.col;
  halfAt.row = !atPlacement && !horizontal ? row - 1 : row;
}

/** True when both halves are inside the walls and floor on free cells; above the top is free. */
function fitsAt(pf: Playfield, placement: Placement, row: number): boolean {
  for (let i = 0; i < 2; i++) {
    halfCell(placement, i, row);
    const { col, row: r } = halfAt;
    if (col < 0 || col >= COLS || r >= ROWS) return false;
    if (r >= 0 && pf.grid[r * COLS + col]) return false;
  }
  return true;
}
