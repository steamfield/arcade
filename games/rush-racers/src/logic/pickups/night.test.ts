import { EventLog, TICK_DT } from '@arcade/core';
import { expect, it } from 'vitest';
import { DEFAULT_COURSE } from '../courses/index.ts';
import type { GameEvent } from '../events.ts';
import { playerOf } from '../racers.ts';
import { giveItems, IDLE, placeOnTile } from '../test-world.ts';
import { TILE } from '../types.ts';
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

/** Race the same cave approach at two points in the ceiling eel's cycle. */
function crossing(delay: number, dive: boolean) {
  const events = new EventLog<GameEvent>(10000);
  const world = createWorld(DEFAULT_COURSE, events, { seed: 1, difficulty: 'normal' });
  world.race.phase = 'racing';
  for (let i = 0; i < delay; i++) stepWorld(world, IDLE, TICK_DT);
  const r = playerOf(world);
  placeOnTile(r, 815, 8);
  r.body.vx = 86;
  for (let t = 0; t < 180; t++) {
    const y = !dive ? 0 : t < 48 ? 1 : t >= 74 && t < 120 ? -1 : 0;
    stepWorld(world, { ...IDLE, move: { x: 1, y } }, TICK_DT);
    if (r.body.x >= 826 * TILE) {
      const hits = events.all().flatMap((e) => (e.type === 'racer.hit' && e.id === r.id ? [e.cause] : []));
      return { time: t + 1, hits, pearls: r.pearls, lit: (r.lightUntil ?? 0) > world.tick };
    }
  }
  throw new Error('Could not rejoin the current before the next eel');
}

it('offers a fast exposed line and a slower lit exit under the eel', () => {
  const timed = crossing(0, false);
  const caught = crossing(30, false);
  const safe = crossing(30, true);
  expect(timed.hits).toEqual([]);
  expect(caught.hits).toEqual(['eel']);
  expect(safe).toMatchObject({ hits: [], pearls: 7, lit: true });
  expect(timed.time).toBeLessThan(safe.time);
  expect(safe.time).toBeLessThan(caught.time);
});
