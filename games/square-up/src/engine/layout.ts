/**
 * Where things go on screen. Given the canvas size and how many boards are in play, this returns
 * the rectangle of each board, each seat's HUD and next-pair slot, all in canvas pixels. It is pure
 * so the same numbers serve Phaser, tests and captures. Portrait keeps the bottom of the screen
 * clear for the touch controls.
 */
import { COLS, ROWS } from '../logic/types.ts';

/** The canvas the layout fills. */
export interface Viewport {
  /** Canvas width in device pixels. */
  width: number;
  /** Canvas height in device pixels. */
  height: number;
  /** Device pixels per CSS pixel. */
  pixelRatio: number;
  /** The on-screen controls are showing. */
  touch: boolean;
}

/** An axis-aligned rectangle in canvas pixels. */
export interface Rect {
  x: number;
  y: number;
  width: number;
  height: number;
}

/** A board's rectangle and the size of one of its cells. */
export interface BoardRect extends Rect {
  cell: number;
}

/** Everything a scene needs to place its views. Arrays are indexed by seat. */
export interface Layout {
  viewport: Viewport;
  /** True when the canvas is taller than it is wide. */
  portrait: boolean;
  boards: BoardRect[];
  /** Where each seat's level, triangles left and score go. */
  huds: Rect[];
  /** Where each seat's next pair is drawn, sized for two cells of `boards[seat].cell`. */
  nexts: Rect[];
}

/** CSS pixels the touch overlay covers at the bottom of the screen, at the scale `touch-skin.ts` gives it. */
const TOUCH_RESERVE = 172;
/** CSS pixels kept clear at the top in portrait for the HUD and the shell's back link. */
const PORTRAIT_HUD = 96;
/** CSS pixels of margin around the play area. */
const MARGIN = 12;
/** The share of a landscape canvas's height a board may fill. */
const LANDSCAPE_BOARD_HEIGHT = 0.86;
/** Versus leaves room above each board for names, wins and the incoming tray. */
const VERSUS_BOARD_HEIGHT = 0.7;
/** The share of a landscape canvas's width each versus board may fill. */
const VERSUS_BOARD_WIDTH = 0.26;

/** The layout for a viewport and a number of boards. Cell sizes are whole pixels. */
export function computeLayout(viewport: Viewport, seats: 1 | 2): Layout {
  const portrait = viewport.height > viewport.width;
  if (seats === 2) return versusLayout(viewport, portrait);
  return portrait ? portraitSolo(viewport) : landscapeSolo(viewport);
}

function board(x: number, y: number, cell: number): BoardRect {
  return { x: Math.round(x), y: Math.round(y), cell, width: cell * COLS, height: cell * ROWS };
}

function portraitSolo(viewport: Viewport): Layout {
  const px = viewport.pixelRatio;
  const top = PORTRAIT_HUD * px;
  const bottom = (viewport.touch ? TOUCH_RESERVE : MARGIN) * px;
  const cell = Math.max(
    4,
    Math.floor(Math.min((viewport.width - 2 * MARGIN * px) / COLS, (viewport.height - top - bottom) / ROWS)),
  );
  const rect = board((viewport.width - cell * COLS) / 2, top, cell);
  const nextWidth = cell * 2.5;
  return {
    viewport,
    portrait: true,
    boards: [rect],
    huds: [{ x: rect.x, y: MARGIN * px, width: rect.width - nextWidth, height: top - 2 * MARGIN * px }],
    nexts: [{ x: rect.x + rect.width - nextWidth, y: MARGIN * px, width: nextWidth, height: top - 2 * MARGIN * px }],
  };
}

function landscapeSolo(viewport: Viewport): Layout {
  const cell = Math.max(4, Math.floor((viewport.height * LANDSCAPE_BOARD_HEIGHT) / ROWS));
  const rect = board((viewport.width - cell * COLS) / 2, (viewport.height - cell * ROWS) / 2, cell);
  // The mock's proportions at a 48px cell: a 214 by 266 stats card just right of the board, with the
  // 120 by 96 next card above it.
  const right = rect.x + rect.width;
  return {
    viewport,
    portrait: false,
    boards: [rect],
    huds: [{ x: right + cell * 0.46, y: rect.y + cell * 2.3, width: cell * 4.46, height: cell * 5.54 }],
    nexts: [{ x: right + cell * 0.58, y: rect.y - cell * 0.17, width: cell * 2.5, height: cell * 2 }],
  };
}

function versusLayout(viewport: Viewport, portrait: boolean): Layout {
  const cell = Math.max(
    4,
    Math.floor(
      Math.min(
        (viewport.height * VERSUS_BOARD_HEIGHT) / ROWS,
        (viewport.width * (portrait ? 0.44 : VERSUS_BOARD_WIDTH)) / COLS,
      ),
    ),
  );
  const y = (viewport.height - cell * ROWS) / 2 + cell;
  const centres = [viewport.width * 0.27, viewport.width * 0.73];
  const boards = centres.map((centre) => board(centre - (cell * COLS) / 2, y, cell));
  return {
    viewport,
    portrait,
    boards,
    huds: boards.map((rect) => ({
      x: rect.x,
      y: rect.y - cell * 3,
      width: rect.width - cell * 2.5,
      height: cell * 2.5,
    })),
    nexts: boards.map((rect) => ({
      x: rect.x + rect.width - cell * 2.5,
      y: rect.y - cell * 3,
      width: cell * 2.5,
      height: cell * 2.5,
    })),
  };
}
