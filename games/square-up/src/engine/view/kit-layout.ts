/**
 * Where the background kit's shapes go: the mocks' small and large shapes for the phone and desktop
 * frames, the ground colour and shape set for each eight-level tier, and the rule that maps a mock
 * point onto the canvas. Pure data and arithmetic apart from the draw callbacks, which only draw.
 */
import type Phaser from 'phaser';
import type { Colour } from '../../logic/types.ts';
import type { Layout } from '../layout.ts';
import { drawDisc, drawDotPatch, drawStripedDisc, drawTriangle, type SmallKind } from './kit-shapes.ts';
import type { Palette } from './palette.ts';

type Graphics = Phaser.GameObjects.Graphics;

const GAME_ORDER = ['p', 'y', 'v'] as const;

/** A small shape as the mock places it: SVG origin, rotation in degrees, scale and colour. */
export interface SmallSpec {
  kind: SmallKind;
  x: number;
  y: number;
  rotation: number;
  scale: number;
  tone: Colour | 'mint' | 'paper';
}

/** A large shape: where its origin goes in mock units and how to draw it in the three game colours. */
export interface LargeSpec {
  x: number;
  y: number;
  rotation: number;
  draw: (g: Graphics, palette: Palette, game: readonly number[]) => void;
}

/** One mock frame: its size, where its board sat and the small shapes around it. */
export interface Mock {
  width: number;
  height: number;
  boardLeft: number;
  boardRight: number;
  small: readonly SmallSpec[];
}

const small = (
  kind: SmallKind,
  x: number,
  y: number,
  rotation: number,
  scale: number,
  tone: SmallSpec['tone'],
): SmallSpec => ({
  kind,
  x,
  y,
  rotation,
  scale,
  tone,
});

/** The phone mock (390 by 844). */
export const PHONE: Mock = {
  width: 390,
  height: 844,
  boardLeft: 51,
  boardRight: 339,
  small: [
    small('bolt', 8, 104, -12, 0.8, 'y'),
    small('squiggle', 176, 800, -8, 0.5, 'p'),
    small('zigzag', 32, 190, 90, 1, 'p'),
    small('dot', 24, 300, 0, 0.9, 'y'),
    small('pill', 10, 400, -50, 1, 'mint'),
    small('dot', 22, 520, 0, 0.6, 'paper'),
    small('zigzag', 34, 590, 80, 1, 'v'),
    small('pill', 356, 230, 60, 1, 'p'),
    small('dot', 366, 350, 0, 0.7, 'mint'),
    small('zigzag', 376, 430, 100, 1, 'y'),
    small('dot', 368, 560, 0, 1, 'p'),
    small('pill', 354, 640, -40, 1, 'y'),
  ],
};

/** The desktop mock (1440 by 900). */
export const DESKTOP: Mock = {
  width: 1440,
  height: 900,
  boardLeft: 528,
  boardRight: 912,
  small: [
    small('zigzag', 380, 120, -12, 2, 'y'),
    small('pill', 96, 420, -40, 2, 'mint'),
    small('dot', 420, 300, 0, 1.6, 'y'),
    small('dot', 60, 720, 0, 2.2, 'v'),
    small('bolt', 1190, 380, 14, 2.4, 'y'),
    small('squiggle', 300, 250, 8, 2, 'p'),
    small('ring', 40, 520, -30, 1.6, 'mint'),
    small('zigzag', 1000, 800, 8, 2, 'v'),
    small('dot', 1380, 600, 0, 1.4, 'paper'),
    small('pill', 330, 820, 20, 2, 'y'),
  ],
};

const noRotation = 0;
const dotPatchTurn = (24 * Math.PI) / 180;

