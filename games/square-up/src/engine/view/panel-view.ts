/**
 * Draws a `Panel` as a sticker: an off-white card with an ink border and hard shadow holding the
 * title, stats and sticker-button items, the selected one filled yellow. One class serves every menu
 * and overlay. Text is rebuilt only when the panel's content changes; a cursor move only restyles
 * the items. Motion (drop-in, squash, hop, the new-best stamp) is skipped under reduced motion.
 */
import type Phaser from 'phaser';
import type { Layout, Rect } from '../layout.ts';
import type { Panel } from '../panels.ts';
import { drawSprinklePanel } from './kit-shapes.ts';
import { css, type Palette } from './palette.ts';
import { labelStyle, popStyle } from './pop-text.ts';

export interface PanelViewOptions {
  palette: Palette;
  reducedMotion: boolean;
  /** Called with an item's index when it is tapped or clicked. */
  onPress(index: number): void;
}

/** `screen` fills the canvas (menus), `overlay` covers the board (pause, results), `strip` sits under the HUD and never covers the board (tutorial). */
export type PanelMode = 'screen' | 'overlay' | 'strip';

type Container = Phaser.GameObjects.Container;
type Graphics = Phaser.GameObjects.Graphics;
type Text = Phaser.GameObjects.Text;

/** One drawn item: its sliding box, its face and where its box rests unselected. */
interface ItemView {
  box: Container;
  face: Graphics;
  /** The right-aligned value; pink on paper, ink on the yellow selection for contrast. */
  value: Text | null;
  rest: { x: number; y: number };
  size: { width: number; height: number };
}

const BACKING_DEPTH = 22;
const PANEL_DEPTH = 23;
/** Measurements in CSS pixels at unit 1; `unit` scales them to the canvas. */
const MAX_WIDTH = 440;
const SCREEN_MARGIN = 16;
const OVERLAY_MARGIN = 12;
const PAD = 20;
const TITLE_PX = 34;
const TITLE_BLOCK = 58;
const LOGO_BLOCK = 150;
const STAT_NUMBER_PX = 28;
const STAT_LABEL_PX = 13;
const STAT_ROW = 62;
const STAT_GAP = 12;
const ITEM_HEIGHT = 48;
const ITEM_HEIGHT_WITH_HINT = 58;
const ITEM_GAP = 10;
const ITEM_TEXT_PX = 18;
const HINT_PX = 12;
const ITEM_SHADOW = 4;
const NUDGE = 3;
const STICKER_SHADOW = 8;
const BORDER = 3;
const STRIP_SKIP_WIDTH = 92;
const TOUCH_INSET = 56;
const STAMP_RADIUS = 46;
const DROP_PX = 36;
const DROP_MS = 120;
const SQUASH_MS = 33;
const HOP_PX = 2;
const HOP_MS = 70;
const STAMP_MS = 180;

/** The region a panel may use, in canvas pixels. */
function areaFor(layout: Layout, mode: PanelMode, unit: number): Rect {
  const { width, height } = layout.viewport;
  const board = layout.boards[0];
  if (mode === 'overlay' && board) {
    const inset = OVERLAY_MARGIN * unit;
    return { x: board.x + inset, y: board.y + inset, width: board.width - 2 * inset, height: board.height - 2 * inset };
  }
  if (mode === 'strip' && board) {
    const left = layout.viewport.touch ? TOUCH_INSET * unit : SCREEN_MARGIN * unit;
    const margin = 6 * unit;
    const stripWidth = Math.min(width - left - SCREEN_MARGIN * unit, 640 * unit);
    return {
      x: (width - stripWidth + left - SCREEN_MARGIN * unit) / 2,
      y: margin,
      width: stripWidth,
      height: Math.max(0, board.y - 2 * margin),
    };
  }
  const margin = SCREEN_MARGIN * unit;
  return { x: margin, y: margin, width: width - 2 * margin, height: height - 2 * margin };
}

function itemHeight(panel: Panel): number {
  return panel.items.some((item) => item.hint) ? ITEM_HEIGHT_WITH_HINT : ITEM_HEIGHT;
}

