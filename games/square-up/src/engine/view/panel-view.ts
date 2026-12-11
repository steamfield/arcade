/**
 * Draws a `Panel` as a sticker: an off-white card with an ink border and hard shadow holding the
 * title, stats and sticker-button items, the selected one filled yellow. One class serves every menu
 * and overlay. Text is rebuilt only when the panel's content changes; a cursor move only restyles
 * the items. Motion (drop-in, squash, hop, the new-best stamp) is skipped under reduced motion.
 */
import type Phaser from 'phaser';
import type { Layout, Rect } from '../layout.ts';
import type { Panel, PanelId } from '../panels.ts';
import { drawSprinklePanel } from './kit-shapes.ts';
import { css, cssAlpha, type Palette } from './palette.ts';
import {
  areaFor,
  CODE_TILE_BLOCK,
  codeTileRects,
  contentKey,
  ITEM_GAP,
  ITEM_SHADOW,
  isLobbyPanel,
  itemHeightAt,
  MENU_ITEM_PX,
  MESSAGE_PX,
  messageBlock,
  OVERLAY_ITEM_PX,
  PAD,
  type PanelMode,
  STAT_GAP,
  STAT_ROW,
  type StickerSize,
  starburstPoints,
  statCell,
  statColumns,
  stickerSize,
  stripLayout,
  TITLE_BLOCK,
  TITLE_PX,
  titleStack,
  wordOffsets,
} from './panel-geometry.ts';
import { DISPLAY_FONT, labelStyle, popStyle } from './pop-text.ts';

export type { PanelMode };

export interface PanelViewOptions {
  palette: Palette;
  reducedMotion: boolean;
  /** Called with the index and panel id the tap zone was built for. */
  onPress(index: number, panelId: PanelId): void;
}

type Container = Phaser.GameObjects.Container;
type Graphics = Phaser.GameObjects.Graphics;
type Text = Phaser.GameObjects.Text;

interface TileView {
  box: Container;
  face: Phaser.GameObjects.Rectangle;
  x: number;
  y: number;
}

/** One drawn item: its sliding box, its face and where its box rests unselected. */
interface ItemView {
  box: Container;
  face: Graphics;
  /** The right-aligned value; `valueText` on paper, ink on the yellow selection for contrast. */
  value: Text | null;
  rest: { x: number; y: number };
  size: { width: number; height: number };
}

