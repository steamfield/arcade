import { describe, expect, it } from 'vitest';
import { computeLayout } from '../layout.ts';
import type { Panel } from '../panels.ts';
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

  it('keeps the title screen group above the controls too', () => {
    const layout = computeLayout(PHONE, 1);
    const size = stickerSize(listPanel(2), areaFor(layout, 'screen', 1), 1, 'screen');
    const stack = titleStack(layout, size);
    expect(stack.stickerCentre.y + size.height / 2 + 8).toBeLessThanOrEqual(TOUCH_CONTROLS_TOP - 8);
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
