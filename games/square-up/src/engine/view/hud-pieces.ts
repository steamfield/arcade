/**
 * Small pieces the solo HUD, the versus HUD and the incoming trays share: the next pair as two
 * joined squares, a single junk square, and shrinking a text to a width. Flat shapes with a hard ink
 * shadow and an ink outline, carrying the colour marks under high contrast (`colour-mark.ts`).
 */
import type Phaser from 'phaser';
import type { Colour } from '../../logic/types.ts';
import { fillMark } from './colour-mark.ts';
import type { Palette } from './palette.ts';

type Graphics = Phaser.GameObjects.Graphics;

/** Outline and hard-shadow thickness as shares of a chip square's side, with a 2 px floor. */
const OUTLINE_SHARE = 0.09;
const PAIR_SHADOW_SHARE = 0.12;
const JUNK_SHADOW_SHARE = 0.1;
const DIVIDER_SHARE = 0.6;

/** Draws the next pair as two joined `size` squares with their top-left at (x, y). Clears `g` first. */
export function drawPairChip(
  g: Graphics,
  palette: Palette,
  at: { x: number; y: number },
  size: number,
  a: Colour,
  b: Colour,
): void {
  const { x, y } = at;
  const outline = Math.max(2, size * OUTLINE_SHARE);
  const shadow = Math.max(2, size * PAIR_SHADOW_SHARE);
  g.clear();
  g.fillStyle(palette.ink).fillRect(x + shadow, y + shadow, size * 2, size);
  g.fillStyle(palette.game[a]).fillRect(x, y, size, size);
  g.fillStyle(palette.game[b]).fillRect(x + size, y, size, size);
  fillMark(g, palette, a, { x: x + size / 2, y: y + size / 2 }, size);
  fillMark(g, palette, b, { x: x + size * 1.5, y: y + size / 2 }, size);
  g.lineStyle(outline, palette.ink).strokeRect(x, y, size * 2, size);
  g.lineStyle(outline * DIVIDER_SHARE, palette.ink).lineBetween(x + size, y, x + size, y + size);
}

/** Draws one junk square of side `size` centred on the graphics origin. Clears `g` first. */
export function drawJunkSquare(g: Graphics, palette: Palette, size: number, colour: Colour): void {
  const outline = Math.max(2, size * OUTLINE_SHARE);
  const shadow = Math.max(2, size * JUNK_SHADOW_SHARE);
  const half = size / 2;
  g.clear();
  g.fillStyle(palette.ink).fillRect(-half + shadow, -half + shadow, size, size);
  g.fillStyle(palette.game[colour]).fillRect(-half, -half, size, size);
  fillMark(g, palette, colour, { x: 0, y: 0 }, size);
  g.lineStyle(outline, palette.ink).strokeRect(-half, -half, size, size);
}

/** Shrinks `text` to fit `maxWidth` pixels, never enlarging it. */
export function fitWidth(text: Phaser.GameObjects.Text, maxWidth: number): void {
  text.setScale(Math.min(1, maxWidth / Math.max(1, text.width)));
}
