import { EventLog, TICK_DT } from '@arcade/core';
import { expect, it } from 'vitest';
import { DEFAULT_COURSE, LISTED_COURSES } from '../courses/index.ts';
import type { GameEvent } from '../events.ts';
import { fireUndertow } from '../powerups/undertow.ts';
import { centreOf, playerOf } from '../racers.ts';
import { hold } from '../test-world.ts';
import { createWorld, stepWorld } from '../world.ts';
import { counterFor } from './counter.ts';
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
it.each([true, false])('dodges a head-on shot before a nearer warning, warning first %s', (warningFirst) => {
  const w = start();
  const r = playerOf(w);
  r.body.vx = 100;
  const { x, y } = centreOf(r);
  const target = { kind: 'racer', id: 'player' } as const;
  const warning = { x: x - 52, y, vx: 160, vy: 0, owner: 'bo', ttl: 320, target } as const;
  const ready = { x: x + 60, y, vx: -160, vy: 0, owner: 'tess', ttl: 320, target } as const;
  w.squids.push(...(warningFirst ? [warning, ready] : [ready, warning]));
  const prompt = counterFor(w, r)?.kind;
  stepWorld(w, press, TICK_DT);
  expect([prompt, ...w.squids.filter((shot) => shot.dodgedBy === r.id).map((shot) => shot.owner)]).toEqual([
    'dodge',
    'tess',
  ]);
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

it('shortens a pull once, then allows a fresh defense on the next pull', () => {
  const w = start(),
    r = playerOf(w);
  const source = w.racers.find((other) => other.id === 'tess');
  function pull() {
    if (!source) throw new Error('No second racer');
    source.progress = r.progress + 4;
    fireUndertow(w, source);
    stepWorld(w, press, TICK_DT);
  }
  r.progress = 300;
  pull();
  expect(r.status.undertow).toBe(69);
  for (let i = 0; i < 20; i++) stepWorld(w, forward, TICK_DT);
  stepWorld(w, press, TICK_DT);
  expect(r.status.undertow).toBe(48);
  pull();
  expect(r.status.undertow).toBe(69);
});

it('charges an early attempt only for a closing lock and advances the online cue by the input delay', () => {
  const w = start(),
    r = playerOf(w),
    { x, y } = centreOf(r);
  const target = { kind: 'racer', id: 'player' } as const;
  w.squids.push({ x: x - 56, y, vx: 160, vy: 0, owner: 'bo', ttl: 320, target });
  expect([counterFor(w, r)?.kind, counterFor(w, r, 4)?.kind]).toEqual(['incoming', 'dodge']);
  stepWorld(w, press, TICK_DT);
  expect([r.kickCooldown, w.squids[0]?.dodgedBy]).toEqual([24, undefined]);
  const away = start(),
    racer = playerOf(away);
  away.squids.push({ x: x - 25, y, vx: -160, vy: 0, owner: 'bo', ttl: 320, target });
  stepWorld(away, press, TICK_DT);
  expect([racer.kickCooldown, away.squids[0]?.dodgedBy]).toEqual([0, undefined]);
});