function statColumns(panel: Panel): number {
  return Math.max(1, panel.stats.length <= 3 ? panel.stats.length : 2);
}

/** The sticker's height at unit 1. */
function contentHeight(panel: Panel): number {
  const header = panel.id === 'title' ? LOGO_BLOCK : TITLE_BLOCK;
  const statRows = Math.ceil(panel.stats.length / statColumns(panel));
  const stats = statRows > 0 ? statRows * STAT_ROW + STAT_GAP : 0;
  const items = panel.items.length * itemHeight(panel) + Math.max(0, panel.items.length - 1) * ITEM_GAP;
  return 2 * PAD + header + stats + items + ITEM_SHADOW;
}

/** A key that changes when anything but the cursor does. */
function contentKey(panel: Panel): string {
  return JSON.stringify({ ...panel, cursor: 0 });
}

/** The panel's size at `unit`, shrunk so it fits `area` in both directions. */
function stickerSize(panel: Panel, area: Rect, unit: number): { width: number; height: number; unit: number } {
  const wantedWidth = MAX_WIDTH * unit;
  const fit = Math.min(1, area.width / wantedWidth, area.height / (contentHeight(panel) * unit));
  const fitted = unit * fit;
  return { width: Math.min(wantedWidth, area.width), height: contentHeight(panel) * fitted, unit: fitted };
}

/** Adds a closed polygon, moved `shift` down and right, to `g`'s current path. */
function tracePolygon(g: Graphics, points: readonly { x: number; y: number }[], shift: number): void {
  g.beginPath();
  for (const [index, point] of points.entries()) {
    if (index === 0) g.moveTo(point.x + shift, point.y + shift);
    else g.lineTo(point.x + shift, point.y + shift);
  }
  g.closePath();
}

/** Restyles `text` smaller until it is at most `maxWidth` wide. */
function fitWidth(text: Text, maxWidth: number, restyle: (scale: number) => void): void {
  if (text.width > maxWidth) restyle(maxWidth / text.width);
}

export class PanelView {
  private readonly scene: Phaser.Scene;
  private readonly options: PanelViewOptions;
  private readonly backing: Graphics;
  private root: Container | null = null;
  private items: ItemView[] = [];
  private tweens: Phaser.Tweens.Tween[] = [];
  private panel: Panel | null = null;
  private key = '';
  private cursor = -1;
  private current: { layout: Layout; mode: PanelMode } | null = null;
  private header: Rect | null = null;
  /** The unit the current sticker was built at (shrunk when the panel had to fit). */
  private unit = 1;

  constructor(scene: Phaser.Scene, options: PanelViewOptions) {
    this.scene = scene;
    this.options = options;
    this.backing = scene.add.graphics().setDepth(BACKING_DEPTH).setVisible(false);
  }

  /** Where the title text would go on the title panel, in canvas pixels; the scene draws its logo there. Null on other panels. */
  get headerArea(): Rect | null {
    return this.header;
  }

  layout(layout: Layout, mode: PanelMode): void {
    this.current = { layout, mode };
    if (this.panel) this.build(false);
  }

  /** Shows `panel`, or hides the view with null. Cheap to call every frame with the same panel. */
  show(panel: Panel | null): void {
    if (!panel) {
      this.hide();
      return;
    }
    const key = contentKey(panel);
    const changed = key !== this.key || !this.root;
    this.panel = panel;
    this.key = key;
    if (changed) this.build(true);
    else if (panel.cursor !== this.cursor) this.select(panel.cursor, true);
  }

  destroy(): void {
    this.hide();
    this.backing.destroy();
  }

  private hide(): void {
    this.clear();
    this.backing.setVisible(false);
    this.panel = null;
    this.key = '';
    this.cursor = -1;
    this.header = null;
  }

  private clear(): void {
    for (const tween of this.tweens) tween.remove();
    this.tweens = [];
    this.root?.destroy();
    this.root = null;
    this.items = [];
  }

