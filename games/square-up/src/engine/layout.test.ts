import { describe, expect, it } from 'vitest';
import { COLS, ROWS } from '../logic/types.ts';
import { computeLayout, type Layout, type Rect, type Viewport } from './layout.ts';

const phone: Viewport = { width: 780, height: 1688, pixelRatio: 2, touch: true };
const desktop: Viewport = { width: 1440, height: 900, pixelRatio: 1, touch: false };

const inside = (rect: Rect, viewport: Viewport) =>
  rect.x >= 0 && rect.y >= 0 && rect.x + rect.width <= viewport.width && rect.y + rect.height <= viewport.height;

const overlaps = (a: Rect, b: Rect) =>
  a.x < b.x + b.width && b.x < a.x + a.width && a.y < b.y + b.height && b.y < a.y + a.height;

const everyRect = (layout: Layout) => [...layout.boards, ...layout.huds, ...layout.nexts];

describe('computeLayout', () => {
  it('fits a phone board above the touch controls with whole-pixel cells', () => {
    const layout = computeLayout(phone, 1);
    const [board] = layout.boards;
    expect(layout.portrait).toBe(true);
    expect(board).toMatchObject({ cell: 72, width: 72 * COLS, height: 72 * ROWS });
    expect(board && board.y + board.height).toBeLessThanOrEqual(phone.height - 172 * phone.pixelRatio);
    expect(everyRect(layout).every((rect) => inside(rect, phone))).toBe(true);
  });

  it('centres a desktop board and puts the HUD beside it', () => {
    const layout = computeLayout(desktop, 1);
    const [board] = layout.boards;
    const [hud] = layout.huds;
    expect(layout.portrait).toBe(false);
    expect(board).toMatchObject({ cell: 48, x: (1440 - 48 * COLS) / 2 });
    expect(hud && board && hud.x).toBeGreaterThan((board?.x ?? 0) + (board?.width ?? 0));
    expect(everyRect(layout).every((rect) => inside(rect, desktop))).toBe(true);
  });

  it('gives two seats boards of the same size that do not overlap each other or the HUDs', () => {
    const layout = computeLayout(desktop, 2);
    const [left, right] = layout.boards;
    expect(layout.boards).toHaveLength(2);
    expect(left?.cell).toBe(right?.cell);
    expect(left && right && overlaps(left, right)).toBe(false);
    expect(layout.huds.some((hud) => layout.boards.some((rect) => overlaps(hud, rect)))).toBe(false);
    expect(everyRect(layout).every((rect) => inside(rect, desktop))).toBe(true);
  });

  it('keeps a tiny canvas from producing a zero-size board', () => {
    const layout = computeLayout({ width: 40, height: 40, pixelRatio: 1, touch: false }, 1);
    expect(layout.boards[0]?.cell).toBeGreaterThanOrEqual(4);
  });
});
