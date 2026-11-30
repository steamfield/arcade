/**
 * The game's lettering: the two typefaces, loading them before anything is drawn, and the "pop"
 * style from the mocks (a filled face with a thick ink outline and a hard ink shadow).
 */
import type Phaser from 'phaser';
import { css, type Palette } from './palette.ts';

/** The display face: numbers, names and callouts. */
export const DISPLAY_FONT = '"Dela Gothic One"';
/** The label face, set in lower case at weight 600. */
export const LABEL_FONT = 'Archivo';

/**
 * Resolves once both faces are ready to draw, so no text is rasterised in a fallback font.
 *
 * @throws {Error} When the browser reports a face failed to load.
 */
export async function loadFonts(): Promise<void> {
  await Promise.all([document.fonts.load(`400 32px ${DISPLAY_FONT}`), document.fonts.load(`600 16px ${LABEL_FONT}`)]);
  if (!document.fonts.check(`400 32px ${DISPLAY_FONT}`) || !document.fonts.check(`600 16px ${LABEL_FONT}`)) {
    throw new Error('loadFonts: the game fonts did not load');
  }
}

/** Outline and shadow thickness as a share of the font size. */
const POP_STROKE = 0.16;
const POP_SHADOW = 0.09;

/** A display-face text style: `fill` face, ink outline, hard ink shadow down and right. */
export function popStyle(palette: Palette, sizePx: number, fill: number): Phaser.Types.GameObjects.Text.TextStyle {
  const shadow = Math.max(1, Math.round(sizePx * POP_SHADOW));
  return {
    fontFamily: DISPLAY_FONT,
    fontSize: `${Math.round(sizePx)}px`,
    color: css(fill),
    stroke: css(palette.ink),
    strokeThickness: Math.max(2, Math.round(sizePx * POP_STROKE)),
    shadow: { offsetX: shadow, offsetY: shadow, color: css(palette.ink), blur: 0, stroke: true, fill: true },
    padding: { x: shadow * 2, y: shadow * 2 },
  };
}

/**
 * A label-face text style, in ink by default. Pass `palette.groundText` for a label that sits on
 * the sky rather than on a card or panel. Pass lower-case text.
 */
export function labelStyle(
  palette: Palette,
  sizePx: number,
  colour: number = palette.ink,
): Phaser.Types.GameObjects.Text.TextStyle {
  return { fontFamily: LABEL_FONT, fontStyle: '600', fontSize: `${Math.round(sizePx)}px`, color: css(colour) };
}
