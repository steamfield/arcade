/**
 * The game's colours, taken from the design mocks. Every view reads colours from here and nowhere
 * else, so the high-contrast palette is one swap.
 */
import type { Colour } from '../../logic/types.ts';

/** One full set of colours, as 0xRRGGBB numbers for Phaser. */
export interface Palette {
  /** The ground behind everything. */
  sky: number;
  /** The board's field and light lettering. */
  paper: number;
  /** The board's faint grid lines. */
  grid: number;
  /** Outlines, hard shadows and dark lettering. */
  ink: number;
  /** Decoration only: never used for a board cell. */
  mint: number;
  /** Labels drawn straight on the sky, off any card: ink normally, paper on the dark high-contrast sky. */
  groundText: number;
  /** A menu item's value on a paper button: pink normally, a darker colour where pink is under 4.5:1. */
  valueText: number;
  /**
   * True when each game colour carries a small ink mark (none for yellow, a dot for pink, a bar for
   * violet), so pieces differ by more than hue. Only the high-contrast palette has them.
   */
  marks: boolean;
  /** The three game colours. */
  game: Record<Colour, number>;
}

/** The standard palette. Pink, yellow and violet differ in lightness as well as hue. */
export const PALETTE: Palette = {
  sky: 0x24c4f4,
  paper: 0xfffdf5,
  grid: 0xe3e6f2,
  ink: 0x14121f,
  mint: 0x7df2d6,
  groundText: 0x14121f,
  valueText: 0xff3f8e,
  marks: false,
  game: { p: 0xff3f8e, y: 0xffdd1f, v: 0x6b3cf0 },
};

/** The high-contrast palette: the same roles pushed further apart in lightness. */
export const HIGH_CONTRAST: Palette = {
  sky: 0x0b2a4a,
  paper: 0xffffff,
  grid: 0xc9cede,
  ink: 0x000000,
  mint: 0x9ff7e2,
  groundText: 0xffffff,
  // Violet on white is about 10:1, where this pink is about 3.7:1.
  valueText: 0x3a1fb8,
  marks: true,
  game: { p: 0xff1f6b, y: 0xffe94a, v: 0x3a1fb8 },
};

/** The palette for a high-contrast setting. */
export function paletteFor(highContrast: boolean): Palette {
  return highContrast ? HIGH_CONTRAST : PALETTE;
}

/** A palette number as a CSS colour string, for Phaser text styles. */
export function css(colour: number): string {
  return `#${colour.toString(16).padStart(6, '0')}`;
}

/** A colour with its hue removed, keeping its perceived lightness (the topped-out cells). */
export function greyOf(colour: number): number {
  const r = (colour >> 16) & 0xff;
  const g = (colour >> 8) & 0xff;
  const b = colour & 0xff;
  const level = Math.round(0.299 * r + 0.587 * g + 0.114 * b);
  return (level << 16) | (level << 8) | level;
}

/** A palette number as a CSS colour string at `alpha` (0 to 1), for quieter text. */
export function cssAlpha(colour: number, alpha: number): string {
  const byte = Math.round(Math.min(1, Math.max(0, alpha)) * 255);
  return `${css(colour)}${byte.toString(16).padStart(2, '0')}`;
}