/** Large shapes by layout and tier parity; `game` is the three game colours, shifted per tier. */
export const LARGE_SHAPES: Record<'phone' | 'desktop', readonly [readonly LargeSpec[], readonly LargeSpec[]]> = {
  phone: [
    [{ x: 388, y: 4, rotation: noRotation, draw: (g, p) => drawStripedDisc(g, p.ink, 48, 12, 5) }],
    [{ x: 388, y: 4, rotation: noRotation, draw: (g, _p, c) => drawStripedDisc(g, c[0] ?? 0, 48, 12, 5) }],
  ],
  desktop: [
    [
      {
        x: -80,
        y: 900,
        rotation: noRotation,
        draw: (g, p, c) =>
          drawTriangle(
            g,
            p,
            c[0] ?? 0,
            [
              [0, 0],
              [330, -570],
              [550, 0],
            ],
            12,
          ),
      },
      {
        x: 1040,
        y: 900,
        rotation: noRotation,
        draw: (g, p, c) =>
          drawTriangle(
            g,
            p,
            c[1] ?? 0,
            [
              [460, -140],
              [0, 0],
              [460, -470],
            ],
            12,
          ),
      },
      { x: 150, y: 150, rotation: noRotation, draw: (g, p) => drawStripedDisc(g, p.ink, 118, 12, 5) },
      { x: 1262, y: 200, rotation: noRotation, draw: (g, p, c) => drawDisc(g, p, c[2] ?? 0, 104, 10) },
      { x: 1330, y: 250, rotation: noRotation, draw: (g, _p, c) => drawStripedDisc(g, c[0] ?? 0, 96, 14, 6) },
      { x: 1178, y: 668, rotation: dotPatchTurn, draw: (g, p, c) => drawDotPatch(g, p, c[1] ?? 0, 96, 216) },
    ],
    [
      { x: 110, y: 930, rotation: noRotation, draw: (g, p, c) => drawDisc(g, p, c[2] ?? 0, 230, 12) },
      { x: 1400, y: 900, rotation: noRotation, draw: (g, p, c) => drawDisc(g, p, c[0] ?? 0, 200, 12) },
      { x: 150, y: 150, rotation: noRotation, draw: (g, _p, c) => drawStripedDisc(g, c[1] ?? 0, 118, 12, 5) },
      { x: 1262, y: 200, rotation: noRotation, draw: (g, p, c) => drawDisc(g, p, c[0] ?? 0, 104, 10) },
      { x: 1330, y: 250, rotation: noRotation, draw: (g, p) => drawStripedDisc(g, p.ink, 96, 14, 6) },
      { x: 1178, y: 668, rotation: dotPatchTurn, draw: (g, p, c) => drawDotPatch(g, p, c[2] ?? 0, 96, 216) },
    ],
  ],
};

/** Levels per ground colour and large-shape set. */
const LEVELS_PER_TIER = 8;
const GROUND_TIERS = 3;

/** Which eight-level stretch a level belongs to, from 0. */
export function kitTier(level: number): number {
  return Math.floor(Math.max(0, level) / LEVELS_PER_TIER);
}

/** Sky blue first, then mint, then a pale sky: all light enough for pink, yellow, violet and ink. */
export function groundColour(palette: Palette, tier: number): number {
  const grounds = [palette.sky, palette.mint, blend(palette.sky, palette.paper, 0.5)];
  return grounds[tier % GROUND_TIERS] ?? palette.sky;
}

function blend(from: number, to: number, share: number): number {
  const channel = (shift: number): number =>
    Math.round(((from >> shift) & 0xff) * (1 - share) + ((to >> shift) & 0xff) * share);
  return (channel(16) << 16) | (channel(8) << 8) | channel(0);
}

/**
 * Where a mock point lands on the canvas. Left-hand points keep their distance from the left edge
 * and right-hand points from the right edge, but never come closer to the board than in the mock.
 */
export function place(mock: Mock, x: number, y: number, layout: Layout, unit: number): { x: number; y: number } {
  // Versus has two boards: points left of centre hang off the first, the others off the last.
  const board = (x < mock.width / 2 ? layout.boards[0] : layout.boards[layout.boards.length - 1]) ?? { x: 0, width: 0 };
  const { width, height } = layout.viewport;
  const fromEdge = x < mock.width / 2 ? x * unit : width - (mock.width - x) * unit;
  const fromBoard =
    x < mock.width / 2 ? board.x + (x - mock.boardLeft) * unit : board.x + board.width + (x - mock.boardRight) * unit;
  return {
    x: x < mock.width / 2 ? Math.min(fromEdge, fromBoard) : Math.max(fromEdge, fromBoard),
    y: y < mock.height / 2 ? y * unit : height - (mock.height - y) * unit,
  };
}

/** Degrees as radians. */
export const radians = (degrees: number): number => (degrees * Math.PI) / 180;

/** The three game colours, shifted along by `tier` so each ground has a different large-shape palette. */
export function rotateGame(palette: Palette, tier: number): number[] {
  const colours = GAME_ORDER.map((key) => palette.game[key]);
  return colours.map((_, index) => colours[(index + tier) % colours.length] ?? 0);
}
