import { EventLog, TICK_DT } from '@arcade/core';
import { expect, it } from 'vitest';
import { DEFAULT_COURSE, LISTED_COURSES, levelOf } from '../courses/index.ts';
import type { GameEvent } from '../events.ts';
import { isSolid } from '../level/query.ts';
import { playerOf } from '../racers.ts';
import { giveItems, IDLE, placeOnTile } from '../test-world.ts';
import { RACER_IDS } from '../types.ts';
import { createWorld, stepRace } from '../world.ts';

it.each(LISTED_COURSES)('places visible supplies in open space on $name', (course) => {
  const level = levelOf(course);
  expect(course.supplies?.[0]?.kind).toBe('jetFin');
  for (const { x, y } of course.supplies ?? []) expect(isSolid(level, new Set(), x, y)).toBe(false);
});

it('reserves each supply for each racer, leaving it alone on a duplicate or full inventory', () => {
  const world = createWorld(DEFAULT_COURSE, new EventLog<GameEvent>(), { seed: 7, humans: RACER_IDS });
  world.race.phase = 'racing';
  const r = playerOf(world);
  const step = () => {
    placeOnTile(r, 34, 4);
    stepRace(world, { player: IDLE, tess: IDLE, squib: IDLE, bo: IDLE }, TICK_DT);
  };
  giveItems(r, ['jetFin']);
  step();
  expect(r.items[0]).toEqual({ kind: 'jetFin', charges: 3 });
  giveItems(r, ['inkSac', 'bubbleShield', 'puffer']);
  step();
  expect(r.items.map((item) => item?.kind)).toEqual(['inkSac', 'bubbleShield', 'puffer']);
  giveItems(r, ['inkSac']);
  step();
  expect([r.items[1], r.selected]).toEqual([{ kind: 'jetFin', charges: 1 }, 0]);
  giveItems(r, []);
  step();
  expect(r.items).toEqual([null, null, null]);
  const second = world.racers.find((racer) => racer.id === 'tess');
  if (!second) throw new Error('Missing second player');
  placeOnTile(r, 52, 5);
  placeOnTile(second, 34, 4);
  stepRace(world, { player: IDLE, tess: IDLE, squib: IDLE, bo: IDLE }, TICK_DT);
  expect(second.items[0]).toEqual({ kind: 'jetFin', charges: 1 });
});
