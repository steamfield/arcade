/**
 * The 90s shapes around the board: placed from the layout (the mocks' positions scaled to the
 * canvas), drifting slowly, and reacting to clears and chains. Everything sits behind the board.
 * Motion is visual only: `update` takes real time, and without it the picture is the static pose.
 */
import type Phaser from 'phaser';
import type { GameEvent } from '../../logic/events.ts';
import type { Layout, Rect } from '../layout.ts';
import {
  DESKTOP,
  groundColour,
  kitTier,
  LARGE_SHAPES,
  type Mock,
  PHONE,
  place,
  radians,
  rotateGame,
  type SmallSpec,
} from './kit-layout.ts';
import {
  drawCheckerStrip,
  drawSmall,
  drawSprinklePanel,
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
  /** Draw the sprinkle card behind a landscape HUD; menus turn it off because nothing sits on it. Default true. */
  hudPanel?: boolean;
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
/** The sprinkle panel's size and where its top left sits relative to the stats card's, in mock units. */
const PANEL_SIZE = { width: 250, height: 420 };
const PANEL_OFFSET = { x: -8, y: -136 };
const GAME_ORDER = ['p', 'y', 'v'] as const;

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
    if (this.options.hudPanel !== false && hasHudPanel(layout)) this.drawPanel(layout);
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

  /** The sprinkle card behind the cards, 250 by 420 mock units, up and left of the stats card. */
  private drawPanel(layout: Layout): void {
    const hud = layout.huds[0];
    if (!hud) return;
    const graphics = this.newGraphics(KIT_DEPTH + 1);
    drawSprinklePanel(graphics, this.options.palette, PANEL_SIZE.width, PANEL_SIZE.height);
    graphics.setScale(this.unit).setRotation(radians(2));
    graphics.setPosition(
      hud.x + (PANEL_OFFSET.x + PANEL_SIZE.width / 2) * this.unit,
      hud.y + (PANEL_OFFSET.y + PANEL_SIZE.height / 2) * this.unit,
    );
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
