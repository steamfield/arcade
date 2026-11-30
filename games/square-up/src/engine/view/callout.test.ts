import { describe, expect, it } from 'vitest';
import { computeLayout } from '../layout.ts';
import { calloutLabel, calloutSide } from './callout.ts';

describe('calloutLabel', () => {
  it.each([
    { chain: 1, lines: 1, label: null },
    { chain: 1, lines: 2, label: { main: 'double', sub: '' } },
    { chain: 1, lines: 3, label: { main: 'triple', sub: '' } },
    { chain: 1, lines: 6, label: { main: 'mega', sub: '' } },
    { chain: 2, lines: 0, label: { main: 'chain\nx2', sub: '' } },
    { chain: 2, lines: 2, label: { main: 'chain\nx2', sub: 'double' } },
    { chain: 3, lines: 4, label: { main: 'chain\nx3', sub: 'mega' } },
  ])('chain $chain with $lines lines reads $label', ({ chain, lines, label }) => {
    expect(calloutLabel(chain, lines)).toEqual(label);
  });
});

describe('calloutSide', () => {
  const desktop = { width: 1440, height: 900, pixelRatio: 1, touch: false };
  /** The room a size-2 callout needs beside a board: its diameter and a small gap. */
  const reach = (cell: number) => 2 * 1.7 * cell + 0.15 * cell;

  it('puts each versus board’s callout on the side away from the centre column', () => {
    const [left, right] = computeLayout(desktop, 2).boards;
    if (!left || !right) throw new Error('the versus layout has two boards');
    expect(calloutSide(left, desktop.width, reach(left.cell))).toBe('left');
    expect(calloutSide(right, desktop.width, reach(right.cell))).toBe('right');
  });

  it('falls back to the other side when the outer side has no room', () => {
    expect(calloutSide({ x: 700, width: 200 }, 1000, 150)).toBe('left');
    expect(calloutSide({ x: 50, width: 200 }, 1000, 150)).toBe('right');
  });

  it('answers null when neither side has room, as on a phone', () => {
    expect(calloutSide({ x: 50, width: 900 }, 1000, 150)).toBeNull();
  });
});
