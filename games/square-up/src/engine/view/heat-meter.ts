/**
 * The heat meter under the score: five segments that light pink with the streak, a yellow bar under
 * them that drains until the streak window closes, and beside them a small "streak" label over the
 * multiplier ("x1.75"), shown only while a streak counts. Flat Memphis shapes like the kit (ink
 * outlines, hard ink shadows). A segment that lights is drawn larger for one frame; under reduced
 * motion nothing pops. It reads logic state and never writes it.
 */
import type Phaser from 'phaser';
import { MAX_STREAK, type StreakState, streakAt, streakWindow } from '../../logic/scoring.ts';
import type { Speed } from '../../logic/types.ts';
import { MIN_LABEL_CSS_PX, type Rect } from '../layout.ts';
import type { Palette } from './palette.ts';
import { labelStyle, popStyle } from './pop-text.ts';

/** How a meter is set up. */
export interface HeatMeterOptions {
  palette: Palette;
  /** Skip the pop. */
  reducedMotion: boolean;
  depth: number;
}

/** Where the meter goes and how big it is drawn, in screen pixels. */
export interface HeatPlacement {
  /** Left edge and top of the segment row. */
  x: number;
  y: number;
  /** Width of the segment row and the bar. */
  width: number;
  /** Height of one segment; the bar and gaps scale from it. */
  segment: number;
  /** The furthest right the text beside the segments may reach; it hides when it would pass it. */
  textRight: number;
  /** Size of the "streak" label; the multiplier is drawn a little larger. */
  labelPx: number;
  /** True when the label sits on the sky (the phone's row), false on the stats card. */
  onGround: boolean;
}

/** The score's number and label, which the meter sits under. */
export interface ScoreTexts {
  number: Phaser.GameObjects.Text;
  label: Phaser.GameObjects.Text;
}

/** What the HUD knows about where it is drawing. */
export interface HeatContext {
  /** True for the landscape stats card, false for the phone's row of numbers. */
  stacked: boolean;
  cell: number;
  /** Pixels per mock unit on the card. */
  unit: number;
  pixelRatio: number;
  /** The label scale the HUD applied to fit its row. */
  fit: number;
  /** The right edge of the HUD rectangle. */
  right: number;
}

/** Segment height as a share of a board cell, and the phone's floor in CSS pixels. */
const SEGMENT_CELLS = 0.3;
const MIN_SEGMENT_CSS_PX = 8;
/** The card's meter width and right-hand inset, in mock units. */
const CARD_METER_WIDTH = 112;
const CARD_INSET = 14;
const CARD_LABEL_PX = 13;
/** The phone row's meter width in board cells, so it holds still while the score's digits change. */
const ROW_METER_CELLS = 2.5;
/** The bar's height and the gap above it, as shares of a segment's height. */
const BAR_SHARE = 0.45;
const BAR_GAP_SHARE = 0.3;
/** Gap between segments as a share of one segment's width. */
const SEGMENT_GAP = 0.25;
/** How much larger a newly lit segment is drawn on its pop frame. */
const POP_GROWTH = 0.35;
const MULTIPLIER_TO_LABEL = 1.25;

/**
 * Where the meter goes under the score: below its label with a gap of at least half the label's
 * height. Its width never follows the score text: a fixed width on the card, and a fixed number of
 * board cells in the phone's row, cut short only where the HUD rectangle ends.
 */
export function heatPlacementUnder(score: ScoreTexts, context: HeatContext): HeatPlacement {
  const { label, number } = score;
  const labelHeight = label.height * context.fit;
  const y = label.y + labelHeight * 1.5;
  if (context.stacked) {
    return {
      x: number.x,
      y,
      width: CARD_METER_WIDTH * context.unit,
      segment: context.cell * SEGMENT_CELLS,
      textRight: context.right - CARD_INSET * context.unit,
      labelPx: Math.max(MIN_LABEL_CSS_PX * context.pixelRatio, CARD_LABEL_PX * context.unit),
      onGround: false,
    };
  }
  return {
    x: number.x,
    y,
    width: Math.max(0, Math.min(context.cell * ROW_METER_CELLS, context.right - number.x)),
    segment: Math.max(MIN_SEGMENT_CSS_PX * context.pixelRatio, context.cell * SEGMENT_CELLS),
    textRight: context.right,
    labelPx: Math.max(MIN_LABEL_CSS_PX * context.pixelRatio, labelHeight * 0.8),
    onGround: true,
  };
}

/** The streak's multiplier as the meter writes it: "x1.25" for streak 1, "x2" for 4. */
export function multiplierText(streak: number): string {
  return `x${(4 + streak) / 4}`;
}

/** One seat's heat meter. */
export class HeatMeter {
  private readonly options: HeatMeterOptions;
  private readonly graphics: Phaser.GameObjects.Graphics;
  private readonly label: Phaser.GameObjects.Text;
  private readonly multiplier: Phaser.GameObjects.Text;
  private placement: HeatPlacement = { x: 0, y: 0, width: 0, segment: 0, textRight: 0, labelPx: 0, onGround: false };
  private visible = true;
  /** What was last drawn: the lit count, the bar fill in pixels and the popping segment. */
  private readonly shown = { lit: -1, fill: -1, popping: -1 };
  /** The streak the multiplier text was last set for. */
  private textStreak = -1;
  /** The streak the meter has caught up with (-1 before the first frame); a higher one pops its new segment once. */
  private seenStreak = -1;

