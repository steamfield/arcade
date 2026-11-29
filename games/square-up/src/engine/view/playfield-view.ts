/**
 * Draws one playfield inside a board rectangle and animates it from that seat's events. A scene
 * makes one per seat, so a second board or a mini view is another instance.
 *
 * Every frame `sync` draws the board from the playfield alone, then layers visual-only motion on
 * top: the falling pair glides, locked pairs squash, squares that fall after a clear slide and
 * junk drops in (both from `CellMotion`), and a topped-out stack greys. Settled squares are drawn
 * loose, as in the mocks; only the falling pair is drawn joined. All cell images are made once
 * and reused.
 */
import type Phaser from 'phaser';
import type { ClearedCell, GameEvent } from '../../logic/events.ts';
import type { Playfield } from '../../logic/playfield.ts';
import { type Cell, COLS, type Colour, type Link, type Placement, ROWS } from '../../logic/types.ts';
import type { BoardRect } from '../layout.ts';
import { CellMotion, HARD_SQUASH_DEPTH, SQUASH_DEPTH } from './cell-motion.ts';
import { BoardFx } from './fx.ts';
import type { Palette } from './palette.ts';
import {
  CLEARING_SQUARE_KEY,
  CLEARING_TRIANGLE_KEY,
  ghostKey,
  PANEL_STRIPE_KEY,
  squareKey,
  squareShadowKey,
  TRIANGLE_SHADOW_KEY,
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
}

