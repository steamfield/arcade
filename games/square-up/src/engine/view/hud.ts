/**
 * One seat's HUD: level, triangles left and score as pop-style numbers with small labels, the heat
 * meter under the score (`heat-meter.ts`), and the next pair as two joined squares. A lone landscape board gets paper cards behind them (over the
 * kit's sprinkle panel); otherwise the numbers sit in a row on the ground. Numbers that change
 * count up to the new value with a brief scale pop, unless reduced motion is on.
 */
import type Phaser from 'phaser';
import type { Match } from '../../logic/match.ts';
import type { Layout, Rect } from '../layout.ts';
import { HeatMeter } from './heat-meter.ts';
import { drawCard, hasHudPanel } from './kit-shapes.ts';
import type { Palette } from './palette.ts';
import { labelStyle, popStyle } from './pop-text.ts';

/** How a HUD is set up. */
export interface HudOptions {
  seat: number;
  palette: Palette;
  /** Skip all motion. */
  reducedMotion: boolean;
}

type Graphics = Phaser.GameObjects.Graphics;
type Text = Phaser.GameObjects.Text;

const CARD_DEPTH = 10;
const PAIR_DEPTH = 11;
const TEXT_DEPTH = 12;
const COUNT_UP_MS = 450;
const POP_SCALE = 0.25;
/** Share of the HUD rectangle's height a number takes when the stats sit in a row. */
const ROW_NUMBER_SHARE = 0.3;
const ROW_LABEL_TO_NUMBER = 0.4;
const MIN_LABEL_CSS_PX = 11;
/** The desktop card's measurements in mock units (a 48px cell); multiply by `unit` for pixels. */
const CELL_IN_MOCK = 48;
const CARD_SHADOW = 8;
const CARD_BORDER = 3;
const STAT_INSET = { x: 18, y: 20 };
const STAT_STEP = 80;
const STAT_NUMBER_PX = 34;
const STAT_LABEL_PX = 13;
const NEXT_PAIR_INSET = 12;
const NEXT_PAIR_SIZE = 38;
const NEXT_LABEL_TOP = 64;
/** The heat meter under the score on the card, in mock units. */
const HEAT_GAP = 2;
const HEAT_WIDTH = 112;
const HEAT_HEIGHT = 19;
/** The key legend under the cards: rows 46 apart, 58 below the stats card, caps 30 square. */
const LEGEND_TOP = 58;
const LEGEND_STEP = 46;
const LEGEND_KEY = 30;
const LEGEND_LABEL_X = 44;
const LEGEND: readonly (readonly [string, string])[] = [
  ['\u2190', 'move left'],
  ['\u2192', 'move right'],
  ['\u2193', 'fall faster'],
  ['Z', 'turn left'],
  ['X', 'turn right'],
];

/** One number with its label that counts up to new values. */
class Stat {
  readonly number: Text;
  readonly label: Text;
  private target = Number.NaN;
  private from = 0;
  private shownText = '';
  private changedAtMs = Number.NEGATIVE_INFINITY;

  constructor(scene: Phaser.Scene, labelText: string) {
    this.number = scene.add.text(0, 0, '0').setDepth(TEXT_DEPTH);
    this.label = scene.add.text(0, 0, labelText).setDepth(TEXT_DEPTH);
  }

  /** Re-styles both texts for a size and number colour. */
  style(palette: Palette, numberPx: number, labelPx: number, fill: number): void {
    this.number.setStyle(popStyle(palette, numberPx, fill));
    this.label.setStyle(labelStyle(palette, labelPx));
  }

  /**
   * Moves toward `value`. The first value, and every value with `animate` false, shows at once.
   *
   * @returns True when the displayed text changed, so the caller should place it again.
   */
  show(value: number, nowMs: number, animate: boolean): boolean {
    if (value !== this.target) {
      const first = Number.isNaN(this.target);
      this.from = animate && !first ? this.shownValue(nowMs) : value;
      this.target = value;
      this.changedAtMs = animate && !first ? nowMs : Number.NEGATIVE_INFINITY;
    }
    const text = Math.round(this.shownValue(nowMs)).toLocaleString('en-US');
    if (text === this.shownText) return false;
    this.shownText = text;
    this.number.setText(text);
    return true;
  }

  /** The scale pop at `nowMs`: 1 at rest, swelling and settling while counting. */
  pop(nowMs: number): number {
    const progress = (nowMs - this.changedAtMs) / COUNT_UP_MS;
    return progress >= 1 ? 1 : 1 + Math.sin(progress * Math.PI) * POP_SCALE;
  }

  private shownValue(nowMs: number): number {
    const progress = Math.min(1, (nowMs - this.changedAtMs) / COUNT_UP_MS);
    return this.from + (this.target - this.from) * (1 - (1 - progress) ** 3);
  }

  destroy(): void {
    this.number.destroy();
    this.label.destroy();
  }
}

