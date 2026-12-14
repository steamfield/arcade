/** A fired boost at race pace, including steering, gravity and wind while it lasts. */
import { describe, expect, it } from 'vitest';
import { laneWorld, ticksOfRacer } from '../media/test-kit.ts';
import { giveItems, hold, IDLE, step } from '../test-world.ts';
import { TILE, type Vec } from '../types.ts';

const RIGHT = { x: 1, y: 0 };
const UP = { x: 0, y: -1 };
const DIAGONAL = { x: 1, y: -1 };

function straight(medium: 'run' | 'flight', windSpeed: number) {
  const rows = [
    ...Array<string>(7).fill('>>>>>>>>>>>>>>>>>>>>>>>>>>F'),
    '>>1>>>>>>>>>>>>>>>>>>>>>>>F',
    '###########################',
  ];
  const extra: Record<string, number> = medium === 'flight' ? { cruise: 170, windSpeed } : { runSpeed: 140, windSpeed };
  const race = laneWorld(medium, rows, { tuning: { extra } });
  const { world, player, log } = race;
  step(world, log, 10, hold(RIGHT));
  player.body.vx = (medium === 'flight' ? 170 : 140) + windSpeed;
  giveItems(player, ['jetFin']);
  return race;
}

describe('horizontal bursts', () => {
  it.each([
    ['run', 'racer.jumped', UP],
    ['flight', 'racer.flapped', DIAGONAL],
  ] as const)('gains a tile in a tailwind during a %s ascent without changing its arc', (medium, event, move) => {
    const travel = (use: boolean) => {
      const { world, player, log } = straight(medium, 40);
      step(world, log, 1, hold(move, { use }));
      step(world, log, 22, hold(DIAGONAL));
      const { x, y, vy } = player.body;
      return { x, arc: { y, vy, ascent: ticksOfRacer(log, event) } };
    };
    const cruise = travel(false);
    const burst = travel(true);
    expect(burst.arc.ascent).toEqual([11]);
    expect(burst.arc).toEqual(cruise.arc);
    expect(burst.x - cruise.x).toBeGreaterThan(TILE);
  });

  it('keeps a faster tailwind and lets a flyer brake out of the burst', () => {
    const { world, log, player } = straight('flight', 80);
    step(world, log, 1, hold(DIAGONAL, { use: true }));
    expect(player.body.vx).toBeGreaterThanOrEqual(250);
    const launch = player.body.vx;
    step(world, log, 4, hold({ x: -1, y: 0 }));
    expect(player.body.vx).toBeLessThan(launch);
    expect(player.status.dashing).toBe(0);
  });
});

describe('Ion Thrusters', () => {
  const rows = [
    '..........................F',
    '...1......................F',
    ...Array<string>(6).fill('..........................F'),
  ];

  function burn(velocity: Vec, use: boolean, planet = false) {
    const wells = planet ? [{ col: 5, row: 5, reach: 7, pull: 300 }] : [];
    const race = laneWorld('drift', rows, { wells });
    const { world, player, log } = race;
    player.body.vx = velocity.x;
    player.body.vy = velocity.y;
    giveItems(player, ['jetFin']);
    step(world, log, 1, hold(RIGHT, { use }));
    return race;
  }

  it('adds forward speed without erasing sideways drift or exceeding the speed cap', () => {
    const start = { x: 115, y: 90 };
    const cruise = burn(start, false).player.body;
    const burst = burn(start, true).player.body;
    expect(burst.vx - cruise.vx).toBeGreaterThan(60);
    expect(burst.vy).toBeCloseTo(cruise.vy, 8);
    expect(Math.hypot(burst.vx, burst.vy)).toBeLessThanOrEqual(210.000001);
  });

  it('lets a planet bend the path during the bonk window', () => {
    const orbit = (planet: boolean) => {
      const { world, player, log } = burn({ x: 110, y: 0 }, true, planet);
      step(world, log, 15, IDLE);
      return player.body;
    };
    const space = orbit(false);
    const planet = orbit(true);
    expect(planet.vy - space.vy).toBeGreaterThan(20);
    expect(planet.y - space.y).toBeGreaterThan(2);
  });
});
