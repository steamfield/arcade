/**
 * The 90s shapes around the board: placed from the layout (the mocks' positions scaled to the
 * canvas), drifting slowly, and reacting to clears and chains. Everything sits behind the board.
 * Motion is visual only: `update` takes real time, and without it the picture is the static pose.
 */
import type Phaser from 'phaser';
import type { GameEvent } from '../../logic/events.ts';
import type { Colour } from '../../logic/types.ts';
import type { Layout, Rect } from '../layout.ts';
import {
  drawCheckerStrip,
  drawDisc,
  drawDotPatch,
  drawSmall,
  drawSprinklePanel,
  drawStripedDisc,
  drawTriangle,
  hasHudPanel,
  SMALL_CENTRE,
  SMALL_REACH,
  type SmallKind,
} from './kit-shapes.ts';
import type { Palette } from './palette.ts';

/** How the kit is set up. */
export interface KitOptions {
  palette: Palette;
  /** Skip all motion. */
  reducedMotion: boolean;
}

type Graphics = Phaser.GameObjects.Graphics;

/** One drawn shape and the motion state it carries. */
interface KitShape {
  graphics: Graphics;
  baseX: number;
  baseY: number;
  baseRotation: number;
  /** Where in the drift cycle this shape starts, so they do not move together. */
  phase: number;
  /** Small shapes hop, spin and change colour; large ones only drift. */
  small: boolean;
  kind: SmallKind;
  colour: number;
  hopMs: number;
  spinMs: number;
}

const KIT_DEPTH = -100;
const BURST_DEPTH = -90;
const DRIFT_PERIOD_MS = 7000;
const DRIFT_PIXELS = 3;
const HOP_MS = 420;
const HOP_PIXELS = 14;
const SPIN_MS = 600;
const BURST_MS = 1100;
const BURST_COUNT = 18;
const BURST_KINDS: readonly SmallKind[] = ['zigzag', 'squiggle', 'pill', 'dot', 'ring', 'zigzag'];
const GOLDEN_ANGLE = 2.399963;
const GAME_ORDER = ['p', 'y', 'v'] as const;

/** A small shape as the mock places it: SVG origin, rotation in degrees, scale and colour. */
interface SmallSpec {
  kind: SmallKind;
  x: number;
  y: number;
  rotation: number;
  scale: number;
  tone: Colour | 'mint' | 'paper';
}

/** A large shape: where its origin goes in mock units and how to draw it in the three game colours. */
interface LargeSpec {
  x: number;
  y: number;
  rotation: number;
  draw: (g: Graphics, palette: Palette, game: readonly number[]) => void;
}

/** One mock frame: its size, where its board sat and the small shapes around it. */
interface Mock {
  width: number;
  height: number;
  boardLeft: number;
  boardRight: number;
  small: readonly SmallSpec[];
}

const small = (
  kind: SmallKind,
  x: number,
  y: number,
  rotation: number,
  scale: number,
  tone: SmallSpec['tone'],
): SmallSpec => ({
  kind,
  x,
  y,
  rotation,
  scale,
  tone,
});

const PHONE: Mock = {
  width: 390,
  height: 844,
  boardLeft: 51,
  boardRight: 339,
  small: [
    small('bolt', 8, 104, -12, 0.8, 'y'),
    small('squiggle', 176, 800, -8, 0.5, 'p'),
    small('zigzag', 32, 190, 90, 1, 'p'),
    small('dot', 24, 300, 0, 0.9, 'y'),
    small('pill', 10, 400, -50, 1, 'mint'),
    small('dot', 22, 520, 0, 0.6, 'paper'),
    small('zigzag', 34, 590, 80, 1, 'v'),
    small('pill', 356, 230, 60, 1, 'p'),
    small('dot', 366, 350, 0, 0.7, 'mint'),
    small('zigzag', 376, 430, 100, 1, 'y'),
    small('dot', 368, 560, 0, 1, 'p'),
    small('pill', 354, 640, -40, 1, 'y'),
  ],
};