  constructor(scene: Phaser.Scene, options: HeatMeterOptions) {
    this.options = options;
    this.graphics = scene.add.graphics().setDepth(options.depth);
    this.label = scene.add.text(0, 0, 'streak').setDepth(options.depth);
    this.multiplier = scene.add.text(0, 0, '').setDepth(options.depth);
  }

  /**
   * Places and sizes the meter. The HUD calls this on every frame its score counts up, so the texts
   * are restyled (which re-rasterises them) only when their size or ground changed.
   */
  place(placement: HeatPlacement): void {
    const last = this.placement;
    if (samePlacement(last, placement)) return;
    const { palette } = this.options;
    if (placement.labelPx !== last.labelPx || placement.onGround !== last.onGround) {
      const colour = placement.onGround ? palette.groundText : palette.ink;
      this.label.setStyle(labelStyle(palette, placement.labelPx, colour));
      this.multiplier.setStyle(popStyle(palette, placement.labelPx * MULTIPLIER_TO_LABEL, palette.game.p));
    }
    this.placement = placement;
    this.forget();
  }

  /** Shows or hides the meter and its text. */
  setVisible(visible: boolean): void {
    this.visible = visible;
    this.graphics.setVisible(visible);
    this.forget();
  }

  /** Forgets what was drawn, so the next `sync` draws again. */
  private forget(): void {
    this.shown.lit = -1;
    this.shown.fill = -1;
    this.shown.popping = -1;
  }

  /** Draws the streak as it stands at `tick`. Call once per rendered frame. */
  sync(state: StreakState, tick: number, speed: Speed): void {
    const lit = streakAt(state, tick);
    const window = streakWindow(speed);
    const left = Math.min(window, Math.max(0, state.expiresAt - tick));
    const fill = Math.round((this.placement.width * left) / window);
    const popping = !this.options.reducedMotion && this.seenStreak >= 0 && lit > this.seenStreak ? lit - 1 : -1;
    this.seenStreak = lit;
    if (lit === this.shown.lit && fill === this.shown.fill && popping === this.shown.popping) return;
    this.shown.lit = lit;
    this.shown.fill = fill;
    this.shown.popping = popping;
    this.draw();
    this.placeText(lit);
  }

  /** Removes the meter. */
  destroy(): void {
    this.graphics.destroy();
    this.label.destroy();
    this.multiplier.destroy();
  }

  /** Puts "streak" over the multiplier beside the segments, hidden at 0 or when it would not fit. */
  private placeText(lit: number): void {
    const { x, y, width, segment, textRight } = this.placement;
    if (lit !== this.textStreak) {
      this.textStreak = lit;
      this.multiplier.setText(multiplierText(lit));
    }
    const left = x + width + segment * 0.6;
    const fits = left + Math.max(this.label.width, this.multiplier.width) <= textRight;
    const show = this.visible && lit > 0 && fits;
    this.label.setPosition(left, y - this.label.height * 0.5).setVisible(show);
    this.multiplier.setPosition(left, y + this.label.height * 0.55).setVisible(show);
  }

  private draw(): void {
    const { palette } = this.options;
    const { x, y, width, segment } = this.placement;
    const g = this.graphics;
    g.clear();
    if (width <= 0 || segment <= 0) return;
    const line = Math.max(1.5, segment * 0.12);
    const shadow = shadowFor(segment);
    const segmentWidth = width / (MAX_STREAK + (MAX_STREAK - 1) * SEGMENT_GAP);
    for (let i = 0; i < MAX_STREAK; i++) {
      const grow = i === this.shown.popping ? 1 + POP_GROWTH : 1;
      const w = segmentWidth * grow;
      const h = segment * grow;
      const left = x + i * segmentWidth * (1 + SEGMENT_GAP) - (w - segmentWidth) / 2;
      const colour = i < this.shown.lit ? palette.game.p : palette.paper;
      box(g, palette, { x: left, y: y - (h - segment) / 2, width: w, height: h }, colour, line, shadow);
    }
    const bar = { x, y: y + segment * (1 + BAR_GAP_SHARE), width, height: segment * BAR_SHARE };
    box(g, palette, bar, palette.paper, line, shadow);
    if (this.shown.fill > 0) {
      g.fillStyle(palette.game.y).fillRect(bar.x, bar.y, this.shown.fill, bar.height);
      g.lineStyle(line, palette.ink).strokeRect(bar.x, bar.y, bar.width, bar.height);
    }
  }
}

/** True when two placements put the meter in the same spot at the same sizes. */
function samePlacement(a: HeatPlacement, b: HeatPlacement): boolean {
  return (
    a.x === b.x &&
    a.y === b.y &&
    a.width === b.width &&
    a.segment === b.segment &&
    a.textRight === b.textRight &&
    a.labelPx === b.labelPx &&
    a.onGround === b.onGround
  );
}

/** The hard shadow's offset for a segment height. */
function shadowFor(segment: number): number {
  return Math.max(2, segment * 0.2);
}

/** A flat box with a hard ink shadow down and right and an ink outline. */
function box(
  g: Phaser.GameObjects.Graphics,
  palette: Palette,
  rect: Rect,
  fill: number,
  line: number,
  shadow: number,
): void {
  g.fillStyle(palette.ink).fillRect(rect.x + shadow, rect.y + shadow, rect.width, rect.height);
  g.fillStyle(fill).fillRect(rect.x, rect.y, rect.width, rect.height);
  g.lineStyle(line, palette.ink).strokeRect(rect.x, rect.y, rect.width, rect.height);
}