const BACKING_DEPTH = 22;
const PANEL_DEPTH = 23;
const STAT_NUMBER_PX = 28;
const STAT_LABEL_PX = 13;
const HINT_PX = 12;
const MIN_LABEL_PX = 13;
const HINT_ALPHA = 0.6;
const NUDGE = 3;
const STICKER_SHADOW = 8;
const BORDER = 3;
/** The new-best stamp is 2 x 44 = 88 CSS px across and sits 36 px in from the sticker's right edge. */
const STAMP_RADIUS = 44;
const STAMP_INSET = 36;
const DROP_PX = 36;
const DROP_MS = 120;
const SQUASH_MS = 33;
const HOP_PX = 2;
const HOP_MS = 70;
const STAMP_MS = 180;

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
  private tiles: TileView[] = [];
  private tweens: Phaser.Tweens.Tween[] = [];
  /** The cursor's hop, kept apart from `tweens` so each move replaces it rather than adding one. */
  private hop: Phaser.Tweens.Tween | null = null;
  private panel: Panel | null = null;
  private key = '';
  private cursor = -1;
  private tileCursor: number | null = null;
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
    const sameSteadyPanel = panel.steady === true && this.panel?.id === panel.id;
    this.panel = panel;
    this.key = key;
    if (changed) this.build(!sameSteadyPanel);
    else {
      if (panel.cursor !== this.cursor) this.select(panel.cursor, true);
      const tile = panel.codeTiles?.selected ?? null;
      if (tile !== this.tileCursor) this.selectTile(tile);
    }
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
    this.hop?.remove();
    this.hop = null;
    this.root?.destroy();
    this.root = null;
    this.items = [];
    this.tiles = [];
  }

  private build(animate: boolean): void {
    const { panel, current } = this;
    if (!panel || !current) return;
    this.clear();
    const { layout, mode } = current;
    const pixelRatio = layout.viewport.pixelRatio;
    const area = areaFor(layout, mode, pixelRatio);
    this.drawBacking(layout, mode, panel);
    const root = this.scene.add.container(0, 0).setDepth(PANEL_DEPTH);
    this.root = root;
    if (mode === 'strip') {
      this.buildStrip(root, panel, area);
    } else {
      const stack = panel.id === 'title' ? titleStack(layout, panel, area) : null;
      this.header = stack?.logo ?? null;
      const size = stack?.sticker ?? stickerSize(panel, area, pixelRatio, mode);
      const centre = stack?.stickerCentre ?? { x: area.x + area.width / 2, y: area.y + area.height / 2 };
      this.buildSticker(root, panel, size, centre);
    }
    this.select(panel.cursor, false);
    this.selectTile(panel.codeTiles?.selected ?? null);
    if (animate && !this.options.reducedMotion) this.dropIn(root);
  }

  /** Pause hides the board behind a sprinkle card; other panels sit over the live board. */
  private drawBacking(layout: Layout, mode: PanelMode, panel: Panel): void {
    const board = layout.versus ? undefined : layout.boards[0];
    this.backing.setVisible(mode === 'overlay' && panel.id === 'pause' && !!board);
    if (!this.backing.visible || !board) return;
    const unit = layout.viewport.pixelRatio;
    const inset = board.cell / 3;
    drawSprinklePanel(
      this.backing,
      this.options.palette,
      (board.width + 2 * inset) / unit,
      (board.height + 2 * inset) / unit,
    );
    this.backing.setScale(unit).setPosition(board.x + board.width / 2, board.y + board.height / 2);
  }

  private buildSticker(root: Container, panel: Panel, size: StickerSize, centre: { x: number; y: number }): void {
    const { palette } = this.options;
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
    if (panel.id !== 'title') {
      root.add(this.titleRow(panel.title, unit, inner, y));
      y += TITLE_BLOCK * unit;
    }
    if (panel.codeTiles) {
      this.buildCodeTiles(root, panel, panel.codeTiles.cells, inner, y, unit);
      y += CODE_TILE_BLOCK * unit;
    }
    y = this.buildStats(root, panel, { left: left + PAD * unit, width: inner, y, unit });
    if (panel.message) {
      const block = messageBlock(panel) * unit;
      root.add(this.messageText(panel, panel.message, unit, inner, y + (block - ITEM_GAP * unit) / 2));
      y += block;
    }
    const height = itemHeightAt(panel, unit);
    for (let index = 0; index < panel.items.length; index++) {
      const rect = { x: left + PAD * unit, y: y + index * (height + ITEM_GAP * unit), width: inner, height };
      this.addItem(root, panel, index, rect, unit);
    }
    if (panel.note) this.buildStamp(root, panel.note, { x: size.width / 2 - STAMP_INSET * unit, y: top }, unit);
  }

  /** The title as one text per word with real gaps between them, shrunk to fit `maxWidth`. */
  private titleRow(title: string, unit: number, maxWidth: number, y: number): Container {
    const { palette } = this.options;
    const size = TITLE_PX * unit;
    const words = title
      .split(' ')
      .map((word) => this.scene.add.text(0, 0, word, popStyle(palette, size, palette.game.p)).setOrigin(0, 0.5));
    const offsets = wordOffsets(
      words.map((word) => word.width),
      size,
    );
    for (const [index, word] of words.entries()) word.setX(offsets[index] ?? 0);
    const row = this.scene.add.container(0, y + (TITLE_BLOCK * unit) / 2 - 4 * unit, words);
    const last = words[words.length - 1];
    const total = last ? last.x + last.width - (words[0]?.x ?? 0) : 0;
    if (total > maxWidth) row.setScale(maxWidth / total);
    return row;
  }

  private labelPx(panel: Panel, px: number, unit: number): number {
    const ratio = this.current?.layout.viewport.pixelRatio ?? 1;
    return isLobbyPanel(panel) ? Math.max(px * unit, Math.ceil(MIN_LABEL_PX * ratio)) : px * unit;
  }

  /** The lobby wraps instructions so they stay readable on narrow screens. */
  private messageText(panel: Panel, message: string, unit: number, maxWidth: number, y: number): Text {
    const style = labelStyle(this.options.palette, this.labelPx(panel, MESSAGE_PX, unit));
    if (isLobbyPanel(panel)) {
      const text = this.scene.add.text(0, y, message, {
        ...style,
        align: 'center',
        wordWrap: { width: maxWidth },
      });
      // Keep the second clause together when the invite instruction wraps on a phone.
      if (panel.id === 'room' && panel.codeTiles && text.getWrappedText().length > 1) {
        text.setText(message.replace(', ', ',\n'));
      }
      return text.setOrigin(0.5);
    }
    const text = this.scene.add.text(0, y, message, style).setOrigin(0.5);
    fitWidth(text, maxWidth, (scale) => text.setScale(scale));
    return text;
  }

  private buildCodeTiles(
    root: Container,
    panel: Panel,
    cells: readonly string[],
    width: number,
    y: number,
    unit: number,
  ): void {
    const { palette } = this.options;
    const shadow = ITEM_SHADOW * unit;
    for (const [index, rect] of codeTileRects(cells.length, width, y, unit).entries()) {
      const { x, y, width, height } = rect;
      const centreX = x + width / 2;
      const centreY = y + height / 2;
      const shade = this.scene.add.rectangle(centreX + shadow, centreY + shadow, width, height, palette.ink);
      const box = this.scene.add.container(centreX, centreY);
      const face = this.scene.add
        .rectangle(0, 0, width, height, palette.paper)
        .setStrokeStyle(Math.max(2, BORDER * unit), palette.ink);
      const letter = cells[index];
      const mark = letter
        ? this.scene.add
            .text(0, 0, letter, {
              fontFamily: DISPLAY_FONT,
              fontSize: `${Math.round(height * 0.55)}px`,
              color: css(palette.ink),
            })
            .setOrigin(0.5)
        : this.scene.add.rectangle(0, height / 4, width / 3, BORDER * unit, palette.ink);
      box.add([face, mark]);
      root.add([shade, box]);
      this.tiles.push({ box, face, x: centreX, y: centreY });
      if (panel.id === 'join') this.addTapZone(root, rect, panel.items.length + index, panel.id);
    }
  }

  private selectTile(index: number | null): void {
    const { palette } = this.options;
    for (const [i, tile] of this.tiles.entries()) {
      const selected = i === index;
      const offset = selected ? -NUDGE * this.unit : 0;
      tile.face.setFillStyle(selected ? palette.game.y : palette.paper);
      tile.box.setPosition(tile.x + offset, tile.y + offset);
    }
    this.tileCursor = index;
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
    for (const [index, stat] of panel.stats.entries()) {
      const at = statCell(index, columns, spot);
      const width = at.width - 8 * unit;
      const pendingFriend = panel.id === 'room' && panel.codeTiles && index === 1;
      const numberPx = STAT_NUMBER_PX * unit;
      const numberStyle = pendingFriend
        ? { ...labelStyle(palette, this.labelPx(panel, MENU_ITEM_PX, unit)), align: 'center', wordWrap: { width } }
        : popStyle(palette, numberPx, palette.game.y);
      const number = this.scene.add.text(at.x, at.numberY, stat.value, numberStyle).setOrigin(0.5);
      if (!pendingFriend) {
        fitWidth(number, width, (scale) => number.setStyle(popStyle(palette, numberPx * scale, palette.game.y)));
      }
      const style = labelStyle(palette, this.labelPx(panel, STAT_LABEL_PX, unit));
      const label = this.scene.add
        .text(
          at.x,
          at.labelY,
          stat.label,
          isLobbyPanel(panel) ? { ...style, align: 'center', wordWrap: { width } } : style,
        )
        .setOrigin(0.5);
      if (!isLobbyPanel(panel)) fitWidth(label, width, (scale) => label.setScale(scale));
      root.add([number, label]);
    }
    const rows = Math.ceil(panel.stats.length / columns);
    return spot.y + (rows > 0 ? rows * STAT_ROW + STAT_GAP : 0) * unit;
  }

  /** The tutorial strip: the prompt on the left, a skip button on the right. */
  private buildStrip(root: Container, panel: Panel, area: Rect): void {
    const { palette } = this.options;
    const { unit, skip, promptWidth } = stripLayout(area, this.current?.layout.viewport.pixelRatio ?? 1);
    this.unit = unit;
    const body = this.scene.add.graphics();
    body.fillStyle(palette.ink).fillRect(area.x + 5 * unit, area.y + 5 * unit, area.width, area.height);
    body.fillStyle(palette.paper).fillRect(area.x, area.y, area.width, area.height);
    body.lineStyle(Math.max(2, BORDER * unit), palette.ink).strokeRect(area.x, area.y, area.width, area.height);
    const prompt = this.scene.add.text(area.x + 14 * unit, area.y + area.height / 2, panel.title, {
      ...labelStyle(palette, 17 * unit),
      wordWrap: { width: promptWidth },
    });
    prompt.setOrigin(0, 0.5);
    root.add([body, prompt]);
    const rect = skip;
    for (let index = 0; index < panel.items.length; index++) this.addItem(root, panel, index, rect, unit);
  }

  private itemTextPx(): number {
    return this.current?.mode === 'screen' ? MENU_ITEM_PX : OVERLAY_ITEM_PX;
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
      .text(textX, labelY, item.label, labelStyle(palette, this.labelPx(panel, this.itemTextPx(), unit)))
      .setOrigin(0, 0.5);
    box.add([face, label]);
    if (item.hint) {
      const hint = this.scene.add.text(textX, rect.height * 0.73, item.hint, {
        ...labelStyle(palette, this.labelPx(panel, HINT_PX, unit)),
        color: cssAlpha(palette.ink, isLobbyPanel(panel) ? 0.8 : HINT_ALPHA),
      });
      box.add(hint.setOrigin(0, 0.5));
    }
    let valueText: Text | null = null;
    if (item.value) {
      const value = this.scene.add.text(rect.width - textX, rect.height / 2, item.value, {
        ...labelStyle(palette, this.labelPx(panel, this.itemTextPx(), unit), palette.valueText),
      });
      valueText = value;
      box.add(value.setOrigin(1, 0.5));
    }
    root.add(box);
    this.addTapZone(root, rect, index, panel.id);
    this.items.push({
      box,
      face,
      value: valueText,
      rest: { x: rect.x, y: rect.y },
      size: { width: rect.width, height: rect.height },
    });
    this.paintItem(this.items[index], unit, false);
  }

  private addTapZone(root: Container, rect: Rect, index: number, panelId: PanelId): void {
    const zone = this.scene.add
      .zone(rect.x, rect.y, rect.width, rect.height)
      .setOrigin(0)
      .setInteractive({ useHandCursor: true });
    zone.on('pointerdown', () => this.options.onPress(index, panelId));
    root.add(zone);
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
    item.value?.setColor(css(selected ? palette.ink : palette.valueText));
    item.face.fillStyle(selected ? palette.game.y : palette.paper).fillRect(0, 0, width, height);
    item.face.lineStyle(Math.max(2, BORDER * unit), palette.ink).strokeRect(0, 0, width, height);
    item.box.setPosition(item.rest.x - nudge, item.rest.y - nudge);
  }

  /** Moves the highlight to `index`; a seen move hops the item, stopping the last hop so none stays raised. */

  private select(index: number, hop: boolean): void {
    const unit = this.unit;
    this.hop?.remove();
    this.hop = null;
    for (const [itemIndex, item] of this.items.entries()) this.paintItem(item, unit, itemIndex === index);
    this.cursor = index;
    const item = this.items[index];
    if (!hop || !item || this.options.reducedMotion) return;
    const to = item.box.y - HOP_PX * unit;
    this.hop = this.scene.tweens.add({ targets: item.box, y: to, duration: HOP_MS, yoyo: true, ease: 'Sine.easeOut' });
  }

  /** The new-best stamp: a yellow starburst with the note on it, slapped on at the sticker's top corner. */
  private buildStamp(root: Container, note: string, at: { x: number; y: number }, unit: number): void {
    const { palette } = this.options;
    const stamp = this.scene.add.container(at.x, at.y).setRotation(-0.16);
    const burst = this.scene.add.graphics();
    const points = starburstPoints(STAMP_RADIUS * unit);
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
      fontFamily: DISPLAY_FONT,
      fontSize: `${Math.round(17 * unit)}px`,
      color: css(palette.ink),
      align: 'center',
      wordWrap: { width: STAMP_RADIUS * 1.4 * unit },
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
