import { EventLog, TICK_DT } from '@arcade/core';
import { expect, it } from 'vitest';
import { DEFAULT_COURSE } from '../courses/index.ts';
import type { GameEvent } from '../events.ts';
import { playerOf } from '../racers.ts';
import { giveItems, IDLE, placeOnTile } from '../test-world.ts';
import { createWorld, stepWorld } from '../world.ts';

it('lights the road for the collector of a cave pearl, even after leaving the pickup', () => {
  const world = createWorld(DEFAULT_COURSE, new EventLog<GameEvent>(), { seed: 1 });
  world.race.phase = 'racing';
  const racer = playerOf(world);
  placeOnTile(racer, 818, 10);
  stepWorld(world, IDLE, TICK_DT);
  expect([racer.pearls, racer.lightUntil, world.racers.find((r) => r.id === 'bo')?.lightUntil]).toEqual([
    1,
    73,
    undefined,
  ]);
  giveItems(racer, [{ kind: 'glowLantern', charges: 1 }]);
  stepWorld(world, { ...IDLE, use: true }, TICK_DT);
  expect([racer.items, racer.lightUntil]).toEqual([[null, null, null], 122]);
});
