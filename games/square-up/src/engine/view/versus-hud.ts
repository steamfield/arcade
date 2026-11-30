/**
 * The versus match's HUD: each seat's name over its level and pace, its next pair, the tilted
 * sprinkle card between the boards with the games score and its sticker, each seat's triangle
 * count, and in local versus a small key legend per board. The incoming trays are `TrayView`.
 * The score's digits stamp in when a win lands, unless reduced motion is on.
 */
import type Phaser from 'phaser';
import type { Match } from '../../logic/match.ts';
import type { Speed } from '../../logic/types.ts';
import type { Layout, Rect } from '../layout.ts';
import type { SeatInfo } from '../seats.ts';
import { drawCard, drawSprinklePanel } from './kit-shapes.ts';
import type { Palette } from './palette.ts';
import { labelStyle, popStyle } from './pop-text.ts';

/** How the versus HUD is set up. */
export interface VersusHudOptions {
  palette: Palette;
  reducedMotion: boolean;
  /** Who sits at each board. */
  seats: readonly SeatInfo[];
}

type Graphics = Phaser.GameObjects.Graphics;
type Text = Phaser.GameObjects.Text;

const CARD_DEPTH = 10;
const TEXT_DEPTH = 12;
const STAMP_MS = 320;
const STAMP_SCALE = 1.7;
const CARD_TILT_DEGREES = -2;
/** Mock proportions: the name is 30 in a 58-tall slot, the triangle count 30 in a 56-tall one. */
const NAME_SHARE = 0.52;
const COUNT_SHARE = 0.54;
const PACE_WORDS: Record<Speed, string> = { low: 'slow', medium: 'medium', high: 'fast' };
/** Key legends: the keys for moving and for turning, per board. */
const LEGENDS: readonly (readonly (readonly [readonly string[], string])[])[] = [
  [
    [['A', 'S', 'D'], 'move'],
    [['F', 'G'], 'turn'],
  ],
  [
    [['←', '↓', '→'], 'move'],
    [['K', 'L'], 'turn'],
  ],
];

/** The HUD for both seats and the space between the boards. */
export class VersusHud {
  private readonly scene: Phaser.Scene;
  private readonly options: VersusHudOptions;
  private readonly cards: Graphics;
  private readonly pairs: Graphics[];
  private readonly names: Text[];
  private readonly levels: Text[];
  private readonly nextLabels: Text[];
  private readonly counts: Text[];
  private readonly countLabels: Text[];
  private readonly score: Text;
  private readonly sticker: Text;
  private readonly sprinkle: Graphics;
  private legend: Text[] = [];
  private current: Layout | null = null;
  private pairKeys: string[];
  private shownScore = '';
  private pairRects: Rect[] = [];

  constructor(scene: Phaser.Scene, options: VersusHudOptions) {
    this.scene = scene;
    this.options = options;
    const seats = options.seats.map((_, index) => index);
    const text = (depth = TEXT_DEPTH) => scene.add.text(0, 0, '').setDepth(depth);
    this.sprinkle = scene.add.graphics().setDepth(CARD_DEPTH);
    this.cards = scene.add.graphics().setDepth(CARD_DEPTH + 1);
    this.pairs = seats.map(() => scene.add.graphics().setDepth(TEXT_DEPTH));
    this.pairKeys = seats.map(() => '');
    this.names = seats.map(() => text());
    this.levels = seats.map(() => text());
    this.nextLabels = seats.map(() => text().setText('next'));
    this.counts = seats.map(() => text());
    this.countLabels = seats.map(() => text());
    this.score = text();
    this.sticker = text();
  }

  /** Places and styles everything from the layout's versus rectangles. */
  layout(layout: Layout): void {
    const slots = layout.versus;
    if (!slots) return;
    this.current = layout;
    const { palette, seats } = this.options;
    const { unit } = slots;
    this.shownScore = '';
    this.pairKeys = this.pairKeys.map(() => '');
    this.drawScoreCard(slots.scoreCard, unit);
    this.cards.clear();
    drawCard(this.cards, palette, slots.sticker, 0, 3 * unit, 2 * unit);
    this.sticker.setStyle(labelStyle(palette, slots.labelPx));
    this.score.setStyle(popStyle(palette, slots.scoreText.height, palette.game.y));
    this.pairRects = [];
    seats.forEach((_, seat) => {
      this.layoutSeat(layout, seat);
    });
    this.placeLegends(slots.legends, unit);
  }

