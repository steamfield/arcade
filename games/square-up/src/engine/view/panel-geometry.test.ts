import { describe, expect, it } from 'vitest';
import { computeLayout } from '../layout.ts';
import { type Panel, titlePanel } from '../panels.ts';
import { areaFor, statColumns, stickerSize, titleStack } from './panel-geometry.ts';

const PHONE = { width: 390, height: 844, pixelRatio: 1, touch: true };
const DESKTOP = { width: 1440, height: 900, pixelRatio: 1, touch: false };
/** The top of the touch controls: what they cover at the bottom, from layout.ts. */
const TOUCH_CONTROLS_TOP = 844 - 172;

function listPanel(rows: number): Panel {
  return {
    id: 'settings',
    title: 'settings',
    stats: [],
    cursor: 0,
    items: Array.from({ length: rows }, (_, index) => ({ id: `row${index}`, label: `row ${index}`, value: 'on' })),
  };
}

/** The lowest pixel a centred screen-mode sticker draws, hard shadow included. */
function stickerBottom(rows: number): number {
  const layout = computeLayout(PHONE, 1);
  const area = areaFor(layout, 'screen', 1);
  const size = stickerSize(listPanel(rows), area, 1, 'screen');
  return area.y + area.height / 2 + size.height / 2 + 8 * size.unit;
}

describe('panel geometry on a touch layout', () => {
  it.each([3, 6, 8, 12])('a %i-row panel and its shadow clear the touch controls by 8px', (rows) => {
    expect(stickerBottom(rows)).toBeLessThanOrEqual(TOUCH_CONTROLS_TOP - 8);
  });

  it('shrinks a panel that is too tall for the space instead of covering the controls', () => {
    const area = areaFor(computeLayout(PHONE, 1), 'screen', 1);
    expect(stickerSize(listPanel(12), area, 1, 'screen').unit).toBeLessThan(1);
    expect(stickerSize(listPanel(3), area, 1, 'screen').unit).toBe(1);
  });
});

describe('title screen', () => {
  /** The logo's box (with its 3% overhang on top) and the sticker with its 8px shadow, as one span. */
  function titleSpan(viewport: typeof PHONE, touch: boolean) {
    const layout = computeLayout(viewport, 1);
    const stack = titleStack(layout, titlePanel(touch), areaFor(layout, 'screen', 1));
    const { logo, sticker, stickerCentre } = stack;
    return {
      top: logo.y - logo.width * 0.03,
      logoBottom: logo.y + logo.height,
      logoWidth: logo.width,
      stickerTop: stickerCentre.y - sticker.height / 2,
      bottom: stickerCentre.y + sticker.height / 2 + 8 * sticker.unit,
      unit: sticker.unit,
    };
  }

  it('fits the five-item desktop title and the logo inside 960x540', () => {
    const span = titleSpan({ width: 960, height: 540, pixelRatio: 1, touch: false }, false);
    expect(span.top).toBeGreaterThanOrEqual(16);
    expect(span.bottom).toBeLessThanOrEqual(540 - 16);
    expect(span.logoBottom).toBeLessThan(span.stickerTop);
    // The logo gave up size so the items keep theirs.
    expect(span.unit).toBe(1);
    expect(span.logoWidth).toBeLessThan(520);
  });

  it('keeps the touch title and the logo between the top margin and the touch controls on a 390x844 phone', () => {
    const span = titleSpan(PHONE, true);
    expect(span.top).toBeGreaterThanOrEqual(16);
    expect(span.bottom).toBeLessThanOrEqual(TOUCH_CONTROLS_TOP - 8);
    expect(span.logoBottom).toBeLessThan(span.stickerTop);
    expect(span.unit).toBe(1);
    expect(span.logoWidth).toBeCloseTo(390 * 0.8);
  });

  it('shrinks the sticker only once the logo is at its floor, and still stays on screen', () => {
    const span = titleSpan({ width: 844, height: 390, pixelRatio: 1, touch: true }, true);
    expect(span.logoWidth).toBe(220);
    expect(span.unit).toBeLessThan(1);
    expect(span.top).toBeGreaterThanOrEqual(16);
    expect(span.bottom).toBeLessThanOrEqual(390 - 172 - 8);
  });
});

describe('tutorial strip on desktop', () => {
  it('is no wider than the board and ends a quarter cell above its frame', () => {
    const layout = computeLayout(DESKTOP, 1);
    const board = layout.boards[0];
    if (!board) throw new Error('no board in the desktop layout');
    const strip = areaFor(layout, 'strip', 1);
    expect(strip.x).toBeGreaterThanOrEqual(board.x);
    expect(strip.x + strip.width).toBeLessThanOrEqual(board.x + board.width);
    expect(strip.y + strip.height + 5).toBeLessThanOrEqual(board.y - board.cell / 4);
  });
});

describe('overlays in a versus match', () => {
  const resultPanel: Panel = {
    id: 'gameResult',
    title: 'you win',
    stats: [
      { label: 'games', value: '1 - 0' },
      { label: 'you next', value: 'level 4, low' },
      { label: 'cpu next', value: 'level 1, low' },
    ],
    cursor: 0,
    items: [{ id: 'next', label: 'next game' }],
  };

  it.each([PHONE, DESKTOP])('fits the canvas and is centred at $width wide', (viewport) => {
    const layout = computeLayout(viewport, 2);
    const area = areaFor(layout, 'overlay', 1);
    const size = stickerSize(resultPanel, area, 1, 'overlay');
    const centre = area.x + area.width / 2;
    expect(centre).toBeCloseTo(viewport.width / 2);
    expect(centre - size.width / 2).toBeGreaterThanOrEqual(16);
    expect(centre + size.width / 2 + 8).toBeLessThanOrEqual(viewport.width - 16 + 8);
  });

  it('puts long stat values two to a row', () => {
    expect(statColumns(resultPanel)).toBe(2);
    expect(statColumns({ ...resultPanel, stats: resultPanel.stats.slice(0, 1) })).toBe(1);
    expect(
      statColumns({
        ...resultPanel,
        stats: [
          { label: 'a', value: '1' },
          { label: 'b', value: '2' },
          { label: 'c', value: '3' },
        ],
      }),
    ).toBe(3);
  });
});
