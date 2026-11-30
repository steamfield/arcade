/**
 * The key legends of local versus: under the score column, one per board, the keys that move and
 * turn that board's pieces on small paper caps with the action's name beside them on the sky.
 * Labels are floored at the minimum label size; a legend whose slot is too narrow for that shrinks
 * as a whole to fit, as the phone's HUD row does, so it never runs into the other legend or a board.
 */
import type Phaser from 'phaser';
import { type Layout, MIN_LABEL_CSS_PX, type Rect } from '../layout.ts';
import { drawCard } from './kit-shapes.ts';
import type { Palette } from './palette.ts';
import { labelStyle } from './pop-text.ts';

type Text = Phaser.GameObjects.Text;

/** Key legends: the keys for moving and for turning, per board. */
const LEGENDS: readonly (readonly (readonly [readonly string[], string])[])[] = [
  [
    [['A', 'S', 'D'], 'move'],
    [['F', 'G'], 'turn'],
  ],
  [
    [['←', '↓', '→'], 'move'],
    [['K', 'L'], 'turn'],
  ],
];
/** The label size in mock units before the floor, and a cap's side as a multiple of the label size. */
const LABEL_MOCK_PX = 11;
const CAP_TO_LABEL = 1.5;
/** Gaps between caps and between rows, in mock units. */
const CAP_GAP = 3;
const ROW_GAP = 6;

/**
 * Draws a legend in each of the layout's legend rectangles: caps into `cards`, texts at `depth`.
 *
 * @returns The texts made, for the caller to destroy on the next layout.
 */
export function drawKeyLegends(
  scene: Phaser.Scene,
  cards: Phaser.GameObjects.Graphics,
  palette: Palette,
  layout: Layout,
  depth: number,
): Text[] {
  const slots = layout.versus;
  if (!slots) return [];
  const { unit } = slots;
  const labelPx = Math.max(MIN_LABEL_CSS_PX * layout.viewport.pixelRatio, LABEL_MOCK_PX * unit);
  const glyphStyle = labelStyle(palette, labelPx);
  const nameStyle = labelStyle(palette, labelPx, palette.groundText);
  const texts: Text[] = [];
  slots.legends.forEach((rect, seat) => {
    const rows = (LEGENDS[seat] ?? []).map(([keys, action]) => ({
      glyphs: keys.map((glyph) => scene.add.text(0, 0, glyph, glyphStyle).setOrigin(0.5).setDepth(depth)),
      name: scene.add.text(0, 0, action, nameStyle).setOrigin(0, 0.5).setDepth(depth),
    }));
    const cap = Math.max(20 * unit, labelPx * CAP_TO_LABEL);
    const gap = CAP_GAP * unit;
    const widest = Math.max(...rows.map((row) => row.glyphs.length * (cap + gap) + gap + row.name.width));
    const fit = Math.min(1, rect.width / widest);
    for (const [index, row] of rows.entries()) {
      placeRow(cards, palette, row, { rect, index, cap: cap * fit, gap: gap * fit, fit, unit });
      texts.push(...row.glyphs, row.name);
    }
  });
  return texts;
}

/** Places one legend row: its caps left to right, then the action's name. */
function placeRow(
  cards: Phaser.GameObjects.Graphics,
  palette: Palette,
  row: { glyphs: Text[]; name: Text },
  at: { rect: Rect; index: number; cap: number; gap: number; fit: number; unit: number },
): void {
  const { rect, cap, gap, fit, unit } = at;
  const y = rect.y + at.index * (cap + ROW_GAP * unit * fit);
  row.glyphs.forEach((glyph, col) => {
    const box = { x: rect.x + col * (cap + gap), y, width: cap, height: cap };
    drawCard(cards, palette, box, 0, 2 * unit * fit, 1.5 * unit * fit);
    glyph.setScale(fit).setPosition(box.x + cap / 2, y + cap / 2);
  });
  row.name.setScale(fit).setPosition(rect.x + row.glyphs.length * (cap + gap) + gap, y + cap / 2);
}
