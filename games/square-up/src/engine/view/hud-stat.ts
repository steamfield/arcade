/**
 * One HUD number with its small label: the number counts up to each new value with a brief scale
 * pop, as wall-time visual state only.
 */
import type Phaser from 'phaser';
import type { Palette } from './palette.ts';
import { labelStyle, popStyle } from './pop-text.ts';

type Text = Phaser.GameObjects.Text;

const COUNT_UP_MS = 450;
const POP_SCALE = 0.25;

/** One number with its label that counts up to new values. */
export class Stat {
  readonly number: Text;
  readonly label: Text;
  private target = Number.NaN;
  private from = 0;
  private shownNumber = Number.NaN;
  private changedAtMs = Number.NEGATIVE_INFINITY;

  constructor(scene: Phaser.Scene, labelText: string, depth: number) {
    this.number = scene.add.text(0, 0, '0').setDepth(depth);
    this.label = scene.add.text(0, 0, labelText).setDepth(depth);
  }

  /** Re-styles both texts: the number's size and fill, and the label's size and colour (ink on a card, ground text on the sky). */
  style(palette: Palette, look: { numberPx: number; labelPx: number; fill: number; labelColour: number }): void {
    this.number.setStyle(popStyle(palette, look.numberPx, look.fill));
    this.label.setStyle(labelStyle(palette, look.labelPx, look.labelColour));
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
    // Compare the number first, so a frame that shows the same value formats no string.
    const shown = Math.round(this.shownValue(nowMs));
    if (shown === this.shownNumber) return false;
    this.shownNumber = shown;
    this.number.setText(shown.toLocaleString('en-US'));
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

  /** Removes both texts. */
  destroy(): void {
    this.number.destroy();
    this.label.destroy();
  }
}