const DESKTOP: Mock = {
  width: 1440,
  height: 900,
  boardLeft: 528,
  boardRight: 912,
  small: [
    small('zigzag', 380, 120, -12, 2, 'y'),
    small('pill', 96, 420, -40, 2, 'mint'),
    small('dot', 420, 300, 0, 1.6, 'y'),
    small('dot', 60, 720, 0, 2.2, 'v'),
    small('bolt', 1385, 470, 14, 2, 'y'),
    small('squiggle', 300, 250, 8, 2, 'p'),
    small('ring', 40, 520, -30, 1.6, 'mint'),
    small('zigzag', 1000, 800, 8, 2, 'v'),
    small('dot', 1390, 640, 0, 1.4, 'paper'),
    small('pill', 330, 820, 20, 2, 'y'),
  ],
};

const noRotation = 0;
const dotPatchTurn = (24 * Math.PI) / 180;

/** Large shapes by layout and tier parity; `game` is the three game colours, shifted per tier. */
const LARGE_SHAPES: Record<'phone' | 'desktop', readonly [readonly LargeSpec[], readonly LargeSpec[]]> = {
  phone: [
    [{ x: 388, y: 4, rotation: noRotation, draw: (g, p) => drawStripedDisc(g, p.ink, 48, 12, 5) }],
    [{ x: 388, y: 4, rotation: noRotation, draw: (g, _p, c) => drawStripedDisc(g, c[0] ?? 0, 48, 12, 5) }],
  ],
  desktop: [
    [
      {
        x: -80,
        y: 900,
        rotation: noRotation,
        draw: (g, p, c) =>
          drawTriangle(
            g,
            p,
            c[0] ?? 0,
            [
              [0, 0],
              [330, -570],
              [550, 0],
            ],
            12,
          ),
      },
      {
        x: 1040,
        y: 900,
        rotation: noRotation,
        draw: (g, p, c) =>
          drawTriangle(
            g,
            p,
            c[1] ?? 0,
            [
              [460, -140],
              [0, 0],
              [460, -470],
            ],
            12,
          ),
      },
      { x: 150, y: 150, rotation: noRotation, draw: (g, p) => drawStripedDisc(g, p.ink, 118, 12, 5) },
      { x: 1390, y: 190, rotation: noRotation, draw: (g, p, c) => drawDisc(g, p, c[2] ?? 0, 104, 10) },
      { x: 1440, y: 250, rotation: noRotation, draw: (g, _p, c) => drawStripedDisc(g, c[0] ?? 0, 96, 14, 6) },
      { x: 1178, y: 700, rotation: dotPatchTurn, draw: (g, p, c) => drawDotPatch(g, p, c[1] ?? 0, 96, 216) },
    ],
    [
      { x: 110, y: 930, rotation: noRotation, draw: (g, p, c) => drawDisc(g, p, c[2] ?? 0, 230, 12) },
      { x: 1400, y: 900, rotation: noRotation, draw: (g, p, c) => drawDisc(g, p, c[0] ?? 0, 200, 12) },
      { x: 150, y: 150, rotation: noRotation, draw: (g, _p, c) => drawStripedDisc(g, c[1] ?? 0, 118, 12, 5) },
      { x: 1390, y: 190, rotation: noRotation, draw: (g, p, c) => drawDisc(g, p, c[0] ?? 0, 104, 10) },
      { x: 1440, y: 250, rotation: noRotation, draw: (g, p) => drawStripedDisc(g, p.ink, 96, 14, 6) },
      { x: 1178, y: 700, rotation: dotPatchTurn, draw: (g, p, c) => drawDotPatch(g, p, c[2] ?? 0, 96, 216) },
    ],
  ],
};

/** Levels per ground colour and large-shape set. */
const LEVELS_PER_TIER = 5;
const GROUND_TIERS = 3;

/** Which five-level stretch a level belongs to, from 0. */
function kitTier(level: number): number {
  return Math.floor(Math.max(0, level - 1) / LEVELS_PER_TIER);
}

/** Sky blue first, then mint, then a pale sky: all light enough for pink, yellow, violet and ink. */
function groundColour(palette: Palette, tier: number): number {
  const grounds = [palette.sky, palette.mint, blend(palette.sky, palette.paper, 0.5)];
  return grounds[tier % GROUND_TIERS] ?? palette.sky;
}

