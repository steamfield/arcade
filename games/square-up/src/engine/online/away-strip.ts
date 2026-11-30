/**
 * The strip the play scene shows across the rival's board while their tab is hidden: a paper card
 * with an ink border and hard shadow, like the tutorial strip, holding one line. It sits over the
 * rival's board because that board is frozen while it shows, and stays inside the canvas.
 */
import type Phaser from 'phaser';
import type { Layout } from '../layout.ts';
import { drawCard } from '../view/kit-shapes.ts';
import type { Palette } from '../view/palette.ts';
import { labelStyle } from '../view/pop-text.ts';

const DEPTH = 21;
/** CSS pixels: text size, padding round the text, shadow and border, and the canvas margin. */
const TEXT_PX = 15;
const PAD_X = 14;
const PAD_Y = 9;
const SHADOW = 4;
const BORDER = 2.5;
const MARGIN = 12;

/** The rival-away strip. Hidden until `show` gets a line. */
export class AwayStrip {
  private readonly card: Phaser.GameObjects.Graphics;
  private readonly text: Phaser.GameObjects.Text;
  private readonly palette: Palette;
  private layoutNow: Layout | null = null;
  private shown: string | null = null;

  constructor(scene: Phaser.Scene, palette: Palette) {
    this.palette = palette;
    this.card = scene.add.graphics().setDepth(DEPTH).setVisible(false);
    this.text = scene.add
      .text(0, 0, '')
      .setDepth(DEPTH + 1)
      .setOrigin(0.5)
      .setVisible(false);
  }

  layout(layout: Layout): void {
    this.layoutNow = layout;
    this.draw();
  }

  /** Shows `line`, or hides the strip with null. Cheap to call every frame with the same line. */
  show(line: string | null): void {
    if (line === this.shown) return;
    this.shown = line;
    this.draw();
  }

  destroy(): void {
    this.card.destroy();
    this.text.destroy();
  }

  private draw(): void {
    const layout = this.layoutNow;
    const board = layout?.boards[1] ?? layout?.boards[0];
    const visible = this.shown !== null && !!layout && !!board;
    this.card.setVisible(visible).clear();
    this.text.setVisible(visible);
    if (!visible || !layout || !board || this.shown === null) return;
    const unit = layout.viewport.pixelRatio;
    const margin = MARGIN * unit;
    this.text
      .setText(this.shown)
      .setStyle(labelStyle(this.palette, TEXT_PX * unit))
      .setScale(1);
    const room = layout.viewport.width - 2 * margin - SHADOW * unit;
    const width = Math.min(this.text.width + 2 * PAD_X * unit, room);
    this.text.setScale(Math.min(1, (width - 2 * PAD_X * unit) / Math.max(1, this.text.width)));
    const height = this.text.height * this.text.scaleY + 2 * PAD_Y * unit;
    const centreX = Math.min(Math.max(board.x + board.width / 2, margin + width / 2), margin + room - width / 2);
    const centreY = board.y + board.height / 2;
    const rect = { x: centreX - width / 2, y: centreY - height / 2, width, height };
    drawCard(this.card, this.palette, rect, 0, SHADOW * unit, Math.max(2, BORDER * unit));
    this.text.setPosition(centreX, centreY);
  }
}
