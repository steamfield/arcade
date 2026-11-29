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
  game: { p: 0xff3f8e, y: 0xffdd1f, v: 0x6b3cf0 },
};

/** The high-contrast palette: the same roles pushed further apart in lightness. */
export const HIGH_CONTRAST: Palette = {
  sky: 0x0b2a4a,
  paper: 0xffffff,
  grid: 0xc9cede,
  ink: 0x000000,
  mint: 0x9ff7e2,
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