/** The HUD for one seat. */
export class HudView {
  private readonly scene: Phaser.Scene;
  private readonly options: HudOptions;
  private readonly stats: Stat[];
  private readonly cards: Graphics;
  private readonly pair: Graphics;
  private readonly nextLabel: Text;
  private readonly heat: HeatMeter;
  private current: Layout | null = null;
  private pairColours = { a: '', b: '' };
  private fit = 1;
  private statsHidden = false;
  /** Pixels per mock unit: the board's cell over the mock's 48. */
  private unit = 1;
  private legend: Text[] = [];
  /** Scratch for the three displayed values, so `sync` allocates nothing. */
  private readonly values = [0, 0, 0];
  private pairRect: Rect = { x: 0, y: 0, width: 0, height: 0 };

  constructor(scene: Phaser.Scene, options: HudOptions) {
    this.scene = scene;
    this.options = options;
    this.stats = ['level', 'triangles', 'score'].map((name) => new Stat(scene, name));
    this.cards = scene.add.graphics().setDepth(CARD_DEPTH);
    this.pair = scene.add.graphics().setDepth(PAIR_DEPTH);
    this.nextLabel = scene.add.text(0, 0, 'next').setDepth(TEXT_DEPTH);
    this.heat = new HeatMeter(scene, { ...options, depth: TEXT_DEPTH });
  }

  /** Places the HUD from the layout's rectangles for its seat. */
  layout(layout: Layout): void {
    const hud = layout.huds[this.options.seat];
    const next = layout.nexts[this.options.seat];
    const board = layout.boards[this.options.seat];
    if (!hud || !next || !board) return;
    this.current = layout;
    this.unit = board.cell / CELL_IN_MOCK;
    this.pairColours = { a: '', b: '' };
    const stacked = hasHudPanel(layout);
    this.stats[1]?.label.setText(stacked ? 'triangles left' : 'triangles');
    this.styleStats(layout, hud, stacked);
    this.placeStats(hud, stacked);
    this.cards.clear();
    if (stacked) this.drawCards(hud, next);
    this.placeLegend(layout, hud);
    this.placeNext(next, board.cell, layout.viewport.pixelRatio, stacked);
  }

  /** Shows the seat's current numbers and next pair. Call once per rendered frame. */
  sync(match: Match): void {
    const playfield = match.seats[this.options.seat];
    const level = match.handicaps[this.options.seat]?.level;
    if (!playfield || level === undefined || !this.current) return;
    const nowMs = this.scene.time.now;
    const animate = !this.options.reducedMotion;
    this.values[0] = level;
    this.values[1] = playfield.trianglesLeft;
    this.values[2] = playfield.score;
    let textChanged = false;
    for (let index = 0; index < this.stats.length; index++) {
      const stat = this.stats[index];
      if (!stat) continue;
      textChanged = stat.show(this.values[index] ?? 0, nowMs, animate) || textChanged;
      stat.number.setScale(this.fit * stat.pop(nowMs));
    }
    if (textChanged) this.placeStats(this.current.huds[this.options.seat], hasHudPanel(this.current));
    this.drawPair(playfield.next.a, playfield.next.b);
    this.heat.sync(playfield.streak, playfield.tick, playfield.config.speed);
  }

  /**
   * Hides or shows the level, triangles and score (and their card), for the tutorial where the
   * numbers mean nothing. The next card and the key legend stay.
   */
  setStatsHidden(hidden: boolean): void {
    if (hidden === this.statsHidden) return;
    this.statsHidden = hidden;
    for (const stat of this.stats) {
      stat.number.setVisible(!hidden);
      stat.label.setVisible(!hidden);
    }
    this.heat.setVisible(!hidden);
    if (this.current) this.layout(this.current);
  }

  /** Removes everything the HUD created. */
  destroy(): void {
    for (const stat of this.stats) stat.destroy();
    for (const text of this.legend) text.destroy();
    this.heat.destroy();
    this.cards.destroy();
    this.pair.destroy();
    this.nextLabel.destroy();
  }

  private styleStats(layout: Layout, hud: Rect | undefined, stacked: boolean): void {
    if (!hud) return;
    const { palette } = this.options;
    const numberPx = stacked ? STAT_NUMBER_PX * this.unit : hud.height * ROW_NUMBER_SHARE;
    const labelPx = stacked
      ? STAT_LABEL_PX * this.unit
      : Math.max(MIN_LABEL_CSS_PX * layout.viewport.pixelRatio, numberPx * ROW_LABEL_TO_NUMBER);
    // On a paper card the numbers take colour; on the ground they stay paper, except the yellow score.
    const fills = stacked
      ? [palette.game.p, palette.mint, palette.game.y]
      : [palette.paper, palette.paper, palette.game.y];
    this.stats.forEach((stat, index) => {
      stat.style(palette, numberPx, labelPx, fills[index] ?? palette.paper);
    });
    this.nextLabel.setStyle(labelStyle(palette, labelPx));
  }