  private build(animate: boolean): void {
    const { panel, current } = this;
    if (!panel || !current) return;
    this.clear();
    const { layout, mode } = current;
    const area = areaFor(layout, mode, layout.viewport.pixelRatio);
    this.drawBacking(layout, mode, panel);
    const root = this.scene.add.container(0, 0).setDepth(PANEL_DEPTH);
    this.root = root;
    const centre = { x: area.x + area.width / 2, y: area.y + area.height / 2 };
    if (mode === 'strip') this.buildStrip(root, panel, area);
    else this.buildSticker(root, panel, area, centre);
    this.select(panel.cursor, false);
    if (animate && !this.options.reducedMotion) this.dropIn(root);
  }

  /** Pause hides the board behind a sprinkle card; other panels sit over the live board. */
  private drawBacking(layout: Layout, mode: PanelMode, panel: Panel): void {
    const board = layout.boards[0];
    this.backing.setVisible(mode === 'overlay' && panel.id === 'pause' && !!board);
    if (!this.backing.visible || !board) return;
    const unit = layout.viewport.pixelRatio;
    const inset = (board.cell / 3) * 1;
    drawSprinklePanel(
      this.backing,
      this.options.palette,
      (board.width + 2 * inset) / unit,
      (board.height + 2 * inset) / unit,
    );
    this.backing.setScale(unit).setPosition(board.x + board.width / 2, board.y + board.height / 2);
  }

  private buildSticker(root: Container, panel: Panel, area: Rect, centre: { x: number; y: number }): void {
    const { palette } = this.options;
    const size = stickerSize(panel, area, this.current?.layout.viewport.pixelRatio ?? 1);
    const { unit } = size;
    this.unit = unit;
    const left = -size.width / 2;
    const top = -size.height / 2;
    root.setPosition(centre.x, centre.y);
    const body = this.scene.add.graphics();
    body
      .fillStyle(palette.ink)
      .fillRect(left + STICKER_SHADOW * unit, top + STICKER_SHADOW * unit, size.width, size.height);
    body.fillStyle(palette.paper).fillRect(left, top, size.width, size.height);
    body.lineStyle(Math.max(2, BORDER * unit), palette.ink).strokeRect(left, top, size.width, size.height);
    root.add(body);
    const inner = size.width - 2 * PAD * unit;
    let y = top + PAD * unit;
    if (panel.id === 'title') {
      this.header = { x: centre.x + left + PAD * unit, y: centre.y + y, width: inner, height: LOGO_BLOCK * unit };
      y += LOGO_BLOCK * unit;
    } else {
      this.header = null;
      root.add(this.titleText(panel.title, unit, inner, y));
      y += TITLE_BLOCK * unit;
    }
    y = this.buildStats(root, panel, { left: left + PAD * unit, width: inner, y, unit });
    const height = itemHeight(panel) * unit;
    panel.items.forEach((_item, index) => {
      const rect = { x: left + PAD * unit, y: y + index * (height + ITEM_GAP * unit), width: inner, height };
      this.addItem(root, panel, index, rect, unit);
    });
    if (panel.note)
      this.buildStamp(root, panel.note, { x: size.width / 2 - (STAMP_RADIUS + 8) * unit, y: top - 4 * unit }, unit);
  }

  private titleText(title: string, unit: number, maxWidth: number, y: number): Text {
    const { palette } = this.options;
    const size = TITLE_PX * unit;
    const text = this.scene.add.text(
      0,
      y + (TITLE_BLOCK * unit) / 2 - 4 * unit,
      title,
      popStyle(palette, size, palette.game.p),
    );
    text.setOrigin(0.5);
    fitWidth(text, maxWidth, (scale) => text.setStyle(popStyle(palette, size * scale, palette.game.p)));
    return text;
  }

