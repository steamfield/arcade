import { expect, it } from 'vitest';
import { type PairPose, type SentPose, shouldSendPose } from './pose.ts';

it('sends the latest pose when four ticks have elapsed and skips unchanged poses', () => {
  const spawn: PairPose = { index: 0, col: 3, row: 0, orientation: 0 };
  const left: PairPose = { ...spawn, col: 2 };
  const turned: PairPose = { ...left, orientation: 1 };
  const lowered: PairPose = { ...turned, row: 1 };
  const nextPiece: PairPose = { ...spawn, index: 1 };
  const inputs = [spawn, left, turned, lowered, lowered, lowered, lowered, spawn, lowered, nextPiece];
  const sent: SentPose[] = [];
  let last: SentPose = { pose: null, tick: Number.NEGATIVE_INFINITY };
  inputs.forEach((pose, i) => {
    const tick = i + 1;
    if (!shouldSendPose(last, pose, tick)) return;
    last = { pose, tick };
    sent.push(last);
  });
  expect(sent).toEqual([
    { tick: 1, pose: spawn },
    { tick: 5, pose: lowered },
    { tick: 10, pose: nextPiece },
  ]);
});
