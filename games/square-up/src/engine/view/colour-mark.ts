/**
 * The small ink marks that tell the game colours apart without hue, for the high-contrast palette:
 * none for yellow, a centre dot for pink, a horizontal bar for violet. Pure geometry, so the
 * canvas-drawn cell textures and the Phaser-drawn chips and trays place the same mark.
 */
import type Phaser from 'phaser';
import type { Colour } from '../../logic/types.ts';
import { css, type Palette } from './palette.ts';

/** A mark centred on a shape, sized from the shape's side: a dot of `radius`, or a bar `width` by `height`. */
export type ColourMark = { kind: 'dot'; radius: number } | { kind: 'bar'; width: number; height: number };

/** Dot radius and bar size as shares of the side of the shape they sit in. */
const DOT_RADIUS = 0.15;
const BAR_WIDTH = 0.55;
const BAR_HEIGHT = 0.17;

/** The mark for `colour` inside a shape `side` pixels across, or null when the palette has none or yellow is asked for. */
export function colourMark(palette: Palette, colour: Colour, side: number): ColourMark | null {
  if (!palette.marks) return null;
  if (colour === 'p') return { kind: 'dot', radius: side * DOT_RADIUS };
  if (colour === 'v') return { kind: 'bar', width: side * BAR_WIDTH, height: side * BAR_HEIGHT };
  return null;
}

/** Fills `colour`'s mark in ink at `alpha`, centred on (x, y), on a canvas. Draws nothing when there is no mark. */
export function paintMark(
  ctx: CanvasRenderingContext2D,
  palette: Palette,
  colour: Colour,
  centre: { x: number; y: number },
  side: number,
  alpha = 1,
): void {
  const mark = colourMark(palette, colour, side);
  if (!mark) return;
  ctx.save();
  ctx.globalAlpha = alpha;
  ctx.setLineDash([]);
  ctx.fillStyle = css(palette.ink);
  ctx.beginPath();
  if (mark.kind === 'dot') ctx.arc(centre.x, centre.y, mark.radius, 0, Math.PI * 2);
  else ctx.rect(centre.x - mark.width / 2, centre.y - mark.height / 2, mark.width, mark.height);
  ctx.fill();
  ctx.restore();
}

/** Fills `colour`'s mark in ink, centred on (x, y), on a Phaser graphics object. Draws nothing when there is no mark. */
export function fillMark(
  g: Phaser.GameObjects.Graphics,
  palette: Palette,
  colour: Colour,
  centre: { x: number; y: number },
  side: number,
): void {
  const mark = colourMark(palette, colour, side);
  if (!mark) return;
  g.fillStyle(palette.ink);
  if (mark.kind === 'dot') g.fillCircle(centre.x, centre.y, mark.radius);
  else g.fillRect(centre.x - mark.width / 2, centre.y - mark.height / 2, mark.width, mark.height);
}