  /** Shows the names, levels, pairs, triangle counts and score. Call once per rendered frame. */
  sync(match: Match): void {
    const slots = this.current?.versus;
    if (!slots) return;
    this.options.seats.forEach((_, index) => {
      const playfield = match.seats[index];
      const handicap = match.handicaps[index];
      if (!playfield || !handicap) return;
      // The phone's miniature caption has no room for the pace.
      const short = this.current?.portrait && index === 1;
      this.levels[index]?.setText(
        short ? `level ${handicap.level}` : `level ${handicap.level}, ${PACE_WORDS[handicap.speed]} pace`,
      );
      this.counts[index]?.setText(String(playfield.trianglesLeft));
      this.drawPair(index, playfield.next.a, playfield.next.b);
      this.pairKeys[index] = `${playfield.next.a}${playfield.next.b}`;
    });
    this.showScore(match);
    this.sticker.setText(this.stickerText(match.config.winsNeeded, slots.scoreCard.width));
    this.placeSticker(slots.sticker);
  }

  /** Removes everything the HUD created. */
  destroy(): void {
    this.scene.tweens.killTweensOf(this.score);
    for (const object of [
      this.cards,
      this.sprinkle,
      this.score,
      this.sticker,
      ...this.pairs,
      ...this.names,
      ...this.levels,
      ...this.nextLabels,
      ...this.counts,
      ...this.countLabels,
      ...this.legend,
    ]) {
      object.destroy();
    }
  }

  private layoutSeat(layout: Layout, seat: number): void {
    const slots = layout.versus;
    const name = slots?.names[seat];
    const next = layout.nexts[seat];
    const count = slots?.triangles[seat];
    if (!slots || !name || !next || !count) return;
    const { palette, seats } = this.options;
    const info = seats[seat] as SeatInfo;
    const namePx = name.height * NAME_SHARE;
    const nameText = this.names[seat] as Text;
    nameText
      .setStyle(popStyle(palette, namePx, seat === 0 ? palette.game.y : palette.game.p))
      .setText(info.name)
      .setScale(1);
    fitWidth(nameText, name.width);
    nameText.setPosition(name.x, name.y);
    const level = this.levels[seat] as Text;
    level
      .setStyle(labelStyle(palette, slots.labelPx))
      .setPosition(name.x, name.y + namePx + (layout.portrait ? 6 : 14) * slots.unit);
    this.placeNext(next, seat, slots.labelPx, slots.unit);
    this.placeCount(count, seat, slots);
  }

  private placeNext(next: Rect, seat: number, labelPx: number, unit: number): void {
    const label = this.nextLabels[seat] as Text;
    if (next.width === 0) {
      label.setVisible(false);
      this.pairRects[seat] = next;
      return;
    }
    const size = Math.min(next.width / 2, 30 * unit);
    label.setVisible(true).setStyle(labelStyle(this.options.palette, labelPx)).setPosition(next.x, next.y);
    this.pairRects[seat] = { x: next.x, y: next.y + next.height - size, width: size * 2, height: size };
  }

  private placeCount(rect: Rect, seat: number, slots: NonNullable<Layout['versus']>): void {
    const { palette, seats } = this.options;
    const right = seat === 1;
    const number = this.counts[seat] as Text;
    const label = this.countLabels[seat] as Text;
    number
      .setStyle(popStyle(palette, Math.min(rect.height * COUNT_SHARE, rect.width * 0.36), palette.paper))
      .setOrigin(right ? 1 : 0, 0)
      .setPosition(right ? rect.x + rect.width : rect.x, rect.y);
    const who = seats[seat]?.name === 'you' ? 'your' : `${seats[seat]?.name}'s`;
    label
      .setStyle({
        ...labelStyle(palette, slots.labelPx),
        wordWrap: { width: rect.width },
        align: right ? 'right' : 'left',
      })
      .setText(this.current?.portrait ? (seats[seat]?.name ?? '') : `${who} triangles`)
      .setOrigin(right ? 1 : 0, 0)
      .setPosition(right ? rect.x + rect.width : rect.x, rect.y + rect.height * COUNT_SHARE + 6 * slots.unit);
  }

