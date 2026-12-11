/**
 * The measuring behind a panel: which region it may use, how big its sticker is, where the title
 * screen's logo and sticker sit as a group, and how words are spaced in a title. Pure functions of
 * the layout and the panel, so the view only draws what these return. Sizes are CSS pixels at
 * unit 1; `unit` scales them to the canvas.
 */
import type { Layout, Rect } from '../layout.ts';
import type { Panel } from '../panels.ts';

/** `screen` fills the canvas (menus), `overlay` covers the board (pause, results), `strip` sits under the HUD and never covers the board (tutorial). */
export type PanelMode = 'screen' | 'overlay' | 'strip';

export const PAD = 20;
export const TITLE_PX = 34;
export const TITLE_BLOCK = 58;
export const STAT_ROW = 62;
export const STAT_GAP = 12;
export const ITEM_GAP = 10;
export const ITEM_SHADOW = 4;
export const MESSAGE_PX = 15;
export const CODE_TILE_BLOCK = 82;
/** Label size on menus; overlays use the smaller one. Neither shrinks with the sticker's fit. */
export const MENU_ITEM_PX = 20;
export const OVERLAY_ITEM_PX = 18;

const STRIP_SKIP_WIDTH = 92;
const MAX_WIDTH = 440;
const SCREEN_MARGIN = 16;
const OVERLAY_MARGIN = 12;
const OVERLAY_WIDTH_OVER_BOARD = 1.3;
const ITEM_HEIGHT = 48;
const ITEM_HEIGHT_WITH_HINT = 58;
const CODE_TILE_ROW_SHARE = 0.84;
const CODE_TILE_SIZE = 64;
const CODE_TILE_GAP = 12;
const TOUCH_INSET = 56;
const TOUCH_CLEARANCE = 8;
const STICKER_SHADOW_PX = 8;
const STRIP_TOP = 4;
const STRIP_SHADOW = 5;
/** CSS pixels the touch controls cover at the bottom; mirrors `TOUCH_RESERVE` in layout.ts. */
const TOUCH_RESERVE = 172;
const LOGO_WIDTH = 520;
const LOGO_PHONE_SHARE = 0.8;
const LOGO_HEIGHT_OVER_WIDTH = 0.5;
const LOGO_GAP = 24;
/** The narrowest the logo shrinks to, in CSS px, before the sticker shrinks instead. */
const LOGO_MIN_WIDTH = 220;
/** How far the logo's tilted corner square reaches above its box, as a share of its width. */
const LOGO_OVERHANG = 0.03;
const WORD_GAP_SHARE = 0;

/** A sticker's size at the unit it was fitted to. */
export interface StickerSize {
  width: number;
  height: number;
  unit: number;
}

/** Where the title screen's logo and sticker go: the logo's rectangle, the sticker's size and its centre. */
export interface TitleStack {
  logo: Rect;
  sticker: StickerSize;
  stickerCentre: { x: number; y: number };
}

/**
 * Where the tutorial strip goes. In portrait it spans the band above the board, starting right of
 * the pause button on touch. In landscape it is no wider than the board and ends a quarter cell
 * above the board's frame, so it never covers the board or the HUD cards beside it.
 */
function stripArea(layout: Layout, board: Rect & { cell: number }, unit: number): Rect {
  const { width, touch } = layout.viewport;
  const margin = SCREEN_MARGIN * unit;
  const top = STRIP_TOP * unit;
  if (!layout.portrait) {
    const bottom = board.y - board.cell / 4 - STRIP_SHADOW * unit;
    return { x: board.x, y: top, width: board.width, height: Math.max(0, bottom - top) };
  }
  const left = touch ? TOUCH_INSET * unit : margin;
  const stripWidth = Math.min(width - left - margin, 640 * unit);
  const stripMargin = 6 * unit;
  return {
    x: (width - stripWidth + left - margin) / 2,
    y: stripMargin,
    width: stripWidth,
    height: Math.max(0, board.y - 2 * stripMargin),
  };
}

/** The region a panel may use, in canvas pixels. */
export function areaFor(layout: Layout, mode: PanelMode, unit: number): Rect {
  const { width, height, touch } = layout.viewport;
  const board = layout.boards[0];
  const margin = SCREEN_MARGIN * unit;
  if (mode === 'overlay' && layout.versus) return versusOverlayArea(layout, unit);
  if (mode === 'overlay' && board) {
    const inset = OVERLAY_MARGIN * unit;
    const wide = Math.min(board.width * OVERLAY_WIDTH_OVER_BOARD, width - 2 * margin);
    return { x: board.x + (board.width - wide) / 2, y: board.y + inset, width: wide, height: board.height - 2 * inset };
  }
  if (mode === 'strip' && board) return stripArea(layout, board, unit);
  if (touch) {
    // The sticker and its hard shadow end above the touch controls, with a gap.
    const bottomClear = (TOUCH_RESERVE + TOUCH_CLEARANCE + STICKER_SHADOW_PX) * unit;
    return { x: margin, y: margin, width: width - 2 * margin, height: height - margin - bottomClear };
  }
  return { x: margin, y: margin, width: width - 2 * margin, height: height - 2 * margin };
}