function blend(from: number, to: number, share: number): number {
  const channel = (shift: number): number =>
    Math.round(((from >> shift) & 0xff) * (1 - share) + ((to >> shift) & 0xff) * share);
  return (channel(16) << 16) | (channel(8) << 8) | channel(0);
}

/**
 * Where a mock point lands on the canvas. Left-hand points keep their distance from the left edge
 * and right-hand points from the right edge, but never come closer to the board than in the mock.
 */
function place(mock: Mock, x: number, y: number, layout: Layout, unit: number): { x: number; y: number } {
  const board = layout.boards[0] ?? { x: 0, width: 0 };
  const { width, height } = layout.viewport;
  const fromEdge = x < mock.width / 2 ? x * unit : width - (mock.width - x) * unit;
  const fromBoard =
    x < mock.width / 2 ? board.x + (x - mock.boardLeft) * unit : board.x + board.width + (x - mock.boardRight) * unit;
  return {
    x: x < mock.width / 2 ? Math.min(fromEdge, fromBoard) : Math.max(fromEdge, fromBoard),
    y: y < mock.height / 2 ? y * unit : height - (mock.height - y) * unit,
  };
}

const radians = (degrees: number): number => (degrees * Math.PI) / 180;

/** The background kit for one scene. */
export class KitView {
  private readonly scene: Phaser.Scene;
  private readonly options: KitOptions;
  private readonly background: Graphics[] = [];
  private shapes: KitShape[] = [];
  private burst: KitShape[] = [];
  private current: Layout | null = null;
  private unit = 1;
  private driftMs = 0;
  private burstMs = BURST_MS;
  private chainCursor = 0;

  constructor(scene: Phaser.Scene, options: KitOptions) {
    this.scene = scene;
    this.options = options;
  }

  /** Places the kit around the boards. `level` picks the ground colour and large shapes. */
  layout(layout: Layout, level: number): void {
    this.clear();
    this.current = layout;
    const mock = layout.portrait ? PHONE : DESKTOP;
    this.unit = layout.portrait ? layout.viewport.pixelRatio : (layout.boards[0]?.cell ?? 48) / 48;
    const tier = kitTier(level);
    this.drawGround(layout, tier);
    for (const large of LARGE_SHAPES[layout.portrait ? 'phone' : 'desktop'][tier % 2 === 0 ? 0 : 1]) {
      const graphics = this.newGraphics(KIT_DEPTH).setScale(this.unit);
      large.draw(graphics, this.options.palette, rotateGame(this.options.palette, tier));
      this.addShape(graphics, place(mock, large.x, large.y, layout, this.unit), large.rotation, 'dot', false);
    }
    if (hasHudPanel(layout)) this.drawPanel(layout);
    for (const spec of mock.small) this.addSmall(spec, mock, layout);
    this.drawChecker(layout);
    this.addBurst(layout);
    this.poseAll();
  }

  /** Feeds the events drained since the last frame. */
  onEvents(events: readonly GameEvent[]): void {
    if (this.options.reducedMotion || !this.current) return;
    for (const event of events) {
      if (event.type === 'line.cleared') this.hopNearest(event.seat, event.cells);
      else if (event.type === 'chain.step') this.spinNext();
      else if (event.type === 'playfield.cleared') this.startBurst();
    }
  }

  /** Advances idle motion by real time. */
  update(deltaMs: number): void {
    if (this.options.reducedMotion || !this.current) return;
    this.driftMs += deltaMs;
    for (const shape of this.shapes) {
      shape.hopMs += deltaMs;
      shape.spinMs += deltaMs;
    }
    this.poseAll();
    this.poseBurst(deltaMs);
  }

  /** Removes everything the kit created. */
  destroy(): void {
    this.clear();
    this.current = null;
  }

  private clear(): void {
    for (const graphics of this.background) graphics.destroy();
    for (const shape of [...this.shapes, ...this.burst]) shape.graphics.destroy();
    this.background.length = 0;
    this.shapes = [];
    this.burst = [];
  }

  private newGraphics(depth: number): Graphics {
    return this.scene.add.graphics().setDepth(depth);
  }

