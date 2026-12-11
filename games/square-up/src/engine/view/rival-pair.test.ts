import { EventLog } from '@arcade/core';
import { expect, it } from 'vitest';
import type { GameEvent } from '../../logic/events.ts';
import { parseGrid } from '../../logic/grid.ts';
import { hashPlayfield } from '../../logic/hash.ts';
import { createPlayfield, type PlayfieldConfig, stepPlayfield } from '../../logic/playfield.ts';
import { applyMove } from '../../logic/replica.ts';
import { NO_INTENT } from '../../logic/types.ts';
import { nextChipColours, rivalPairCells } from './rival-pair.ts';

const CONFIG: PlayfieldConfig = {
  seat: 1,
  level: 1,
  speed: 'low',
  pace: 'modern',
  boardSeed: 1,
  sequenceSeed: 2,
  junkSeed: 3,
};

it('shows the colours of piece zero and the queued pair after its lock without advancing the sequence', () => {
  const liveEvents = new EventLog<GameEvent>();
  const live = createPlayfield(CONFIG, liveEvents);
  const replica = createPlayfield({ ...CONFIG, replica: true }, new EventLog<GameEvent>());
  for (const pf of [live, replica]) {
    pf.grid = parseGrid('V.......');
    pf.trianglesLeft = 1;
  }

  const initialHash = hashPlayfield(replica);
  expect(rivalPairCells(replica, { index: 0, col: 4, row: 5, orientation: 1 })).toEqual([
    { col: 4, row: 5, colour: 'v', link: 'up' },
    { col: 4, row: 4, colour: 'p', link: 'down' },
  ]);
  expect(hashPlayfield(replica)).toBe(initialHash);

  stepPlayfield(live, { ...NO_INTENT, hardDrop: true });
  const lock = liveEvents.all().find((event) => event.type === 'move.settled');
  if (!lock) throw new Error('expected the first lock to settle');
  expect(applyMove(replica, lock.record)).toEqual({ ok: true });
  expect(rivalPairCells(replica, { index: 1, col: 1, row: 6, orientation: 2 })).toEqual([
    { col: 2, row: 6, colour: 'p', link: 'left' },
    { col: 1, row: 6, colour: 'y', link: 'right' },
  ]);
  expect(hashPlayfield(replica)).toBe(lock.record.hash);
  expect(replica).toMatchObject({ active: null, phase: 'entering' });
});

it('skips halves over the top, past the right wall or on occupied cells', () => {
  const replica = createPlayfield({ ...CONFIG, replica: true }, new EventLog<GameEvent>());
  replica.grid = parseGrid('......V.');
  expect(rivalPairCells(replica, { index: 0, col: 4, row: 0, orientation: 3 })).toEqual([
    null,
    { col: 4, row: 0, colour: 'p', link: 'up' },
  ]);
  expect(rivalPairCells(replica, { index: 0, col: 7, row: 15, orientation: 0 })).toEqual([
    { col: 7, row: 15, colour: 'v', link: 'right' },
    null,
  ]);
  expect(rivalPairCells(replica, { index: 0, col: 6, row: 15, orientation: 0 })).toEqual([
    null,
    { col: 7, row: 15, colour: 'p', link: 'left' },
  ]);
});

it('previews the colours the replica will use for the piece after the visible pose', () => {
  const liveEvents = new EventLog<GameEvent>();
  const replicaEvents = new EventLog<GameEvent>();
  const live = createPlayfield(CONFIG, liveEvents);
  const replica = createPlayfield({ ...CONFIG, replica: true }, replicaEvents);
  for (const pf of [live, replica]) {
    pf.grid = parseGrid('V......V');
    pf.trianglesLeft = 2;
  }
  for (let tick = 0; tick < 24; tick++) stepPlayfield(live, { ...NO_INTENT, hardDrop: true });
  const [first, second, third] = liveEvents.all().filter((event) => event.type === 'move.settled');
  if (!first || !second || !third) throw new Error('expected three settled locks');

  const spawnPose = { index: 0, col: 3, row: 0, orientation: 0 } as const;
  expect(nextChipColours(replica, spawnPose)).toEqual({ a: 'p', b: 'y' });
  expect(applyMove(replica, first.record)).toEqual({ ok: true });

  const pose = { ...spawnPose, index: 1 };
  expect(nextChipColours(replica, null)).toEqual({ a: 'p', b: 'y' });
  expect(nextChipColours(replica, { ...pose, col: 7, row: 15 })).toEqual({ a: 'p', b: 'y' });
  const preview = nextChipColours(replica, pose);
  expect(preview).toEqual({ a: 'v', b: 'y' });
  expect(nextChipColours(replica, { ...pose, row: 5, orientation: 3 })).toEqual(preview);
  expect(nextChipColours(replica, null)).toEqual({ a: 'p', b: 'y' });
  expect(replica).toMatchObject({ active: null, phase: 'entering', next: { a: 'p', b: 'y' } });
  expect(hashPlayfield(replica)).toBe(first.record.hash);

  expect(applyMove(replica, second.record)).toEqual({ ok: true });
  expect(replica.next).toEqual(preview);
  const nextPose = { ...spawnPose, index: 2 };
  const nextPreview = nextChipColours(replica, nextPose);
  expect(applyMove(replica, third.record)).toEqual({ ok: true });
  expect(replica.next).toEqual(nextPreview);
  expect(replicaEvents.all().find((event) => event.type === 'piece.spawned' && event.index === 2)).toMatchObject({
    colours: preview,
  });
});