/**
 * Where an overlay goes in a versus match: centred on the canvas, since neither board owns the
 * screen, and never wider than the canvas less a margin each side. On a phone it stays above the
 * touch controls.
 */
function versusOverlayArea(layout: Layout, unit: number): Rect {
  const { width, height, touch } = layout.viewport;
  const margin = SCREEN_MARGIN * unit;
  const bottomClear = touch ? (TOUCH_RESERVE + TOUCH_CLEARANCE + STICKER_SHADOW_PX) * unit : margin;
  const wide = Math.min(MAX_WIDTH * unit, width - 2 * margin - STICKER_SHADOW_PX * unit);
  return { x: (width - wide) / 2, y: margin, width: wide, height: height - margin - bottomClear };
}

function itemHeight(panel: Panel): number {
  return panel.items.some((item) => item.hint) ? ITEM_HEIGHT_WITH_HINT : ITEM_HEIGHT;
}

/** The item height at `unit`. */
export function itemHeightAt(panel: Panel, unit: number): number {
  return itemHeight(panel) * unit;
}

export function isLobbyPanel(panel: Panel): boolean {
  return panel.id === 'online' || panel.id === 'join' || panel.id === 'room';
}

/** Lobby instructions can wrap at the label size. */
export function messageBlock(panel: Panel): number {
  return isLobbyPanel(panel) ? 48 : 34;
}

/** Positions a centred row of square tiles within the sticker's content width. */
export function codeTileRects(count: number, width: number, y: number, unit: number): Rect[] {
  const gap = CODE_TILE_GAP * unit;
  const size = Math.min(
    CODE_TILE_SIZE * unit,
    (CODE_TILE_ROW_SHARE * width - gap * (count - 1) - ITEM_SHADOW * unit) / count,
  );
  const left = -(size * count + gap * (count - 1)) / 2;
  return Array.from({ length: count }, (_, index) => ({
    x: left + index * (size + gap),
    y,
    width: size,
    height: size,
  }));
}

/** A stat value longer than this many characters does not fit a third of a panel's width. */
const LONG_VALUE = 8;

/**
 * How many columns the stats grid has: one row up to three stats, else two columns. Long values
 * ("level 4, low") also get two columns, so each has half the panel's width.
 */
export function statColumns(panel: Panel): number {
  const long = panel.stats.some((stat) => stat.value.length > LONG_VALUE);
  return Math.max(1, panel.stats.length <= 3 && !long ? panel.stats.length : Math.min(2, panel.stats.length));
}

/** The sticker's height at unit 1. The title panel has no title block: the logo sits outside the sticker. */
function contentHeight(panel: Panel): number {
  const header = panel.id === 'title' ? 0 : TITLE_BLOCK;
  const statRows = Math.ceil(panel.stats.length / statColumns(panel));
  const stats = statRows > 0 ? statRows * STAT_ROW + STAT_GAP : 0;
  const items = panel.items.length * itemHeight(panel) + Math.max(0, panel.items.length - 1) * ITEM_GAP;
  const message = panel.message ? messageBlock(panel) : 0;
  const tiles = panel.codeTiles ? CODE_TILE_BLOCK : 0;
  return 2 * PAD + header + tiles + stats + message + items + ITEM_SHADOW;
}

/** A key that changes when the content changes, independent of which item or tile has focus. */
export function contentKey(panel: Panel): string {
  const codeTiles = panel.codeTiles?.cells;
  return JSON.stringify({ ...panel, cursor: 0, codeTiles });
}

/** The panel's size at `unit`: as wide as the area allows (up to 440 on menus), shrunk only when it is too tall. */
export function stickerSize(panel: Panel, area: Rect, unit: number, mode: PanelMode): StickerSize {
  const wanted = mode === 'overlay' ? area.width : Math.min(MAX_WIDTH * unit, area.width);
  const fit = Math.min(1, area.height / (contentHeight(panel) * unit));
  return { width: wanted, height: contentHeight(panel) * unit * fit, unit: unit * fit };
}