  /** Lays the stats out in a grid and returns the y below them. */
  private buildStats(
    root: Container,
    panel: Panel,
    spot: { left: number; width: number; y: number; unit: number },
  ): number {
    const { palette } = this.options;
    const { unit } = spot;
    const columns = statColumns(panel);
    const cell = spot.width / columns;
    panel.stats.forEach((stat, index) => {
      const x = spot.left + (index % columns) * cell + cell / 2;
      const y = spot.y + Math.floor(index / columns) * STAT_ROW * unit;
      const numberPx = STAT_NUMBER_PX * unit;
      const number = this.scene.add
        .text(x, y + 16 * unit, stat.value, popStyle(palette, numberPx, palette.game.y))
        .setOrigin(0.5);
      fitWidth(number, cell - 8 * unit, (scale) =>
        number.setStyle(popStyle(palette, numberPx * scale, palette.game.y)),
      );
      const label = this.scene.add
        .text(x, y + 46 * unit, stat.label, labelStyle(palette, STAT_LABEL_PX * unit))
        .setOrigin(0.5);
      root.add([number, label]);
    });
    const rows = Math.ceil(panel.stats.length / columns);
    return spot.y + (rows > 0 ? rows * STAT_ROW + STAT_GAP : 0) * unit;
  }

  /** The tutorial strip: the prompt on the left, a skip button on the right. */
  private buildStrip(root: Container, panel: Panel, area: Rect): void {
    const { palette } = this.options;
    const unit = Math.min(this.current?.layout.viewport.pixelRatio ?? 1, area.height / 56);
    this.unit = unit;
    const body = this.scene.add.graphics();
    body.fillStyle(palette.ink).fillRect(area.x + 5 * unit, area.y + 5 * unit, area.width, area.height);
    body.fillStyle(palette.paper).fillRect(area.x, area.y, area.width, area.height);
    body.lineStyle(Math.max(2, BORDER * unit), palette.ink).strokeRect(area.x, area.y, area.width, area.height);
    const skipWidth = STRIP_SKIP_WIDTH * unit;
    const prompt = this.scene.add.text(area.x + 14 * unit, area.y + area.height / 2, panel.title, {
      ...labelStyle(palette, 17 * unit),
      wordWrap: { width: area.width - skipWidth - 36 * unit },
    });
    prompt.setOrigin(0, 0.5);
    root.add([body, prompt]);
    const height = Math.min(44 * unit, area.height - 8 * unit);
    const rect = {
      x: area.x + area.width - skipWidth - 8 * unit,
      y: area.y + (area.height - height) / 2,
      width: skipWidth,
      height,
    };
    for (let index = 0; index < panel.items.length; index++) this.addItem(root, panel, index, rect, unit);
  }

  /** One sticker button: label left, optional hint under it, value right in pink, and a tap zone. */
  private addItem(root: Container, panel: Panel, index: number, rect: Rect, unit: number): void {
    const { palette } = this.options;
    const item = panel.items[index];
    if (!item) return;
    const box = this.scene.add.container(rect.x, rect.y);
    const face = this.scene.add.graphics();
    const textX = 14 * unit;
    const labelY = item.hint ? rect.height * 0.36 : rect.height / 2;
    const label = this.scene.add
      .text(textX, labelY, item.label, labelStyle(palette, ITEM_TEXT_PX * unit))
      .setOrigin(0, 0.5);
    box.add([face, label]);
    if (item.hint) {
      const hint = this.scene.add.text(textX, rect.height * 0.73, item.hint, {
        ...labelStyle(palette, HINT_PX * unit),
        color: '#14121f99',
      });
      box.add(hint.setOrigin(0, 0.5));
    }
    let valueText: Text | null = null;
    if (item.value) {
      const value = this.scene.add.text(rect.width - textX, rect.height / 2, item.value, {
        ...labelStyle(palette, ITEM_TEXT_PX * unit),
        color: css(palette.game.p),
      });
      valueText = value;
      box.add(value.setOrigin(1, 0.5));
    }
    const zone = this.scene.add
      .zone(rect.x, rect.y, rect.width, rect.height)
      .setOrigin(0)
      .setInteractive({ useHandCursor: true });
    zone.on('pointerdown', () => this.options.onPress(index));
    root.add([box, zone]);
    this.items.push({
      box,
      face,
      value: valueText,
      rest: { x: rect.x, y: rect.y },
      size: { width: rect.width, height: rect.height },
    });
    this.paintItem(this.items[index], unit, false);
  }

