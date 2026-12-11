/**
 * The versus match's HUD: each seat's name over its level and pace, its next pair, the tilted
 * sprinkle card between the boards with the games score and its sticker, each seat's triangle
 * count, and in local versus a small key legend per board. The incoming trays are `TrayView`.
 * The score's digits stamp in when a win lands, unless reduced motion is on.
 */
import type Phaser from 'phaser';
import type { Match } from '../../logic/match.ts';
import type { Colour, Speed } from '../../logic/types.ts';
import type { PairPose } from '../../net/pose.ts';
import type { Layout, Rect } from '../layout.ts';
import type { SeatInfo } from '../seats.ts';
import { drawPairChip, fitWidth } from './hud-pieces.ts';
import { bakeSprinklePanel, drawCard } from './kit-shapes.ts';
import type { Palette } from './palette.ts';
import { labelStyle, popStyle } from './pop-text.ts';
import { nextChipColours } from './rival-pair.ts';
import { drawKeyLegends } from './versus-legend.ts';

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
/** Under every card at CARD_DEPTH, the incoming trays' included, since it is made after them. */
const SPRINKLE_DEPTH = CARD_DEPTH - 1;
let sprinkleSerial = 0;
const TEXT_DEPTH = 12;
const STAMP_MS = 320;
const STAMP_SCALE = 1.7;
const CARD_TILT_DEGREES = -2;
/** Mock proportions: the name is 30 in a 58-tall slot, the triangle count 30 in a 56-tall one. */
const NAME_SHARE = 0.52;
const COUNT_SHARE = 0.54;
const PACE_WORDS: Record<Speed, string> = { low: 'slow', medium: 'medium', high: 'fast' };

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
  /** The sprinkle card, baked once per layout. */
  private sprinkle: { image: Phaser.GameObjects.Image; texture: Phaser.Textures.CanvasTexture } | null = null;
  private legend: Text[] = [];
  private current: Layout | null = null;
  /** What each seat's texts and pair last showed, so `sync` builds no string for an unchanged value. */
  private readonly seen: SeatShown[];
  /** The wins and wins needed the score and sticker last showed; -1 forces a redraw. */
  private readonly shownWins = [-1, -1];
  private shownWinsNeeded = -1;
  private pairRects: Rect[] = [];

  constructor(scene: Phaser.Scene, options: VersusHudOptions) {
    this.scene = scene;
    this.options = options;
    const seats = options.seats.map((_, index) => index);
    const text = (depth = TEXT_DEPTH) => scene.add.text(0, 0, '').setDepth(depth);
    this.cards = scene.add.graphics().setDepth(CARD_DEPTH + 1);
    this.pairs = seats.map(() => scene.add.graphics().setDepth(TEXT_DEPTH));
    this.seen = seats.map(() => ({ level: -1, speed: '', triangles: -1, a: '', b: '' }));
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
    this.forgetShown();
    this.drawScoreCard(slots.scoreCard, unit);
    this.cards.clear();
    drawCard(this.cards, palette, slots.sticker, 0, 3 * unit, 2 * unit);
    this.sticker.setStyle(labelStyle(palette, slots.labelPx));
    this.score.setStyle(popStyle(palette, slots.scoreText.height, palette.game.y));
    this.pairRects = [];
    seats.forEach((_, seat) => {
      this.layoutSeat(layout, seat);
    });
    this.placeLegends(layout);
  }

  /** Shows the names, levels, pairs, triangle counts and score. Call once per rendered frame. */
  sync(match: Match, rivalPair: PairPose | null): void {
    const current = this.current;
    if (!current?.versus) return;
    for (let index = 0; index < this.seen.length; index++) {
      const playfield = match.seats[index];
      const handicap = match.handicaps[index];
      const seen = this.seen[index];
      if (!playfield || !handicap || !seen) continue;
      if (handicap.level !== seen.level || handicap.speed !== seen.speed) {
        seen.level = handicap.level;
        seen.speed = handicap.speed;
        // The phone's miniature caption has no room for the pace.
        const short = current.portrait && index === 1;
        this.levels[index]?.setText(
          short ? `level ${handicap.level}` : `level ${handicap.level}, ${PACE_WORDS[handicap.speed]} pace`,
        );
      }
      if (playfield.trianglesLeft !== seen.triangles) {
        seen.triangles = playfield.trianglesLeft;
        this.counts[index]?.setText(String(playfield.trianglesLeft));
      }
      const next = nextChipColours(playfield, rivalPair);
      this.drawPair(index, next.a, next.b);
    }
    this.showScore(match);
    this.showSticker(match.config.winsNeeded);
  }

  /** Forgets everything `sync` last showed, so the next one draws it all again. */
  private forgetShown(): void {
    for (const seen of this.seen) {
      seen.level = -1;
      seen.speed = '';
      seen.triangles = -1;
      seen.a = '';
      seen.b = '';
    }
    this.shownWins[0] = -1;
    this.shownWins[1] = -1;
    this.shownWinsNeeded = -1;
  }

  /** Removes everything the HUD created. */
  destroy(): void {
    this.scene.tweens.killTweensOf(this.score);
    for (const object of [
      this.cards,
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
    this.dropSprinkle();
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
      .setStyle(labelStyle(palette, slots.labelPx, palette.groundText))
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
    const { palette } = this.options;
    label
      .setVisible(true)
      .setStyle(labelStyle(palette, labelPx, palette.groundText))
      .setPosition(next.x, next.y);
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
      .setStyle({ ...labelStyle(palette, slots.labelPx, palette.groundText), align: right ? 'right' : 'left' })
      .setText(this.current?.portrait ? (seats[seat]?.name ?? '') : `${who} triangles`)
      .setScale(1)
      .setOrigin(right ? 1 : 0, 0)
      .setPosition(right ? rect.x + rect.width : rect.x, rect.y + rect.height * COUNT_SHARE + 6 * slots.unit);
    // Too wide for one line: break before "triangles", and shrink only if a line still does not fit.
    if (label.width > rect.width && !this.current?.portrait) label.setText(`${who}\ntriangles`);
    fitWidth(label, rect.width);
  }

  private drawScoreCard(card: Rect, unit: number): void {
    this.dropSprinkle();
    const key = `su-versus-card-${sprinkleSerial++}`;
    const { texture, originX, originY } = bakeSprinklePanel(
      this.scene,
      key,
      this.options.palette,
      card.width / unit,
      card.height / unit,
      unit,
    );
    const image = this.scene.add
      .image(card.x + card.width / 2, card.y + card.height / 2, texture)
      .setOrigin(originX, originY)
      .setRotation((CARD_TILT_DEGREES * Math.PI) / 180)
      .setDepth(SPRINKLE_DEPTH);
    this.sprinkle = { image, texture };
  }

  private dropSprinkle(): void {
    if (!this.sprinkle) return;
    this.sprinkle.image.destroy();
    this.scene.textures.remove(this.sprinkle.texture);
    this.sprinkle = null;
  }

  /** The score as "2–1", stamped in when it changes after the first showing. */
  private showScore(match: Match): void {
    const slots = this.current?.versus;
    const [left = 0, right = 0] = match.wins;
    if (!slots || (left === this.shownWins[0] && right === this.shownWins[1])) return;
    const first = this.shownWins[0] === -1;
    this.shownWins[0] = left;
    this.shownWins[1] = right;
    const box = slots.scoreText;
    this.score.setText(`${left}–${right}`).setScale(1);
    fitWidth(this.score, box.width);
    const rest = this.score.scale;
    this.score.setOrigin(0.5).setPosition(box.x + box.width / 2, box.y + box.height / 2);
    if (first || this.options.reducedMotion) return;
    this.scene.tweens.killTweensOf(this.score);
    this.score.setScale(rest * STAMP_SCALE);
    this.scene.tweens.add({ targets: this.score, scale: rest, duration: STAMP_MS, ease: 'Back.easeOut' });
  }

  /**
   * The "games won, first to 3" sticker, shortened to "first to 3" when the long form would have to
   * shrink under the label size; placed only when the target changes.
   */
  private showSticker(winsNeeded: number): void {
    const slots = this.current?.versus;
    if (!slots || winsNeeded === this.shownWinsNeeded) return;
    this.shownWinsNeeded = winsNeeded;
    const box = slots.sticker;
    this.sticker.setScale(1).setOrigin(0.5).setText(`games won, first to ${winsNeeded}`);
    if (this.sticker.width > box.width * 0.92) this.sticker.setText(`first to ${winsNeeded}`);
    fitWidth(this.sticker, box.width * 0.92);
    this.sticker.setPosition(box.x + box.width / 2, box.y + box.height / 2);
  }

  /** Draws the next pair as two joined squares, only when its colours changed. */
  private drawPair(seat: number, a: Colour, b: Colour): void {
    const rect = this.pairRects[seat];
    const g = this.pairs[seat];
    const seen = this.seen[seat];
    if (!rect || !g || !seen || (a === seen.a && b === seen.b)) return;
    seen.a = a;
    seen.b = b;
    if (rect.width === 0) g.clear();
    else drawPairChip(g, this.options.palette, rect, rect.height, a, b);
  }

  /** One small legend per board when two people share a keyboard. */
  private placeLegends(layout: Layout): void {
    for (const text of this.legend) text.destroy();
    const { palette, seats } = this.options;
    const local = seats.every((seat) => seat.kind === 'human');
    this.legend = local ? drawKeyLegends(this.scene, this.cards, palette, layout, TEXT_DEPTH) : [];
  }
}

/** What a seat's texts and next pair last showed; -1 and '' mean nothing yet. */
interface SeatShown {
  level: number;
  speed: Speed | '';
  triangles: number;
  a: Colour | '';
  b: Colour | '';
}
