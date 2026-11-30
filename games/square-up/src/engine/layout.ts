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
  /** The extra rectangles a two-seat match needs; null in solo. */
  versus: VersusSlots | null;
}

/** Where a versus match puts everything that is not a board. Arrays are indexed by seat unless noted. */
export interface VersusSlots {
  /** Pixels per mock unit (a 44px cell on desktop, one CSS pixel on a phone), for borders and shadows. */
  unit: number;
  /** Font size in pixels for small labels. */
  labelPx: number;
  /** Each seat's name over its level and pace line. */
  names: Rect[];
  /** The sprinkle card that holds the games score and its sticker. Drawn tilted about its centre. */
  scoreCard: Rect;
  /** The games score as big lettering, inside the card. */
  scoreText: Rect;
  /** The "games won, first to 3" sticker, inside the card. */
  sticker: Rect;
  /** The incoming-junk trays, first to last, stacked. One per human seat the scene shows. */
  trays: Rect[];
  /** Each seat's triangle count and its label. */
  triangles: Rect[];
  /** A small key legend for each board, desktop only; empty on touch. */
  legends: Rect[];
  /** True when `boards[1]` is a miniature of the opponent's board (phone). */
  miniBoard: boolean;
}

/** How many incoming trays to make room for, one for the local human or two in local versus. */
export interface VersusOptions {
  trays: 1 | 2;
}

/** The smallest label size in CSS pixels; every HUD label is floored at it, whatever the board's scale. */
export const MIN_LABEL_CSS_PX = 13;

/** CSS pixels the touch overlay covers at the bottom of the screen, at the scale `touch-skin.ts` gives it. */
const TOUCH_RESERVE = 172;
/** CSS pixels kept clear at the top in portrait for the HUD and the shell's back link. */
const PORTRAIT_HUD = 96;
/** The landscape solo stats card's height in cells: the mock's 5.54 plus room for the heat meter. */
const SOLO_CARD_CELLS = 6.1;
/** CSS pixels of margin around the play area. */
const MARGIN = 12;
/** The share of a landscape canvas's height a board may fill. */
const LANDSCAPE_BOARD_HEIGHT = 0.86;

/** The layout for a viewport and a number of boards. Cell sizes are whole pixels. */
export function computeLayout(viewport: Viewport, seats: 1 | 2, options: VersusOptions = { trays: 1 }): Layout {
  const portrait = viewport.height > viewport.width;
  if (seats === 2) return portrait ? portraitVersus(viewport, options) : landscapeVersus(viewport, options);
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
    versus: null,
    huds: [{ x: rect.x, y: MARGIN * px, width: rect.width - nextWidth, height: top - 2 * MARGIN * px }],
    nexts: [{ x: rect.x + rect.width - nextWidth, y: MARGIN * px, width: nextWidth, height: top - 2 * MARGIN * px }],
  };
}

function landscapeSolo(viewport: Viewport): Layout {
  const cell = Math.max(4, Math.floor((viewport.height * LANDSCAPE_BOARD_HEIGHT) / ROWS));
  const rect = board((viewport.width - cell * COLS) / 2, (viewport.height - cell * ROWS) / 2, cell);
  // The mock's proportions at a 48px cell: a 214 wide stats card just right of the board, with the
  // 120 by 96 next card above it. The mock's card is 266 tall; it is 293 here to hold the heat meter
  // under the score.
  const right = rect.x + rect.width;
  return {
    viewport,
    portrait: false,
    boards: [rect],
    versus: null,
    huds: [{ x: right + cell * 0.46, y: rect.y + cell * 2.3, width: cell * 4.46, height: cell * SOLO_CARD_CELLS }],
    nexts: [{ x: right + cell * 0.58, y: rect.y - cell * 0.17, width: cell * 2.5, height: cell * 2 }],
  };
}

/** The versus mock's measurements in its own units: a 44px cell, 1440 by 900. */
const MOCK_CELL = 44;
const MOCK_WIDTH = 952;
const MOCK_HEIGHT = 900;
const MOCK_CONTENT_TOP = 52;
const MOCK_CONTENT_HEIGHT = 802;
const MOCK_CENTRE_X = 720;
const MOCK_BOARD_LEFT = [244, 844] as const;
const MOCK_BOARD_Y = 150;
const MOCK_TRAY_TOP = 356;
const MOCK_TRAY_GAP = 10;
/** The share of the canvas width the two boards and the column between them may fill. */
const LANDSCAPE_FILL = 0.96;