  /** Draws an item's face: the selected one is yellow and sits up and left of its fixed shadow. */
  private paintItem(item: ItemView | undefined, unit: number, selected: boolean): void {
    if (!item) return;
    const { palette } = this.options;
    const shadow = ITEM_SHADOW * unit;
    const nudge = selected ? NUDGE * unit : 0;
    const { width, height } = item.size;
    item.face
      .clear()
      .fillStyle(palette.ink)
      .fillRect(shadow + nudge, shadow + nudge, width, height);
    item.value?.setColor(css(selected ? palette.ink : palette.game.p));
    item.face.fillStyle(selected ? palette.game.y : palette.paper).fillRect(0, 0, width, height);
    item.face.lineStyle(Math.max(2, BORDER * unit), palette.ink).strokeRect(0, 0, width, height);
    item.box.setPosition(item.rest.x - nudge, item.rest.y - nudge);
  }

  /** Moves the highlight to `index`; a move the player sees hops the item. */
  private select(index: number, hop: boolean): void {
    const unit = this.unit;
    for (const [itemIndex, item] of this.items.entries()) this.paintItem(item, unit, itemIndex === index);
    this.cursor = index;
    const item = this.items[index];
    if (!hop || !item || this.options.reducedMotion) return;
    this.tweens.push(
      this.scene.tweens.add({
        targets: item.box,
        y: item.box.y - HOP_PX * unit,
        duration: HOP_MS,
        yoyo: true,
        ease: 'Sine.easeOut',
      }),
    );
  }

  /** The new-best stamp: a yellow starburst with the note on it, slapped on at the sticker's top corner. */
  private buildStamp(root: Container, note: string, at: { x: number; y: number }, unit: number): void {
    const { palette } = this.options;
    const stamp = this.scene.add.container(at.x, at.y).setRotation(-0.16);
    const burst = this.scene.add.graphics();
    const points = Array.from({ length: 24 }, (_, index) => {
      const radius = (index % 2 === 0 ? STAMP_RADIUS : STAMP_RADIUS * 0.8) * unit;
      const angle = (index / 24) * Math.PI * 2;
      return { x: Math.cos(angle) * radius, y: Math.sin(angle) * radius };
    });
    for (const [shift, colour] of [
      [3 * unit, palette.ink],
      [0, palette.game.y],
    ] as const) {
      burst.fillStyle(colour);
      tracePolygon(burst, points, shift);
      burst.fillPath();
    }
    burst.lineStyle(Math.max(2, BORDER * unit), palette.ink);
    tracePolygon(burst, points, 0);
    burst.strokePath();
    const text = this.scene.add.text(0, 0, note, {
      ...popStyle(palette, 15 * unit, palette.game.p),
      align: 'center',
      wordWrap: { width: STAMP_RADIUS * 1.3 * unit },
    });
    stamp.add([burst, text.setOrigin(0.5)]);
    root.add(stamp);
    if (this.options.reducedMotion) return;
    stamp.setScale(2.4).setAlpha(0);
    this.tweens.push(
      this.scene.tweens.add({
        targets: stamp,
        scale: 1,
        alpha: 1,
        duration: STAMP_MS,
        delay: DROP_MS + 2 * SQUASH_MS,
        ease: 'Back.easeOut',
      }),
    );
  }

  /** The panel drops in over 120 ms, then squashes for two frames. */
  private dropIn(root: Container): void {
    const restY = root.y;
    root.setY(restY - DROP_PX * this.unit);
    const squash = () =>
      this.tweens.push(
        this.scene.tweens.add({ targets: root, scaleY: 0.95, scaleX: 1.02, duration: SQUASH_MS, yoyo: true }),
      );
    this.tweens.push(
      this.scene.tweens.add({ targets: root, y: restY, duration: DROP_MS, ease: 'Cubic.easeOut', onComplete: squash }),
    );
  }
}
