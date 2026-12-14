import { expect, it } from 'vitest';
import { isHarmful } from './hazards/enemies/contact.ts';
import { arena, enemyAt } from './hazards/enemies/test-arena.ts';
import { bareFlyer, fly, ticksOfRacer } from './media/flight/test-kit.ts';
import { FLIGHT_TUNING } from './media/flight/tuning.ts';
import { modifiersFor } from './modifiers.ts';
import { fireItem } from './powerups/use.ts';
import { eventsIn, giveItems, hold, IDLE, racerOf } from './test-world.ts';

it('remembers a slightly early second flap once', () => {
  const ready = FLIGHT_TUNING.extra.flapCooldownTicks;
  const { log } = fly(bareFlyer(), ready * 3, (tick) =>
    tick === 0 || tick >= ready - 3 ? hold({ x: 0, y: -1 }) : IDLE,
  );
  expect(ticksOfRacer(log, 'racer.flapped')).toEqual([0, ready]);
});

const POOL = ['#############', '#1......S..F#', '#############'];

it('lets a swimmer cut back after the shark misses', () => {
  const { world } = arena(POOL);
  const shark = enemyAt(world);
  shark.mode = 'recover';
  expect(isHarmful(shark)).toBe(false);
  shark.mode = 'charge';
  expect(isHarmful(shark)).toBe(true);
});

it('saves a pull with nobody ahead and leaves the next item ready', () => {
  const { world, log } = arena(POOL);
  const racer = racerOf(world, 'player');
  racer.progress = 0;
  giveItems(racer, ['undertow']);
  expect(fireItem(world, racer, 0, { x: 1, y: 0 })).toBe(false);
  expect([racer.items, racer.useCooldown, eventsIn(log, 'item.used')]).toEqual([
    [{ kind: 'undertow', charges: 1 }, null, null],
    0,
    [],
  ]);
});

it('pocketing a burst gives no free speed', () => {
  const { world } = arena(POOL);
  const racer = racerOf(world, 'player');
  const before = modifiersFor(world, racer);
  giveItems(racer, ['jetFin']);
  expect(modifiersFor(world, racer)).toEqual(before);
});
