import { EventLog, TICK_DT } from '@arcade/core';
import { expect, it } from 'vitest';
import { DEFAULT_COURSE, LISTED_COURSES } from '../courses/index.ts';
import type { GameEvent } from '../events.ts';
import { centreOf, playerOf } from '../racers.ts';
import { hold } from '../test-world.ts';
import { createWorld, stepWorld } from '../world.ts';
import { COUNTDOWN_TICKS } from './standings.ts';

const forward = hold({ x: 1, y: 0 });
const press = { ...forward, kick: true, kickHeld: true };
function start(course = DEFAULT_COURSE) {
  const world = createWorld(course, new EventLog<GameEvent>(), { seed: 1, difficulty: 'normal' });
  for (let tick = 0; tick < COUNTDOWN_TICKS; tick++) stepWorld(world, forward, TICK_DT);
  return world;
}
it.each(LISTED_COURSES)('gives no extra pace or bonk for repeatedly pressing B in $name', (course) => {
  const spam = start(course),
    clean = start(course);
  for (let t = 0; t < 90; t++) {
    stepWorld(spam, t % 2 === 0 ? press : forward, TICK_DT);
    stepWorld(clean, forward, TICK_DT);
    expect(playerOf(spam).body).toEqual(playerOf(clean).body);
    expect(playerOf(spam).status.bonking).toBe(0);
  }
});
it('sheds only the closest closing lock and leaves the pull and latch intact', () => {
  const w = start(),
    r = playerOf(w);
  const { x, y } = centreOf(r);
  r.status.latched = 60;
  r.status.undertow = 75;
  for (const dx of [40, 25])
    w.squids.push({ x: x - dx, y, vx: 160, vy: 0, owner: 'bo', ttl: 320, target: { kind: 'racer', id: 'player' } });
  stepWorld(w, press, TICK_DT);
  expect(w.squids.map((s) => s.dodgedBy)).toEqual([undefined, 'player']);
  expect([r.status.latched, r.status.undertow, r.status.bonking]).toEqual([59, 74, 0]);
});
it('waits for control to return before allowing a shake', () => {
  const w = start(),
    r = playerOf(w);
  r.status.stunned = 1;
  r.status.latched = 70;
  stepWorld(w, press, TICK_DT);
  expect(r.status.latched).toBe(69);
  stepWorld(w, press, TICK_DT);
  expect([r.status.latched, r.status.bonking]).toEqual([38, 0]);
});