  /** Lays the stats out stacked down the rectangle, or side by side shrunk to fit its width. */
  private placeStats(hud: Rect | undefined, stacked: boolean): void {
    if (!hud) return;
    const gap = (this.stats[0]?.number.height ?? 0) * 0.5;
    const total = this.stats.reduce((sum, stat) => sum + Math.max(stat.number.width, stat.label.width), 0) + gap * 2;
    this.fit = stacked ? 1 : Math.min(1, hud.width / total);
    let x = stacked ? hud.x + STAT_INSET.x * this.unit : hud.x;
    this.stats.forEach((stat, index) => {
      const y = stacked ? hud.y + (STAT_INSET.y + STAT_STEP * index) * this.unit : hud.y;
      stat.number.setPosition(x, y);
      stat.label.setScale(this.fit).setPosition(x, y + stat.number.height * this.fit);
      if (!stacked) x += (Math.max(stat.number.width, stat.label.width) + gap) * this.fit;
    });
    this.placeHeat(hud, stacked);
  }

  /** The heat meter sits under the score's label: a fixed card width when stacked, the score's width in a row. */
  private placeHeat(hud: Rect, stacked: boolean): void {
    const score = this.stats[2];
    if (!score) return;
    const top = score.label.y + score.label.height * this.fit + (stacked ? HEAT_GAP * this.unit : 2);
    const width = stacked ? HEAT_WIDTH * this.unit : Math.max(score.number.width, score.label.width) * this.fit;
    const height = stacked ? HEAT_HEIGHT * this.unit : Math.min(hud.y + hud.height - top, width * 0.22);
    this.heat.place({ x: score.number.x, y: top, width, height });
  }

  /** The stats card is the HUD rectangle and the next card the next rectangle, each turned a little. */
  private drawCards(hud: Rect, next: Rect): void {
    const { palette } = this.options;
    if (!this.statsHidden) drawCard(this.cards, palette, hud, -1, CARD_SHADOW * this.unit, CARD_BORDER);
    drawCard(this.cards, palette, next, -2, CARD_SHADOW * this.unit, CARD_BORDER);
  }

  /** The key legend under the cards: desktop with a keyboard only. */
  private placeLegend(layout: Layout, hud: Rect): void {
    for (const text of this.legend) text.destroy();
    this.legend = [];
    if (!hasHudPanel(layout) || layout.viewport.touch) return;
    const { palette } = this.options;
    const u = this.unit;
    const style = labelStyle(palette, STAT_LABEL_PX * u);
    LEGEND.forEach(([glyph, action], row) => {
      const cap = {
        x: hud.x + STAT_INSET.x * u,
        y: hud.y + hud.height + (LEGEND_TOP + LEGEND_STEP * row) * u,
        width: LEGEND_KEY * u,
        height: LEGEND_KEY * u,
      };
      drawCard(this.cards, palette, cap, 0, 3 * u, 2 * u);
      const centreY = cap.y + cap.height / 2;
      const key = this.scene.add
        .text(cap.x + cap.width / 2, centreY, glyph, style)
        .setOrigin(0.5)
        .setDepth(TEXT_DEPTH);
      const name = this.scene.add
        .text(cap.x + LEGEND_LABEL_X * u, centreY, action, style)
        .setOrigin(0, 0.5)
        .setDepth(TEXT_DEPTH);
      this.legend.push(key, name);
    });
  }

  private placeNext(next: Rect, cell: number, pixelRatio: number, stacked: boolean): void {
    const size = stacked ? NEXT_PAIR_SIZE * this.unit : cell * 0.7;
    const x = stacked ? next.x + NEXT_PAIR_INSET * this.unit : next.x + next.width - size * 2;
    const y = stacked ? next.y + NEXT_PAIR_INSET * this.unit : next.y + next.height * 0.25;
    this.pairRect = { x, y, width: size * 2, height: size };
    const labelY = stacked ? next.y + NEXT_LABEL_TOP * this.unit : y + size + 4 * pixelRatio;
    this.nextLabel.setPosition(x, labelY);
  }

  /** Draws the next pair as two joined squares, only when its colours changed. */
  private drawPair(a: keyof Palette['game'], b: keyof Palette['game']): void {
    if (a === this.pairColours.a && b === this.pairColours.b) return;
    this.pairColours = { a, b };
    const { palette } = this.options;
    const { x, y, height: size } = this.pairRect;
    const outline = Math.max(2, size * 0.09);
    const shadow = Math.max(2, size * 0.12);
    this.pair.clear();
    this.pair.fillStyle(palette.ink).fillRect(x + shadow, y + shadow, size * 2, size);
    this.pair.fillStyle(palette.game[a]).fillRect(x, y, size, size);
    this.pair.fillStyle(palette.game[b]).fillRect(x + size, y, size, size);
    this.pair.lineStyle(outline, palette.ink).strokeRect(x, y, size * 2, size);
    this.pair.lineStyle(outline * 0.6, palette.ink).lineBetween(x + size, y, x + size, y + size);
  }
}