  private drawGround(layout: Layout, tier: number): void {
    const ground = this.newGraphics(KIT_DEPTH - 1);
    const { width, height } = layout.viewport;
    ground.fillStyle(groundColour(this.options.palette, tier)).fillRect(0, 0, width, height);
    this.background.push(ground);
  }

  private drawChecker(layout: Layout): void {
    const { width, height } = layout.viewport;
    const rows = layout.portrait ? 1 : 2;
    const square = 12 * this.unit;
    const strip = this.newGraphics(KIT_DEPTH);
    drawCheckerStrip(strip, this.options.palette, height - rows * square, width, square, rows);
    this.background.push(strip);
  }

  /** The sprinkle card behind the next-pair slot and the numbers, a little larger than both. */
  private drawPanel(layout: Layout): void {
    const hud = layout.huds[0];
    const next = layout.nexts[0];
    const board = layout.boards[0];
    if (!hud || !next || !board) return;
    const pad = board.cell * 0.5;
    const left = Math.min(hud.x, next.x) - pad;
    const top = Math.min(hud.y, next.y) - pad;
    const right = Math.max(hud.x + hud.width, next.x + next.width) + pad;
    const bottom = Math.max(hud.y + hud.height, next.y + next.height) + pad;
    const graphics = this.newGraphics(KIT_DEPTH + 1);
    drawSprinklePanel(graphics, this.options.palette, (right - left) / this.unit, (bottom - top) / this.unit);
    graphics.setScale(this.unit).setRotation(radians(2));
    graphics.setPosition((left + right) / 2, (top + bottom) / 2);
    this.background.push(graphics);
  }

  private addSmall(spec: SmallSpec, mock: Mock, layout: Layout): void {
    const { palette } = this.options;
    const centre = SMALL_CENTRE[spec.kind];
    const turn = radians(spec.rotation);
    const dx = (centre.x * Math.cos(turn) - centre.y * Math.sin(turn)) * spec.scale;
    const dy = (centre.x * Math.sin(turn) + centre.y * Math.cos(turn)) * spec.scale;
    const origin = place(mock, spec.x, spec.y, layout, this.unit);
    const at = { x: origin.x + dx * this.unit, y: origin.y + dy * this.unit };
    const reach = SMALL_REACH[spec.kind] * spec.scale * this.unit;
    if (this.nearReservedArea(at, reach, layout)) return;
    const colour =
      spec.tone === 'mint' ? palette.mint : spec.tone === 'paper' ? palette.paper : palette.game[spec.tone];
    const graphics = this.newGraphics(KIT_DEPTH + 2).setScale(spec.scale * this.unit);
    drawSmall[spec.kind](graphics, palette, colour);
    this.addShape(graphics, at, turn, spec.kind, true, colour);
  }

  private addShape(
    graphics: Graphics,
    at: { x: number; y: number },
    rotation: number,
    kind: SmallKind,
    small: boolean,
    colour = 0,
  ): void {
    this.shapes.push({
      graphics,
      baseX: at.x,
      baseY: at.y,
      baseRotation: rotation,
      phase: this.shapes.length * 1.7,
      small,
      kind,
      colour,
      hopMs: HOP_MS,
      spinMs: SPIN_MS,
    });
  }

  /** True when a shape of this reach would touch a board, a HUD slot or a next-pair slot. */
  private nearReservedArea(at: { x: number; y: number }, reach: number, layout: Layout): boolean {
    const reserved: Rect[] = [...layout.boards, ...layout.huds, ...layout.nexts];
    return reserved.some((rect) => {
      const dx = Math.max(rect.x - at.x, 0, at.x - (rect.x + rect.width));
      const dy = Math.max(rect.y - at.y, 0, at.y - (rect.y + rect.height));
      return Math.hypot(dx, dy) < reach;
    });
  }

