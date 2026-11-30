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

const phoneCss: Viewport = { width: 390, height: 844, pixelRatio: 1, touch: true };

/** Every rectangle a versus layout places, boards included. */
const versusRects = (layout: Layout): Rect[] => {
  const slots = layout.versus;
  if (!slots) throw new Error('expected a versus layout');
  return [
    ...layout.boards,
    ...layout.nexts.filter((rect) => rect.width > 0),
    ...slots.names,
    slots.scoreCard,
    slots.scoreText,
    slots.sticker,
    ...slots.trays,
    ...slots.triangles,
    ...slots.legends,
  ];
};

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
    // The mock's 214 by 266 card, 27 taller to hold the heat meter under the score.
    expect(hud && { width: Math.round(hud.width), height: Math.round(hud.height) }).toEqual({
      width: 214,
      height: 293,
    });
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

  it('puts the score card and the tray in a column between two equal desktop boards', () => {
    const layout = computeLayout(desktop, 2);
    const [left, right] = layout.boards;
    const slots = layout.versus;
    expect(left?.cell).toBe(44);
    expect(left && right && left.cell === right.cell && left.y === right.y).toBe(true);
    expect(slots?.trays).toHaveLength(1);
    for (const rect of [slots?.scoreCard, ...(slots?.trays ?? []), ...(slots?.triangles ?? [])]) {
      expect(rect && left && rect.x >= left.x + left.width).toBe(true);
      expect(rect && right && rect.x + rect.width <= right.x).toBe(true);
    }
    expect(slots?.trays[0] && overlaps(slots.trays[0], slots.triangles[0] as Rect)).toBe(false);
    expect(versusRects(layout).every((rect) => inside(rect, desktop))).toBe(true);
  });

  it('keeps names above their boards and the next pair at the board top right', () => {
    const layout = computeLayout(desktop, 2);
    layout.boards.forEach((rect, seat) => {
      const name = layout.versus?.names[seat];
      const next = layout.nexts[seat];
      expect(name && name.y + name.height <= rect.y).toBe(true);
      expect(next && next.x + next.width <= rect.x + rect.width).toBe(true);
      expect(next && next.x > rect.x + rect.width / 2).toBe(true);
      expect(next && next.y + next.height <= rect.y).toBe(true);
    });
  });

  it('stacks two trays without touching the triangle counts when both seats are human', () => {
    const layout = computeLayout(desktop, 2, { trays: 2 });
    const [first, second] = layout.versus?.trays ?? [];
    const [triangles] = layout.versus?.triangles ?? [];
    expect(first && second && second.y >= first.y + first.height).toBe(true);
    expect(second && triangles && triangles.y >= second.y + second.height).toBe(true);
    expect(versusRects(layout).every((rect) => inside(rect, desktop))).toBe(true);
  });

  it('shows a big board and a miniature beside it on a phone, clear of the controls and the top bar', () => {
    for (const viewport of [phoneCss, phone]) {
      const layout = computeLayout(viewport, 2);
      const px = viewport.pixelRatio;
      const [mine, mini] = layout.boards;
      expect(layout.versus?.miniBoard).toBe(true);
      expect((mine?.cell ?? 0) / px).toBeGreaterThanOrEqual(28);
      expect((mini?.cell ?? 0) / px).toBeGreaterThanOrEqual(10);
      expect(mine && mini && mini.x >= mine.x + mine.width).toBe(true);
      for (const rect of versusRects(layout)) {
        expect(inside(rect, viewport)).toBe(true);
        expect(rect.y).toBeGreaterThanOrEqual(48 * px);
        expect(rect.y + rect.height).toBeLessThanOrEqual(viewport.height - 172 * px);
      }
    }
  });

  it('keeps every phone rectangle apart from the others in the column', () => {
    const layout = computeLayout(phoneCss, 2);
    const slots = layout.versus;
    const column = [
      slots?.scoreCard,
      layout.nexts[0],
      ...(slots?.trays ?? []),
      ...(slots?.triangles ?? []),
      layout.boards[1],
    ];
    column.forEach((a, i) => {
      for (const b of column.slice(i + 1)) {
        if (a && b && !(slots?.triangles[0] === a && slots?.triangles[1] === b)) expect(overlaps(a, b)).toBe(false);
      }
    });
  });

  it('keeps everything in the phone column inside it, clear of the board shadow and the canvas edge', () => {
    for (const viewport of [phoneCss, phone]) {
      const px = viewport.pixelRatio;
      const layout = computeLayout(viewport, 2);
      const [mine, mini] = layout.boards;
      const slots = layout.versus;
      if (!mine || !mini || !slots) throw new Error('expected two boards and versus slots');
      const left = mine.x + mine.width + mine.cell / 3 + 8 * px;
      const right = viewport.width - 8 * px;
      const card = tilted(slots.scoreCard, -2, 8 * px);
      const inColumn = (rect: Rect) => rect.x >= left - 0.5 && rect.x + rect.width <= right + 0.5;
      const pieces: Rect[] = [
        card,
        slots.sticker,
        layout.nexts[0] as Rect,
        ...slots.trays.map((tray) => tilted(tray, 1, tray.width * 0.044)),
        ...slots.triangles,
        { ...mini, width: mini.width + mini.cell / 3, height: mini.height + mini.cell / 3 },
        slots.names[1] as Rect,
      ];
      pieces.forEach((rect) => {
        expect(inColumn(rect)).toBe(true);
      });
      expect(card.y).toBeGreaterThanOrEqual(48 * px);
      expect(mine.cell / px).toBeGreaterThanOrEqual(30);
    }
  });

  it.each([
    { name: 'a 960x540 desktop', viewport: { width: 960, height: 540, pixelRatio: 1, touch: false } },
    { name: 'a 1440x900 desktop', viewport: desktop },
    { name: 'a 390 px phone at 2x', viewport: phone },
  ])('never sizes versus labels under 13 CSS px, on $name', ({ viewport }) => {
    const slots = computeLayout(viewport, 2).versus;
    expect((slots?.labelPx ?? 0) / viewport.pixelRatio).toBeGreaterThanOrEqual(13);
  });
});

/** The box around `rect` turned `degrees` about its centre, grown right and down by its hard shadow. */
function tilted(rect: Rect, degrees: number, shadow: number): Rect {
  const turn = (degrees * Math.PI) / 180;
  const halfWidth = rect.width / 2;
  const halfHeight = rect.height / 2;
  const reachX = Math.abs(halfWidth * Math.cos(turn)) + Math.abs(halfHeight * Math.sin(turn));
  const reachY = Math.abs(halfWidth * Math.sin(turn)) + Math.abs(halfHeight * Math.cos(turn));
  const centre = { x: rect.x + halfWidth, y: rect.y + halfHeight };
  return {
    x: centre.x - reachX,
    y: centre.y - reachY,
    width: 2 * reachX + shadow,
    height: 2 * reachY + shadow,
  };
}
