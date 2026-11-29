/**
 * One seat's HUD: level, triangles left and score as pop-style numbers with small labels, and the
 * next pair as two joined squares. A lone landscape board gets paper cards behind them (over the
 * kit's sprinkle panel); otherwise the numbers sit in a row on the ground. Numbers that change
 * count up to the new value with a brief scale pop, unless reduced motion is on.
 */
import type Phaser from 'phaser';
import type { Match } from '../../logic/match.ts';
import type { Layout, Rect } from '../layout.ts';
import { hasHudPanel } from './kit-shapes.ts';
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
/** Share of the HUD rectangle's height a number takes in a row, and of one stat's slot when stacked. */
const ROW_NUMBER_SHARE = 0.3;
const STACK_NUMBER_SHARE = 0.34;
const LABEL_TO_NUMBER = 0.4;
const MIN_LABEL_CSS_PX = 11;
const STAT_COUNT = 3;
const CARD_SHADOW = 6;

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
  private current: Layout | null = null;
  private pairColours = { a: '', b: '' };
  private fit = 1;
  /** Scratch for the three displayed values, so `sync` allocates nothing. */
  private readonly values = [0, 0, 0];
  private pairRect: Rect = { x: 0, y: 0, width: 0, height: 0 };

  constructor(scene: Phaser.Scene, options: HudOptions) {
    this.scene = scene;
    this.options = options;
    this.stats = ['level', 'left', 'score'].map((name) => new Stat(scene, name));
    this.cards = scene.add.graphics().setDepth(CARD_DEPTH);
    this.pair = scene.add.graphics().setDepth(PAIR_DEPTH);
    this.nextLabel = scene.add.text(0, 0, 'next').setDepth(TEXT_DEPTH);
  }

  /** Places the HUD from the layout's rectangles for its seat. */
  layout(layout: Layout): void {
    const hud = layout.huds[this.options.seat];
    const next = layout.nexts[this.options.seat];
    const board = layout.boards[this.options.seat];
    if (!hud || !next || !board) return;
    this.current = layout;
    this.pairColours = { a: '', b: '' };
    const stacked = hasHudPanel(layout);
    this.styleStats(layout, hud, stacked);
    this.placeStats(hud, stacked);
    this.cards.clear();
    if (stacked) this.drawCards(hud, next, board.cell);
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
  }

  /** Removes everything the HUD created. */
  destroy(): void {
    for (const stat of this.stats) stat.destroy();
    this.cards.destroy();
    this.pair.destroy();
    this.nextLabel.destroy();
  }

  private styleStats(layout: Layout, hud: Rect | undefined, stacked: boolean): void {
    if (!hud) return;
    const { palette } = this.options;
    const numberPx = stacked ? (hud.height / STAT_COUNT) * STACK_NUMBER_SHARE : hud.height * ROW_NUMBER_SHARE;
    const labelPx = Math.max(MIN_LABEL_CSS_PX * layout.viewport.pixelRatio, numberPx * LABEL_TO_NUMBER);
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
    const slot = hud.height / STAT_COUNT;
    let x = hud.x;
    this.stats.forEach((stat, index) => {
      const y = stacked ? hud.y + slot * index : hud.y;
      stat.number.setPosition(x, y);
      stat.label.setScale(this.fit).setPosition(x, y + stat.number.height * this.fit);
      if (!stacked) x += (Math.max(stat.number.width, stat.label.width) + gap) * this.fit;
    });
  }

  /** The paper cards behind the next pair and the numbers, each turned a degree or two. */
  private drawCards(hud: Rect, next: Rect, cell: number): void {
    const pad = cell * 0.3;
    this.drawCard({ x: hud.x - pad, y: hud.y - pad, width: hud.width + 2 * pad, height: hud.height + 2 * pad }, -1);
    this.drawCard({ x: next.x - pad, y: next.y - pad / 2, width: cell * 3.5, height: next.height }, -2);
  }

  private drawCard(rect: Rect, degrees: number): void {
    const { palette } = this.options;
    const { cards } = this;
    const centreX = rect.x + rect.width / 2;
    const centreY = rect.y + rect.height / 2;
    const turn = (degrees * Math.PI) / 180;
    const corners = [
      [-rect.width / 2, -rect.height / 2],
      [rect.width / 2, -rect.height / 2],
      [rect.width / 2, rect.height / 2],
      [-rect.width / 2, rect.height / 2],
    ] as const;
    const fill = (colour: number, shift: number): void => {
      cards.fillStyle(colour).beginPath();
      corners.forEach(([x, y], index) => {
        const px = centreX + shift + x * Math.cos(turn) - y * Math.sin(turn);
        const py = centreY + shift + x * Math.sin(turn) + y * Math.cos(turn);
        if (index === 0) cards.moveTo(px, py);
        else cards.lineTo(px, py);
      });
      cards.closePath().fillPath();
    };
    fill(palette.ink, CARD_SHADOW);
    fill(palette.paper, 0);
    cards.lineStyle(3, palette.ink).strokePath();
  }

  private placeNext(next: Rect, cell: number, pixelRatio: number, stacked: boolean): void {
    const size = cell * 0.7;
    const x = stacked ? next.x + cell * 0.1 : next.x + next.width - size * 2;
    const y = next.y + next.height * (stacked ? 0.18 : 0.25);
    this.pairRect = { x, y, width: size * 2, height: size };
    this.nextLabel.setPosition(x, y + size + 4 * pixelRatio);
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
