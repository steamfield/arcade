/**
 * The heat meter on the score card: five segments that light pink with the streak, over a yellow
 * bar that drains until the streak window closes. Flat Memphis shapes like the rest of the HUD (ink
 * outlines, hard ink shadows). A segment that lights is drawn a little larger for one frame; under
 * reduced motion nothing pops. It reads logic state and never writes it.
 */
import type Phaser from 'phaser';
import { MAX_STREAK, type StreakState, streakAt, streakWindow } from '../../logic/scoring.ts';
import type { Speed } from '../../logic/types.ts';
import type { Rect } from '../layout.ts';
import type { Palette } from './palette.ts';

/** How a meter is set up. */
export interface HeatMeterOptions {
  palette: Palette;
  /** Skip the pop. */
  reducedMotion: boolean;
  depth: number;
}

/** Shares of the meter's height: the segment row on top, a gap, then the drain bar. */
const SEGMENT_SHARE = 0.5;
const GAP_SHARE = 0.12;
/** Gap between segments as a share of one segment's width. */
const SEGMENT_GAP = 0.25;
/** How much larger a newly lit segment is drawn on its pop frame. */
const POP_GROWTH = 0.35;

/** The streak and drain the meter last drew, so an unchanged frame redraws nothing. */
interface Shown {
  lit: number;
  /** Bar fill in whole pixels. */
  fill: number;
  popping: number;
}

/** One seat's heat meter. */
export class HeatMeter {
  private readonly options: HeatMeterOptions;
  private readonly graphics: Phaser.GameObjects.Graphics;
  private rect: Rect = { x: 0, y: 0, width: 0, height: 0 };
  private shown: Shown = { lit: -1, fill: -1, popping: -1 };
  /** The streak the meter has caught up with (-1 before the first frame); a higher one pops its new segment once. */
  private seenStreak = -1;

  constructor(scene: Phaser.Scene, options: HeatMeterOptions) {
    this.options = options;
    this.graphics = scene.add.graphics().setDepth(options.depth);
  }

  /** Places the meter in a rectangle, in screen pixels. */
  place(rect: Rect): void {
    this.rect = rect;
    this.shown = { lit: -1, fill: -1, popping: -1 };
  }

  /** Shows or hides the meter. */
  setVisible(visible: boolean): void {
    this.graphics.setVisible(visible);
  }

  /** Draws the streak as it stands at `tick`. Call once per rendered frame. */
  sync(state: StreakState, tick: number, speed: Speed): void {
    const lit = streakAt(state, tick);
    const left = Math.max(0, state.expiresAt - tick);
    const fill = Math.round((this.rect.width * Math.min(left, streakWindow(speed))) / streakWindow(speed));
    const popping = !this.options.reducedMotion && this.seenStreak >= 0 && lit > this.seenStreak ? lit - 1 : -1;
    this.seenStreak = lit;
    if (lit === this.shown.lit && fill === this.shown.fill && popping === this.shown.popping) return;
    this.shown = { lit, fill, popping };
    this.draw();
  }

  /** Removes the meter. */
  destroy(): void {
    this.graphics.destroy();
  }

  private draw(): void {
    const { palette } = this.options;
    const { x, y, width, height } = this.rect;
    const g = this.graphics;
    g.clear();
    if (width <= 0 || height <= 0) return;
    const line = Math.max(1.5, height * 0.08);
    const shadow = Math.max(2, height * 0.1);
    const segmentHeight = height * SEGMENT_SHARE;
    const segmentWidth = width / (MAX_STREAK + (MAX_STREAK - 1) * SEGMENT_GAP);
    for (let i = 0; i < MAX_STREAK; i++) {
      const grow = i === this.shown.popping ? 1 + POP_GROWTH : 1;
      const w = segmentWidth * grow;
      const h = segmentHeight * grow;
      const left = x + i * segmentWidth * (1 + SEGMENT_GAP) - (w - segmentWidth) / 2;
      const top = y + (segmentHeight - h) / 2;
      const colour = i < this.shown.lit ? palette.game.p : palette.paper;
      box(g, palette, { x: left, y: top, width: w, height: h }, colour, line, shadow);
    }
    const barTop = y + height * (SEGMENT_SHARE + GAP_SHARE);
    const bar = { x, y: barTop, width, height: height - (barTop - y) };
    box(g, palette, bar, palette.paper, line, shadow);
    if (this.shown.fill > 0) {
      g.fillStyle(palette.game.y).fillRect(x, barTop, this.shown.fill, bar.height);
      g.lineStyle(line, palette.ink).strokeRect(x, barTop, width, bar.height);
    }
  }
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