  private poseAll(): void {
    const phase = (this.driftMs / DRIFT_PERIOD_MS) * Math.PI * 2;
    const drift = DRIFT_PIXELS * this.unit;
    for (const shape of this.shapes) {
      const hop = shape.hopMs < HOP_MS ? Math.sin((shape.hopMs / HOP_MS) * Math.PI) * HOP_PIXELS * this.unit : 0;
      const spin = shape.spinMs < SPIN_MS ? easeOut(shape.spinMs / SPIN_MS) * Math.PI * 2 : 0;
      shape.graphics.setPosition(
        shape.baseX + Math.sin(phase + shape.phase) * drift,
        shape.baseY + Math.cos(phase + shape.phase) * drift - hop,
      );
      shape.graphics.setRotation(shape.baseRotation + spin);
    }
  }

  private hopNearest(seat: number, cells: readonly { col: number; row: number }[]): void {
    const board = this.current?.boards[seat];
    if (!board || cells.length === 0) return;
    const x = board.x + (cells.reduce((sum, cell) => sum + cell.col, 0) / cells.length + 0.5) * board.cell;
    const y = board.y + (cells.reduce((sum, cell) => sum + cell.row, 0) / cells.length + 0.5) * board.cell;
    const byDistance = this.shapes
      .filter((shape) => shape.small)
      .sort((a, b) => Math.hypot(a.baseX - x, a.baseY - y) - Math.hypot(b.baseX - x, b.baseY - y));
    for (const shape of byDistance.slice(0, 2)) shape.hopMs = 0;
  }

  /** Spins the next small shape in turn and gives it the next game colour. */
  private spinNext(): void {
    const small = this.shapes.filter((shape) => shape.small);
    const shape = small[this.chainCursor % Math.max(1, small.length)];
    this.chainCursor += 1;
    if (!shape) return;
    const { palette } = this.options;
    const colours = GAME_ORDER.map((key) => palette.game[key]);
    shape.colour = colours[(colours.indexOf(shape.colour) + 1) % colours.length] ?? colours[0] ?? shape.colour;
    drawSmall[shape.kind](shape.graphics, palette, shape.colour);
    shape.spinMs = 0;
  }

  private addBurst(layout: Layout): void {
    const { palette } = this.options;
    for (let index = 0; index < BURST_COUNT; index++) {
      const kind = BURST_KINDS[index % BURST_KINDS.length] ?? 'dot';
      const colour = palette.game[GAME_ORDER[index % GAME_ORDER.length] ?? 'p'];
      const graphics = this.newGraphics(BURST_DEPTH).setVisible(false);
      drawSmall[kind](graphics, palette, colour);
      this.burst.push({
        graphics,
        baseX: layout.viewport.width / 2,
        baseY: layout.viewport.height / 2,
        baseRotation: 0,
        phase: index * GOLDEN_ANGLE,
        small: false,
        kind,
        colour,
        hopMs: 0,
        spinMs: 0,
      });
    }
  }

  private startBurst(): void {
    this.burstMs = 0;
    for (const shape of this.burst) shape.graphics.setVisible(true);
  }

  /** Flies each burst shape outward from the screen centre, shrinking as it goes. */
  private poseBurst(deltaMs: number): void {
    if (this.burstMs >= BURST_MS || !this.current) return;
    this.burstMs += deltaMs;
    const progress = Math.min(1, this.burstMs / BURST_MS);
    const { width, height } = this.current.viewport;
    const reach = Math.hypot(width, height) / 2;
    this.burst.forEach((shape, index) => {
      const distance = reach * easeOut(progress) * (0.55 + 0.15 * (index % 4));
      shape.graphics.setPosition(
        shape.baseX + Math.cos(shape.phase) * distance,
        shape.baseY + Math.sin(shape.phase) * distance,
      );
      shape.graphics.setScale(this.unit * 2 * (1 - progress));
      shape.graphics.setRotation(progress * Math.PI * 4 + index);
      shape.graphics.setVisible(progress < 1);
    });
  }
}

function easeOut(progress: number): number {
  return 1 - (1 - progress) ** 3;
}

/** The three game colours, shifted along by `tier` so each ground has a different large-shape palette. */
function rotateGame(palette: Palette, tier: number): number[] {
  const colours = GAME_ORDER.map((key) => palette.game[key]);
  return colours.map((_, index) => colours[(index + tier) % colours.length] ?? 0);
}
