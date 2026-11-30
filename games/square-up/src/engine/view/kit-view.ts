/**
 * The 90s shapes around the board: placed from the layout (the mocks' positions scaled to the
 * canvas) and painted once per layout onto one canvas texture shown as a single image, since a
 * Graphics object is rebuilt into triangles and uploaded every frame it is on screen. The kit holds
 * still; only a full clear's burst moves, from real time in `update`, and never under reduced motion.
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

/** One shape of a full clear's burst. */
interface BurstShape {
  graphics: Graphics;
  /** Its direction from the screen centre. */
  phase: number;
}

const KIT_DEPTH = -100;
const BURST_DEPTH = -90;
const BURST_MS = 1100;
const BURST_COUNT = 18;
const BURST_KINDS: readonly SmallKind[] = ['zigzag', 'squiggle', 'pill', 'dot', 'ring', 'zigzag'];
const GOLDEN_ANGLE = 2.399963;
/** The sprinkle panel's size and where its top left sits relative to the stats card's, in mock units. */
const PANEL_SIZE = { width: 250, height: 420 };
const PANEL_OFFSET = { x: -8, y: -136 };
const GAME_ORDER = ['p', 'y', 'v'] as const;
let textureSerial = 0;

/** The background kit for one scene. */
export class KitView {
  private readonly scene: Phaser.Scene;
  private readonly options: KitOptions;
  private texture: Phaser.Textures.CanvasTexture | null = null;
  private image: Phaser.GameObjects.Image | null = null;
  /** Paints one drawing at a time onto the kit's canvas; never on the display list. */
  private brush: Graphics | null = null;
  private burst: BurstShape[] = [];
  private current: Layout | null = null;
  private unit = 1;
  private burstMs = BURST_MS;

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
    const { width, height } = layout.viewport;
    const key = `su-kit-${textureSerial++}`;
    const texture = this.scene.textures.createCanvas(key, width, height);
    if (!texture) throw new Error(`KitView: the texture manager refused the kit canvas ${key}`);
    this.texture = texture;
    this.brush = this.scene.make.graphics({}, false);
    // Painted in the order the kit is layered: ground, large shapes, checker strip, panel, small shapes.
    this.paint(0, 0, 0, 1, (g) => g.fillStyle(groundColour(this.options.palette, tier)).fillRect(0, 0, width, height));
    for (const large of LARGE_SHAPES[layout.portrait ? 'phone' : 'desktop'][tier % 2 === 0 ? 0 : 1]) {
      const at = place(mock, large.x, large.y, layout, this.unit);
      this.paint(at.x, at.y, large.rotation, this.unit, (g) =>
        large.draw(g, this.options.palette, rotateGame(this.options.palette, tier)),
      );
    }
    this.paintChecker(layout);
    if (this.options.hudPanel !== false && hasHudPanel(layout)) this.paintPanel(layout);
    for (const spec of mock.small) this.paintSmall(spec, mock, layout);
    texture.refresh();
    this.image = this.scene.add.image(0, 0, texture).setOrigin(0).setDepth(KIT_DEPTH);
    this.addBurst(layout);
  }

  /** Feeds the events drained since the last frame. */
  onEvents(events: readonly GameEvent[]): void {
    if (this.options.reducedMotion || !this.current) return;
    if (events.some((event) => event.type === 'playfield.cleared')) this.startBurst();
  }

  /** Advances the burst by real time. */
  update(deltaMs: number): void {
    if (this.options.reducedMotion || !this.current) return;
    this.poseBurst(deltaMs);
  }

  /** Removes everything the kit created. */
  destroy(): void {
    this.clear();
    this.current = null;
  }

  private clear(): void {
    this.image?.destroy();
    this.brush?.destroy();
    if (this.texture) this.scene.textures.remove(this.texture);
    for (const shape of this.burst) shape.graphics.destroy();
    this.image = null;
    this.brush = null;
    this.texture = null;
    this.burst = [];
  }

  /** Draws `draw` onto the kit canvas with its origin at (x, y), turned and scaled. */
  private paint(x: number, y: number, rotation: number, scale: number, draw: (g: Graphics) => void): void {
    const { brush, texture } = this;
    if (!brush || !texture) return;
    brush.setPosition(x, y).setRotation(rotation).setScale(scale);
    draw(brush);
    brush.generateTexture(texture.getCanvas(), texture.width, texture.height);
  }

  private paintChecker(layout: Layout): void {
    const { width, height } = layout.viewport;
    const rows = layout.portrait ? 1 : 2;
    const square = 12 * this.unit;
    this.paint(0, 0, 0, 1, (g) =>
      drawCheckerStrip(g, this.options.palette, height - rows * square, width, square, rows),
    );
  }

  /** The sprinkle card behind the cards, 250 by 420 mock units, up and left of the stats card. */
  private paintPanel(layout: Layout): void {
    const hud = layout.huds[0];
    if (!hud) return;
    this.paint(
      hud.x + (PANEL_OFFSET.x + PANEL_SIZE.width / 2) * this.unit,
      hud.y + (PANEL_OFFSET.y + PANEL_SIZE.height / 2) * this.unit,
      radians(2),
      this.unit,
      (g) => drawSprinklePanel(g, this.options.palette, PANEL_SIZE.width, PANEL_SIZE.height),
    );
  }

  private paintSmall(spec: SmallSpec, mock: Mock, layout: Layout): void {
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
    this.paint(at.x, at.y, turn, spec.scale * this.unit, (g) => drawSmall[spec.kind](g, palette, colour));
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

  private addBurst(layout: Layout): void {
    const { palette } = this.options;
    for (let index = 0; index < BURST_COUNT; index++) {
      const kind = BURST_KINDS[index % BURST_KINDS.length] ?? 'dot';
      const colour = palette.game[GAME_ORDER[index % GAME_ORDER.length] ?? 'p'];
      const graphics = this.scene.add.graphics().setDepth(BURST_DEPTH).setVisible(false);
      graphics.setPosition(layout.viewport.width / 2, layout.viewport.height / 2);
      drawSmall[kind](graphics, palette, colour);
      this.burst.push({ graphics, phase: index * GOLDEN_ANGLE });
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
        width / 2 + Math.cos(shape.phase) * distance,
        height / 2 + Math.sin(shape.phase) * distance,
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