  private drawScoreCard(card: Rect, unit: number): void {
    const { palette } = this.options;
    this.sprinkle.setScale(unit).setRotation((CARD_TILT_DEGREES * Math.PI) / 180);
    this.sprinkle.setPosition(card.x + card.width / 2, card.y + card.height / 2);
    drawSprinklePanel(this.sprinkle, palette, card.width / unit, card.height / unit);
  }

  /** The score as "2–1", stamped in when it changes after the first showing. */
  private showScore(match: Match): void {
    const slots = this.current?.versus;
    if (!slots) return;
    const text = `${match.wins[0] ?? 0}–${match.wins[1] ?? 0}`;
    if (text === this.shownScore) return;
    const first = this.shownScore === '';
    this.shownScore = text;
    const box = slots.scoreText;
    this.score.setText(text).setScale(1);
    fitWidth(this.score, box.width);
    const rest = this.score.scale;
    this.score.setOrigin(0.5).setPosition(box.x + box.width / 2, box.y + box.height / 2);
    if (first || this.options.reducedMotion) return;
    this.scene.tweens.killTweensOf(this.score);
    this.score.setScale(rest * STAMP_SCALE);
    this.scene.tweens.add({ targets: this.score, scale: rest, duration: STAMP_MS, ease: 'Back.easeOut' });
  }

  private stickerText(winsNeeded: number, cardWidth: number): string {
    const slots = this.current?.versus;
    const narrow = slots ? cardWidth < 140 * slots.unit : false;
    return narrow ? `first to ${winsNeeded}` : `games won, first to ${winsNeeded}`;
  }

  private placeSticker(box: Rect): void {
    this.sticker.setScale(1).setOrigin(0.5);
    fitWidth(this.sticker, box.width * 0.92);
    this.sticker.setPosition(box.x + box.width / 2, box.y + box.height / 2);
  }

  /** Draws the next pair as two joined squares, only when its colours changed. */
  private drawPair(seat: number, a: keyof Palette['game'], b: keyof Palette['game']): void {
    const key = `${a}${b}`;
    const rect = this.pairRects[seat];
    const g = this.pairs[seat];
    if (!rect || !g || key === this.pairKeys[seat]) return;
    const { palette } = this.options;
    const size = rect.height;
    const outline = Math.max(2, size * 0.09);
    const shadow = Math.max(2, size * 0.12);
    g.clear();
    if (rect.width === 0) return;
    g.fillStyle(palette.ink).fillRect(rect.x + shadow, rect.y + shadow, size * 2, size);
    g.fillStyle(palette.game[a]).fillRect(rect.x, rect.y, size, size);
    g.fillStyle(palette.game[b]).fillRect(rect.x + size, rect.y, size, size);
    g.lineStyle(outline, palette.ink).strokeRect(rect.x, rect.y, size * 2, size);
    g.lineStyle(outline * 0.6, palette.ink).lineBetween(rect.x + size, rect.y, rect.x + size, rect.y + size);
  }

  /** One small legend per board when two people share a keyboard. */
  private placeLegends(rects: readonly Rect[], unit: number): void {
    for (const text of this.legend) text.destroy();
    this.legend = [];
    const { palette, seats } = this.options;
    if (!seats.every((seat) => seat.kind === 'human')) return;
    const style = labelStyle(palette, 11 * unit);
    const cap = 20 * unit;
    rects.forEach((rect, seat) => {
      (LEGENDS[seat] ?? []).forEach(([keys, action], row) => {
        const y = rect.y + row * (cap + 6 * unit);
        keys.forEach((glyph, col) => {
          const box = { x: rect.x + col * (cap + 3 * unit), y, width: cap, height: cap };
          drawCard(this.cards, palette, box, 0, 2 * unit, 1.5 * unit);
          this.legend.push(
            this.scene.add
              .text(box.x + cap / 2, y + cap / 2, glyph, style)
              .setOrigin(0.5)
              .setDepth(TEXT_DEPTH),
          );
        });
        const labelX = rect.x + keys.length * (cap + 3 * unit) + 3 * unit;
        this.legend.push(
          this.scene.add
            .text(labelX, y + cap / 2, action, style)
            .setOrigin(0, 0.5)
            .setDepth(TEXT_DEPTH),
        );
      });
    });
  }
}

/** Shrinks `text` to fit `maxWidth` pixels, never enlarging it. */
function fitWidth(text: Text, maxWidth: number): void {
  text.setScale(Math.min(1, maxWidth / Math.max(1, text.width)));
}