/** Mock sizes at a 36 px cell: hard shadow offset and board frame. */
const SHADOW = 3 / 36;
const FRAME = 3 / 36;
/** The striped shadow panel sits down and right of the board by a third of a cell. */
const PANEL_OFFSET = 1 / 3;
const GLIDE_MS = 50;
const GREY_MS_PER_ROW = 45;
const CELLS = COLS * ROWS;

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
  private readonly root: Phaser.GameObjects.Container;
  private readonly panel: Phaser.GameObjects.TileSprite;
  private readonly back: Phaser.GameObjects.Graphics;
  private readonly frame: Phaser.GameObjects.Graphics;
  private readonly shadows: Phaser.GameObjects.Image[] = [];
  private readonly bodies: Phaser.GameObjects.Image[] = [];
  private readonly ghosts: Phaser.GameObjects.Image[] = [];
  private readonly pairShadows: Phaser.GameObjects.Image[] = [];
  private readonly pairBodies: Phaser.GameObjects.Image[] = [];
  private rect: BoardRect = { x: 0, y: 0, width: 0, height: 0, cell: 0 };
  private readonly clearingNow = new Uint8Array(CELLS);
  private readonly motion: CellMotion;
  private readonly halves: [Half, Half] = [newHalf(), newHalf()];
  private readonly pendingPops: ClearedCell[][] = [];
  private pendingLock: 'soft' | 'hard' | null = null;
  private lastPlayfield: Playfield | null = null;
  private lastPieceIndex = -1;
  /** Where the pair in play would land, as of last frame, or null when none was in play. */
  private lastLanding: Placement | null = null;
  private readonly landingSpot: Placement = { col: 0, row: 0, orientation: 0 };
  private greyStart = Number.NEGATIVE_INFINITY;
  private lastNow = 0;
  private current: Playfield | null = null;
  private readonly rowIsEmpty = (row: number): boolean => this.isRowEmpty(row);

  constructor(scene: Phaser.Scene, options: PlayfieldViewOptions) {
    this.scene = scene;
    this.options = options;
    this.motion = new CellMotion(options.reducedMotion);
    const image = () => scene.add.image(0, 0, '__DEFAULT').setVisible(false);
    this.panel = scene.add.tileSprite(0, 0, 1, 1, '__DEFAULT').setOrigin(0);
    this.back = scene.add.graphics();
    for (let i = 0; i < CELLS; i++) this.shadows.push(image());
    for (let i = 0; i < CELLS; i++) this.bodies.push(image());
    for (let i = 0; i < 2; i++) this.ghosts.push(image());
    for (let i = 0; i < 2; i++) this.pairShadows.push(image());
    for (let i = 0; i < 2; i++) this.pairBodies.push(image());
    this.frame = scene.add.graphics();
    this.root = scene.add.container(0, 0, [
      this.panel,
      this.back,
      ...this.shadows,
      ...this.bodies,
      ...this.ghosts,
      ...this.pairShadows,
      ...this.pairBodies,
      this.frame,
    ]);
    this.fx = new BoardFx(scene, { palette: options.palette, reducedMotion: options.reducedMotion });
  }

  /** Moves and resizes the board, redrawing its field, grid, frame and shadow panel. */
  layout(rect: BoardRect): void {
    this.rect = rect;
    this.fx.layout(rect);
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

  /** Redraws from the playfield. Call once per rendered frame. */
  sync(pf: Playfield): void {
    const now = this.scene.time.now;
    const deltaMs = Math.min(100, Math.max(0, now - this.lastNow));
    this.lastNow = now;
    this.current = pf;
    if (pf !== this.lastPlayfield) this.forget(pf);
    this.popCleared(pf);
    this.motion.diff(pf.grid, now, this.rect.cell);
    this.squashLockedPair(now);
    this.drawCells(pf, now);
    this.drawPair(pf, now);
    this.showCallout(pf);
    this.fx.update(deltaMs);
    const shake = this.fx.shakeOffset();
    this.root.setPosition(this.rect.x + shake.x, this.rect.y + shake.y);
  }

  /** Feeds the events drained since the last frame; the view picks out its own seat's. */
  onEvents(events: readonly GameEvent[]): void {
    for (const event of events) {
      if (event.seat !== this.options.seat) continue;
      if (event.type === 'piece.locked') this.pendingLock = event.hard ? 'hard' : 'soft';
      else if (event.type === 'line.cleared') this.pendingPops.push(event.cells);
      else if (event.type === 'chain.step') this.fx.chainStep(event.chain);
      else if (event.type === 'junk.dropped') for (const col of event.columns) this.motion.expectJunk(col);
      else if (event.type === 'playfield.toppedOut') this.greyStart = this.scene.time.now;
      else if (event.type === 'playfield.cleared') this.fx.celebrate();
    }
  }

  /** Removes everything the view created. */
  destroy(): void {
    this.fx.destroy();
    this.root.destroy();
  }

  /** Starts a new playfield with no motion carried over from the last one. */
  private forget(pf: Playfield): void {
    this.lastPlayfield = pf;
    this.motion.reset(pf.grid);
    this.pendingPops.length = 0;
    this.lastLanding = null;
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

  /**
   * Squashes the two cells the pair locked into, as one block, from the bottom of the pair. The
   * pair locks where last frame's drop would have put it, which also covers a hard drop.
   */
  private squashLockedPair(now: number): void {
    const lock = this.pendingLock;
    const spot = this.lastLanding;
    this.pendingLock = null;
    if (!lock || !spot || this.options.reducedMotion) return;
    const { cell } = this.rect;
    const horizontal = spot.orientation % 2 === 0;
    const anchorX = (spot.col + (horizontal ? 1 : 0.5)) * cell;
    const anchorY = (spot.row + 1) * cell;
    const depth = lock === 'hard' ? HARD_SQUASH_DEPTH : SQUASH_DEPTH;
    for (let i = 0; i < 2; i++) {
      halfCell(spot, i, spot.row);
      if (halfAt.row >= 0) this.motion.squash(halfAt.row * COLS + halfAt.col, now, depth, anchorX, anchorY);
    }
    if (lock === 'hard') this.fx.dust(this.rect.x + anchorX, this.rect.y + anchorY);
  }

  private drawCells(pf: Playfield, now: number): void {
    this.clearingNow.fill(0);
    if (pf.phase === 'clearing') for (const pos of pf.clearing) this.clearingNow[pos.row * COLS + pos.col] = 1;
    const greyed = pf.phase === 'toppedOut';
    for (let index = 0; index < CELLS; index++) {
      const content = pf.grid[index] ?? null;
      if (content) this.drawCell(index, content, greyed, now);
      else {
        this.bodies[index]?.setVisible(false);
        this.shadows[index]?.setVisible(false);
      }
    }
  }

  /** Draws one settled cell and its shadow where its slide and squash put it this frame. */
  private drawCell(index: number, content: Cell, greyed: boolean, now: number): void {
    const { cell } = this.rect;
    const shadow = cell * SHADOW;
    this.motion.place(index, now, cell);
    const { placed } = this.motion;
    const onBoard = placed.y > -cell / 2;
    const triangle = content.kind === 'triangle';
    this.bodies[index]
      ?.setTexture(this.cellTexture(index, content, greyed, now))
      .setPosition(placed.x, placed.y)
      .setScale(placed.sx, placed.sy)
      .setVisible(onBoard);
    this.shadows[index]
      ?.setTexture(triangle ? TRIANGLE_SHADOW_KEY : squareShadowKey('none'))
      .setPosition(placed.x + shadow, placed.y + shadow)
      .setScale(placed.sx, placed.sy)
      .setVisible(onBoard);
  }

  /** The texture for a cell, always drawn loose: clearing stripes, grey once a topped-out stack reaches its row, or its colour. */
  private cellTexture(index: number, content: Cell, greyed: boolean, now: number): string {
    const triangle = content.kind === 'triangle';
    if (this.clearingNow[index] === 1) return triangle ? CLEARING_TRIANGLE_KEY : CLEARING_SQUARE_KEY;
    const rowsUp = ROWS - 1 - Math.floor(index / COLS);
    const greyEvery = this.options.reducedMotion ? 0 : GREY_MS_PER_ROW;
    const grey = greyed && now >= this.greyStart + rowsUp * greyEvery;
    return triangle ? triangleKey(content.colour, grey) : squareKey(content.colour, 'none', grey);
  }

  /** Draws the pair in play gliding toward its cells, its lagging shadow, and its ghost. */
  private drawPair(pf: Playfield, now: number): void {
    const active = pf.phase === 'falling' ? pf.active : null;
    for (let i = 0; i < 2; i++) {
      this.ghosts[i]?.setVisible(false);
      this.pairShadows[i]?.setVisible(false);
      this.pairBodies[i]?.setVisible(false);
    }
    this.lastLanding = null;
    if (!active) return;
    const { placement, colours } = active;
    const snap = pf.pieceIndex !== this.lastPieceIndex || this.options.reducedMotion;
    this.lastPieceIndex = pf.pieceIndex;
    const landing = this.landingRow(pf, placement);
    this.landingSpot.col = placement.col;
    this.landingSpot.row = landing;
    this.landingSpot.orientation = placement.orientation;
    this.lastLanding = this.landingSpot;
    for (let i = 0; i < 2; i++) {
      const half = this.halves[i] as Half;
      const colour = i === 0 ? colours.a : colours.b;
      const link = PAIR_LINKS[placement.orientation][i] as Link;
      halfCell(placement, i, placement.row);
      this.glide(half, halfAt.col, halfAt.row, now, snap);
      if (this.options.ghost && landing !== placement.row) this.drawGhost(i, colour, placement, landing);
      this.drawHalf(i, half, colour, link);
    }
  }

  private drawGhost(i: number, colour: Colour, placement: Placement, landing: number): void {
    const { cell } = this.rect;
    halfCell(placement, i, landing);
    this.ghosts[i]
      ?.setTexture(ghostKey(colour))
      .setPosition((halfAt.col + 0.5) * cell, (halfAt.row + 0.5) * cell)
      .setVisible(true);
  }

  /** Draws one half at its glide position, with its shadow where the half was last frame. */
  private drawHalf(i: number, half: Half, colour: Colour, link: Link): void {
    const { cell } = this.rect;
    const shadow = cell * SHADOW;
    this.pairShadows[i]
      ?.setTexture(squareShadowKey(link))
      .setPosition((half.lastCol + 0.5) * cell + shadow, (half.lastRow + 0.5) * cell + shadow)
      .setVisible(true);
    this.pairBodies[i]
      ?.setTexture(squareKey(colour, link, false))
      .setPosition((half.col + 0.5) * cell, (half.row + 0.5) * cell)
      .setVisible(true);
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

  /** Shows the chain callout while a chain of two or more resolves, beside its cleared line. */
  private showCallout(pf: Playfield): void {
    const resolving = pf.phase === 'clearing' || pf.phase === 'settling';
    if (!resolving || pf.chain < 2) {
      this.fx.hideCallout();
      return;
    }
    let row = ROWS - 1;
    for (const pos of pf.clearing) row = Math.min(row, pos.row);
    this.fx.showCallout(pf.chain, row, this.rowIsEmpty);
  }

  private isRowEmpty(row: number): boolean {
    const grid = this.current?.grid;
    if (!grid) return true;
    for (let col = 0; col < COLS; col++) if (grid[row * COLS + col]) return false;
    return true;
  }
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