function landscapeVersus(viewport: Viewport, { trays }: VersusOptions): Layout {
  const scale = Math.min(viewport.height / MOCK_HEIGHT, (viewport.width * LANDSCAPE_FILL) / MOCK_WIDTH);
  const cell = Math.max(4, Math.floor(MOCK_CELL * scale));
  const unit = cell / MOCK_CELL;
  const top = (viewport.height - MOCK_CONTENT_HEIGHT * unit) / 2;
  const at = (mockX: number, mockY: number, width: number, height: number): Rect => ({
    x: viewport.width / 2 + (mockX - MOCK_CENTRE_X) * unit,
    y: top + (mockY - MOCK_CONTENT_TOP) * unit,
    width: width * unit,
    height: height * unit,
  });
  const boards = MOCK_BOARD_LEFT.map((left) => {
    const rect = at(left, MOCK_BOARD_Y, 0, 0);
    return board(rect.x, rect.y, cell);
  });
  const trayHeight = trays === 1 ? 110 : 96;
  const trayRects = Array.from({ length: trays }, (_, index) =>
    at(630, MOCK_TRAY_TOP + index * (trayHeight + MOCK_TRAY_GAP), 180, trayHeight),
  );
  const statsTop = MOCK_TRAY_TOP + trays * trayHeight + (trays - 1) * MOCK_TRAY_GAP + 44;
  return {
    viewport,
    portrait: false,
    boards,
    huds: MOCK_BOARD_LEFT.map((left) => at(left, MOCK_CONTENT_TOP, 280, 58)),
    nexts: MOCK_BOARD_LEFT.map((left) => at(left + 288, 58, 60, 70)),
    versus: {
      unit,
      labelPx: Math.max(MIN_LABEL_CSS_PX * viewport.pixelRatio, 13 * unit),
      names: MOCK_BOARD_LEFT.map((left) => at(left, MOCK_CONTENT_TOP, 280, 58)),
      scoreCard: at(616, MOCK_BOARD_Y, 208, 330),
      scoreText: at(620, 176, 200, 64),
      sticker: at(640, 262, 160, 30),
      trays: trayRects,
      triangles: [at(628, statsTop, 88, 56), at(724, statsTop, 88, 56)],
      legends: viewport.touch ? [] : [at(620, statsTop + 80, 100, 52), at(724, statsTop + 80, 100, 52)],
      miniBoard: false,
    },
  };
}

/** CSS pixels at the top that the pause button and the shell's back link use. */
const PHONE_TOP_BAR = 56;
/** CSS pixels the score card's top must clear: below the shell's back link. */
const PHONE_CARD_TOP = 52;
/** The smallest cell, in CSS pixels, the opponent's miniature may have before seat 0's board shrinks. */
const PHONE_MINI_CELL = 10;
const PHONE_GAP = 10;
/** CSS pixels kept between the board's hatched shadow and the column, and between the column and the canvas edge. */
const PHONE_COLUMN_CLEARANCE = 8;
/** A board's hatched shadow sits this share of a cell down and right of it. */
const SHADOW_SHARE = 1 / 3;
/** What a tilted card with its hard shadow adds on its right and bottom, in CSS pixels. */
const CARD_OVERHANG = 10;

function portraitVersus(viewport: Viewport, { trays }: VersusOptions): Layout {
  const px = viewport.pixelRatio;
  const margin = MARGIN * px;
  const gap = PHONE_GAP * px;
  const clearance = PHONE_COLUMN_CLEARANCE * px;
  const top = PORTRAIT_HUD * px;
  const bottom = (viewport.touch ? TOUCH_RESERVE : MARGIN) * px;
  const barBottom = PHONE_TOP_BAR * px;
  // The column holds a miniature and its shadow, which together are 8 + 1/3 cells wide.
  const miniWidth = PHONE_MINI_CELL * px * COLS * (1 + SHADOW_SHARE);
  const cell = Math.max(
    4,
    Math.floor(
      Math.min(
        (viewport.height - top - bottom) / ROWS,
        (viewport.width - margin - 2 * clearance - miniWidth) / (COLS + SHADOW_SHARE),
      ),
    ),
  );
  const mine = board(margin, top, cell);
  const columnX = mine.x + mine.width + cell * SHADOW_SHARE + clearance;
  const columnWidth = viewport.width - clearance - columnX;
  const miniCell = Math.max(2, Math.floor(columnWidth / (COLS * (1 + SHADOW_SHARE))));
  const mini = board(columnX, mine.y + mine.height - miniCell * ROWS, miniCell);
  const nameHeight = 36 * px;
  const trayHeight = (trays === 1 ? 84 : 66) * px;
  const overhang = CARD_OVERHANG * px;
  const scoreCard: Rect = {
    x: columnX + px,
    y: PHONE_CARD_TOP * px,
    width: columnWidth - overhang,
    height: 56 * px,
  };
  const nextTop = scoreCard.y + scoreCard.height + gap;
  const next: Rect = { x: columnX, y: nextTop, width: columnWidth, height: 46 * px };
  const trayRects = Array.from({ length: trays }, (_, index) => ({
    x: columnX + 2 * px,
    y: nextTop + next.height + gap + index * (trayHeight + 6 * px),
    width: columnWidth - overhang - 2 * px,
    height: trayHeight,
  }));
  const last = trayRects[trays - 1] as Rect;
  const statsTop = last.y + last.height + gap;
  const half = columnWidth / 2;
  const names: Rect[] = [
    { x: margin, y: barBottom, width: mine.width, height: nameHeight },
    { x: columnX, y: mini.y - nameHeight - 4 * px, width: columnWidth, height: nameHeight },
  ];
  return {
    viewport,
    portrait: true,
    boards: [mine, mini],
    huds: names,
    // Only the local player's next pair is shown on a phone; the opponent's slot is empty.
    nexts: [next, { x: columnX, y: mini.y, width: 0, height: 0 }],
    versus: {
      unit: px,
      labelPx: MIN_LABEL_CSS_PX * px,
      names,
      scoreCard,
      scoreText: { x: scoreCard.x, y: scoreCard.y + 4 * px, width: scoreCard.width, height: 30 * px },
      sticker: { x: scoreCard.x + 4 * px, y: scoreCard.y + 36 * px, width: scoreCard.width - 8 * px, height: 16 * px },
      trays: trayRects,
      triangles: [
        { x: columnX, y: statsTop, width: half, height: 48 * px },
        { x: columnX + half, y: statsTop, width: half, height: 48 * px },
      ],
      legends: [],
      miniBoard: true,
    },
  };
}
