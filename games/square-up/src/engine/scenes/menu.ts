/**
 * The menu screen: the background kit with the runtime's panel over it (title, difficulty,
 * settings), and on the title panel the Square Up logo in the space the panel reserves for it.
 */
import Phaser from 'phaser';
import { computeLayout, type Rect, type Viewport } from '../layout.ts';
import type { Runtime } from '../runtime.ts';
import { drawTriangle } from '../view/kit-shapes.ts';
import { KitView } from '../view/kit-view.ts';
import { type Palette, paletteFor } from '../view/palette.ts';
import { PanelView } from '../view/panel-view.ts';
import { popStyle } from '../view/pop-text.ts';

const LOGO_DEPTH = 24;
const WORD_PX = 46;
const LINE_STEP = 52;
const SHAPE_SIZE = 40;
const SHAPE_GAP = 16;
const SHAPE_SHADOW = 4;

/** "square" over "up" with a pink square and a yellow triangle beside it, fitted into a rectangle. */
class Logo {
  private readonly root: Phaser.GameObjects.Container;
  private readonly palette: Palette;
  private placedAt = '';

  constructor(scene: Phaser.Scene, palette: Palette) {
    this.palette = palette;
    this.root = scene.add.container(0, 0).setDepth(LOGO_DEPTH).setVisible(false);
  }

  /** Shows the logo centred in `area`, or hides it with null. Cheap to call every frame. */
  place(scene: Phaser.Scene, area: Rect | null, unit: number): void {
    this.root.setVisible(area !== null);
    if (!area) return;
    const signature = `${area.x},${area.y},${area.width},${area.height},${unit}`;
    if (signature === this.placedAt) return;
    this.placedAt = signature;
    const { palette } = this;
    this.root.removeAll(true);
    const size = WORD_PX * unit;
    const step = (LINE_STEP / 2) * unit;
    const square = scene.add.text(0, -step, 'square', popStyle(palette, size, palette.game.p)).setOrigin(0.5);
    const up = scene.add.text(0, step, 'up', popStyle(palette, size, palette.game.v)).setOrigin(0.5);
    const shape = SHAPE_SIZE * unit;
    const shapeX = square.width / 2 + SHAPE_GAP * unit;
    const shapes = scene.add.graphics();
    this.drawSquare(shapes, shapeX, -shape - 4 * unit, shape, unit);
    const triangle = scene.add.graphics();
    const base = 6 * unit + shape;
    drawTriangle(
      triangle,
      palette,
      palette.game.y,
      [
        [shapeX, base],
        [shapeX + shape, base],
        [shapeX + shape / 2, 6 * unit],
      ],
      SHAPE_SHADOW * unit,
    );
    this.root.add([square, up, shapes, triangle]);
    const fit = Math.min(1, area.width / (shapeX + shape + square.width / 2), area.height / (LINE_STEP * unit + size));
    // The words centre on x = 0 and the shapes hang off their right, so shift left to centre the whole.
    const reach = (shapeX + shape - square.width / 2) / 2;
    this.root.setScale(fit).setPosition(area.x + area.width / 2 - reach * fit, area.y + area.height / 2);
  }

  private drawSquare(g: Phaser.GameObjects.Graphics, x: number, y: number, size: number, unit: number): void {
    const { palette } = this;
    g.fillStyle(palette.ink).fillRect(x + SHAPE_SHADOW * unit, y + SHAPE_SHADOW * unit, size, size);
    g.fillStyle(palette.game.p).fillRect(x, y, size, size);
    g.lineStyle(3 * unit, palette.ink).strokeRect(x, y, size, size);
  }

  destroy(): void {
    this.root.destroy();
  }
}

export class MenuScene extends Phaser.Scene {
  private readonly rt: Runtime;
  private readonly viewport: () => Viewport;
  private kit: KitView | null = null;
  private panelView: PanelView | null = null;
  private logo: Logo | null = null;
  private laidOut: { width: number; height: number } | null = null;

  constructor(rt: Runtime, viewport: () => Viewport) {
    super('menu');
    this.rt = rt;
    this.viewport = viewport;
  }

  create() {
    const { settings } = this.rt;
    const palette = paletteFor(settings.highContrast);
    const reducedMotion = settings.reducedMotion || window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    this.cameras.main.setBackgroundColor(palette.sky);
    this.kit = new KitView(this, { palette, reducedMotion });
    this.panelView = new PanelView(this, { palette, reducedMotion, onPress: (index) => this.rt.press(index) });
    this.logo = new Logo(this, palette);
    this.laidOut = null;
    this.relayout();
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => this.teardown());
    this.rt.entered('menu');
  }

  override update(_time: number, deltaMs: number) {
    this.relayout();
    this.kit?.update(deltaMs);
    this.panelView?.show(this.rt.panel);
    const title = this.rt.panel?.id === 'title';
    this.logo?.place(this, title ? (this.panelView?.headerArea ?? null) : null, this.viewport().pixelRatio);
  }

  /** Lays the kit and panel out again when the canvas size changed. */
  private relayout(): void {
    const viewport = this.viewport();
    const last = this.laidOut;
    if (last?.width === viewport.width && last.height === viewport.height) return;
    const layout = computeLayout(viewport, 1);
    this.kit?.layout(layout, 0);
    this.panelView?.layout(layout, 'screen');
    this.laidOut = { width: viewport.width, height: viewport.height };
  }

  private teardown(): void {
    this.kit?.destroy();
    this.panelView?.destroy();
    this.logo?.destroy();
    this.kit = null;
    this.panelView = null;
    this.logo = null;
  }
}
