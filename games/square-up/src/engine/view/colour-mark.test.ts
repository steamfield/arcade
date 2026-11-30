import { describe, expect, it } from 'vitest';
import { colourMark } from './colour-mark.ts';
import { HIGH_CONTRAST, PALETTE } from './palette.ts';

describe('colour marks', () => {
  it('marks pink with a dot and violet with a bar under high contrast, and leaves yellow plain', () => {
    expect(colourMark(HIGH_CONTRAST, 'p', 20)).toEqual({ kind: 'dot', radius: expect.closeTo(3) });
    expect(colourMark(HIGH_CONTRAST, 'v', 20)).toEqual({
      kind: 'bar',
      width: expect.closeTo(11),
      height: expect.closeTo(3.4),
    });
    expect(colourMark(HIGH_CONTRAST, 'y', 20)).toBeNull();
  });

  it('keeps the normal look free of marks', () => {
    expect(['p', 'y', 'v'].map((colour) => colourMark(PALETTE, colour as 'p' | 'y' | 'v', 20))).toEqual([
      null,
      null,
      null,
    ]);
  });
});