/**
 * Where the logo and the items sticker go on the title screen, stacked and centred in the space
 * above the touch controls (or the bottom margin), hard shadow included. The logo is 80% of a
 * phone's width and 520 CSS px on desktop; when the pair does not fit, the logo shrinks first, down
 * to `LOGO_MIN_WIDTH`, and then the sticker shrinks into the height left under it. The group never
 * starts above the top margin, with room for the logo's corner square that pokes above its box.
 */
export function titleStack(layout: Layout, panel: Panel, area: Rect): TitleStack {
  const { width, height, pixelRatio, touch } = layout.viewport;
  const bottomClear = touch ? TOUCH_RESERVE + TOUCH_CLEARANCE + STICKER_SHADOW_PX : SCREEN_MARGIN + STICKER_SHADOW_PX;
  const bottom = height - bottomClear * pixelRatio;
  const margin = SCREEN_MARGIN * pixelRatio;
  const gap = LOGO_GAP * pixelRatio;
  const wanted = Math.min(width * LOGO_PHONE_SHARE, LOGO_WIDTH * pixelRatio);
  // The widest logo whose box, overhang and gap still leave the sticker its natural height.
  const natural = contentHeight(panel) * pixelRatio;
  const roomForLogo = (bottom - margin - gap - natural) / (LOGO_HEIGHT_OVER_WIDTH + LOGO_OVERHANG);
  const floor = Math.min(wanted, LOGO_MIN_WIDTH * pixelRatio);
  const logoWidth = Math.max(floor, Math.min(wanted, roomForLogo));
  const logoHeight = logoWidth * LOGO_HEIGHT_OVER_WIDTH;
  const top = margin + logoWidth * LOGO_OVERHANG;
  const under = { ...area, y: top + logoHeight + gap, height: Math.max(0, bottom - top - logoHeight - gap) };
  const sticker = stickerSize(panel, under, pixelRatio, 'screen');
  const groupTop = top + Math.max(0, (bottom - top - (logoHeight + gap + sticker.height)) / 2);
  return {
    logo: { x: (width - logoWidth) / 2, y: groupTop, width: logoWidth, height: logoHeight },
    sticker,
    stickerCentre: { x: width / 2, y: groupTop + logoHeight + gap + sticker.height / 2 },
  };
}

/**
 * Left edges of words laid side by side with a gap of a share of `fontPx` between them, centred on
 * 0. The pop style's outline eats a normal space, so titles are laid out word by word.
 */
export function wordOffsets(widths: readonly number[], fontPx: number): number[] {
  const gap = fontPx * WORD_GAP_SHARE;
  const total = widths.reduce((sum, width) => sum + width, 0) + gap * Math.max(0, widths.length - 1);
  const offsets: number[] = [];
  let x = -total / 2;
  for (const width of widths) {
    offsets.push(x);
    x += width + gap;
  }
  return offsets;
}

/** Where a stat sits in the grid: its centre x, the cell's width and the y of its number and label. */
export function statCell(
  index: number,
  columns: number,
  spot: { left: number; width: number; y: number; unit: number },
): { x: number; width: number; numberY: number; labelY: number } {
  const width = spot.width / columns;
  const rowTop = spot.y + Math.floor(index / columns) * STAT_ROW * spot.unit;
  return {
    x: spot.left + (index % columns) * width + width / 2,
    width,
    numberY: rowTop + 16 * spot.unit,
    labelY: rowTop + 46 * spot.unit,
  };
}

/** The tutorial strip's unit (shrunk to fit its height), the skip button's rectangle and the prompt's wrap width. */
export function stripLayout(area: Rect, pixelRatio: number): { unit: number; skip: Rect; promptWidth: number } {
  const unit = Math.min(pixelRatio, area.height / 56);
  const skipWidth = STRIP_SKIP_WIDTH * unit;
  const height = Math.min(44 * unit, area.height - 8 * unit);
  return {
    unit,
    promptWidth: area.width - skipWidth - 36 * unit,
    skip: {
      x: area.x + area.width - skipWidth - 8 * unit,
      y: area.y + (area.height - height) / 2,
      width: skipWidth,
      height,
    },
  };
}

/** The outline of a 12-spike starburst of outer `radius`, centred on 0. */
export function starburstPoints(radius: number): { x: number; y: number }[] {
  return Array.from({ length: 24 }, (_, index) => {
    const reach = index % 2 === 0 ? radius : radius * 0.8;
    const angle = (index / 24) * Math.PI * 2;
    return { x: Math.cos(angle) * reach, y: Math.sin(angle) * reach };
  });
}
