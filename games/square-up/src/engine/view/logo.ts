/**
 * The Square Up logo for the title screen: "square" over "up" in the pop style (pink over yellow),
 * tilted a few degrees, with a pink square sticker at the lettering's top-right corner and a yellow
 * triangle at the bottom-left. It draws straight on the ground and is sized from the rectangle it
 * is given.
 */
import type Phaser from 'phaser';
import type { Rect } from '../layout.ts';
import { drawTriangle } from './kit-shapes.ts';
import type { Palette } from './palette.ts';
import { popStyle } from './pop-text.ts';

const DEPTH = 24;
const TILT = (-4 * Math.PI) / 180;
/** The share of the rectangle's width the word "square" fills; the corner shapes use the rest. */
const WORD_SHARE = 0.88;
const MEASURE_PX = 100;
const LINE_STEP = 0.95;
const SHAPE_SIZE = 0.6;

export class Logo {
  private readonly scene: Phaser.Scene;
  private readonly palette: Palette;
  private readonly root: Phaser.GameObjects.Container;
  private placedAt = '';

  constructor(scene: Phaser.Scene, palette: Palette) {
    this.scene = scene;
    this.palette = palette;
    this.root = scene.add.container(0, 0).setDepth(DEPTH).setVisible(false);
  }

  /** Shows the logo centred in `area`, or hides it with null. Cheap to call every frame. */
  place(area: Rect | null): void {
    this.root.setVisible(area !== null);
    if (!area) return;
    const signature = `${area.x},${area.y},${area.width},${area.height}`;
    if (signature === this.placedAt) return;
    this.placedAt = signature;
    this.root.removeAll(true);
    const { palette, scene } = this;
    const probe = scene.add.text(0, 0, 'square', popStyle(palette, MEASURE_PX, palette.game.p));
    const size = (MEASURE_PX * area.width * WORD_SHARE) / probe.width;
    probe.destroy();
    const step = size * LINE_STEP;
    const square = scene.add.text(0, -step / 2, 'square', popStyle(palette, size, palette.game.p)).setOrigin(0.5);
    const up = scene.add.text(0, step / 2, 'up', popStyle(palette, size, palette.game.y)).setOrigin(0.5);
    const half = square.width / 2;
    const corner = SHAPE_SIZE * size;
    const pinkSquare = this.drawSquare(half - corner * 0.25, -step / 2 - size * 0.42, corner, size);
    const triangle = scene.add.graphics();
    const reach = corner / 2;
    drawTriangle(
      triangle,
      palette,
      palette.game.y,
      [
        [-reach, reach],
        [reach, reach],
        [0, -reach],
      ],
      size * 0.06,
    );
    triangle.setPosition(-half + corner * 0.1, step / 2 + size * 0.38).setRotation(-0.2);
    this.root.add([square, up, pinkSquare, triangle]);
    this.root.setRotation(TILT).setPosition(area.x + area.width / 2, area.y + area.height / 2);
  }

  /** A pink square with a hard shadow, centred on (x, y) and turned a little. */
  private drawSquare(x: number, y: number, side: number, size: number): Phaser.GameObjects.Graphics {
    const { palette } = this;
    const shadow = size * 0.06;
    const g = this.scene.add.graphics();
    g.fillStyle(palette.ink).fillRect(-side / 2 + shadow, -side / 2 + shadow, side, side);
    g.fillStyle(palette.game.p).fillRect(-side / 2, -side / 2, side, side);
    g.lineStyle(Math.max(2, size * 0.05), palette.ink).strokeRect(-side / 2, -side / 2, side, side);
    return g.setPosition(x, y).setRotation(0.2);
  }

  destroy(): void {
    this.root.destroy();
  }
}
