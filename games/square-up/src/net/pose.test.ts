import { expect, it } from 'vitest';
import { NO_INTENT, type Placement } from '../logic/types.ts';
import { playerMovedPair } from './pose.ts';

it('recognises steering and drop rows on the current tick', () => {
  const before: Placement = { col: 3, row: 1, orientation: 0 };
  const below = { ...before, row: 2 };
  const down = { ...NO_INTENT, down: true };
  const hardDrop = { ...NO_INTENT, hardDrop: true };
  expect([
    playerMovedPair(before, { ...before, col: 2 }, { ...NO_INTENT, left: true }),
    playerMovedPair(before, { ...before, orientation: 1 }, { ...NO_INTENT, rotateCcw: true }),
    playerMovedPair(before, below, down),
    playerMovedPair(before, below, hardDrop),
    playerMovedPair(before, below, NO_INTENT),
    playerMovedPair(before, before, down),
    playerMovedPair(before, before, hardDrop),
  ]).toEqual([true, true, true, true, false, false, false]);
});
