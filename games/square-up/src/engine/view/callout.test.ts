import { describe, expect, it } from 'vitest';
import { calloutLabel } from './callout.ts';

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
