/** Stick-only routes on Thunderhead Pass, with the real winds, feather pickups and ring boosts. */
import { EventLog } from '@arcade/core';
import { expect, it } from 'vitest';
import { BOT_PROFILES } from '../../ai/profiles.ts';
import { race, racesTimeoutMs } from '../../balance/race-bots.ts';
import { COURSES } from '../../courses/index.ts';
import type { GameEvent } from '../../events.ts';
import { PEARL } from '../../powerups/tuning.ts';
import { HEADWIND } from '../../powerups/twists/headwind.ts';
import { centreOf } from '../../racers.ts';
import { hold, placeOnTile, racerOf, step } from '../../test-world.ts';
import { type CharacterId, type Difficulty, TILE } from '../../types.ts';
import { createWorld } from '../../world.ts';
import { ticksOfRacer } from './test-kit.ts';

const RIGHT = hold({ x: 1, y: 0 });
const GLIDE = hold({ x: Math.SQRT1_2, y: -Math.SQRT1_2 });
const DIVE = hold({ x: Math.SQRT1_2, y: Math.SQRT1_2 });
type Change = [tick: number, input: typeof RIGHT];

/** Start each approach at cruise, with the other racers back on the grid. */
function approach(col: number, row: number, character: CharacterId = 'rudy', difficulty: Difficulty = 'normal') {
  const log = new EventLog<GameEvent>(10000);
  const world = createWorld(COURSES['thunderhead-pass'], log, { seed: 1, difficulty, character });
  world.race.phase = 'racing';
  const player = racerOf(world, 'player');
  placeOnTile(player, col, row);
  player.body.vx = 170;
  return { world, log, player };
}

/** Change stick direction at fixed ticks. Missing a boost never reschedules the later flaps. */
function flyLine({ world, log }: ReturnType<typeof approach>, ticks: number, changes: Change[]) {
  let held = RIGHT;
  for (const [tick, input] of changes) {
    step(world, log, tick - world.tick, held);
    held = input;
  }
  step(world, log, ticks - world.tick, held);
  expect(ticksOfRacer(log, 'racer.kicked')).toEqual([]);
  expect(ticksOfRacer(log, 'item.used')).toEqual([]);
  return world.ringsPassed.player.map((index) => world.level.rings[index]?.x);
}

const FLAT = [206, 210, 214, 218, 222];

it('takes the approach balloon and all five teaching rings with one flap, even three ticks early or late', () => {
  for (const tick of [5, 2, 8]) {
    const race = approach(198, 7);
    expect(flyLine(race, 110, [[tick, GLIDE]]), `flap at ${tick}`).toEqual(FLAT);
    expect(ticksOfRacer(race.log, 'racer.flapped')).toEqual([tick + 1]);
    if (tick === 5) expect(openedBalloons(race)).toEqual([202]);
  }
  expect(flyLine(approach(308, 7), 110, [[5, GLIDE]])).toEqual([316, 320, 324, 328, 332]);
});

it('lets Zip and Easy flyers start lower and hold their stronger flap through the line', () => {
  expect(flyLine(approach(198, 7.5, 'gil'), 110, [[5, GLIDE]])).toEqual(FLAT);
  expect(flyLine(approach(198, 8.25, 'rudy', 'easy'), 110, [[5, GLIDE]])).toEqual(FLAT);
  expect(flyLine(approach(198, 9, 'gil', 'easy'), 110, [[5, GLIDE]])).toEqual(FLAT);
});

it('can stay on the line through a Headwind by setting up a little higher', () => {
  const race = approach(198, 6.6);
  const rival = racerOf(race.world, 'tess');
  placeOnTile(rival, 197, 15);
  HEADWIND.fire(race.world, rival, RIGHT.move);
  expect(flyLine(race, 150, [[4, GLIDE]])).toEqual(FLAT);
  expect(ticksOfRacer(race.log, 'ring.passed')[0]).toBeGreaterThan(40);
});

function openedBalloons({ world, log }: ReturnType<typeof approach>) {
  return log
    .all()
    .flatMap((event) =>
      event.type === 'clam.opened' && event.id === 'player' ? [world.level.clams[event.index]?.x] : [],
    );
}

it('offers a balloon and a clear way out beneath the first Sunbreak bank', () => {
  const race = approach(422, 23);
  expect(flyLine(race, 125, [[8, GLIDE]])).toEqual([]);
  expect(openedBalloons(race)).toEqual([433]);
  expect(centreOf(race.player).x).toBeGreaterThan(443 * TILE);
});

const FIRST_WAVE = [424, 430, 436, 442, 448, 454, 460, 466];

/** Release over the bank, pull out and repeat at about 50 ticks per flap. */
function firstWave(pullout = 82, release = 125): Change[] {
  return [
    [0, GLIDE],
    [58, RIGHT],
    [pullout, GLIDE],
    [release, RIGHT],
    [131, GLIDE],
    [175, RIGHT],
    [181, GLIDE],
  ];
}

it('keeps the Sunbreak rhythm with a full feather count or after the leader takes every feather', () => {
  const capped = approach(415, 14);
  capped.player.pearls = PEARL.cap;
  expect(flyLine(capped, 222, firstWave())).toEqual(FIRST_WAVE);
  const stripped = approach(415, 14);
  for (const i of stripped.world.level.pearls.keys()) stripped.world.pearlsTaken.add(i);
  expect(flyLine(stripped, 222, firstWave())).toEqual(FIRST_WAVE);
  expect(stripped.player.pearls).toBe(0);
});

it('still passes at least six rings four ticks either side of the first pullout', () => {
  for (const tick of [78, 86]) {
    const passed = flyLine(approach(415, 14), 225, firstWave(tick));
    expect(passed, `pullout at ${tick}`).toEqual(FIRST_WAVE.filter((col) => passed.includes(col)));
    expect(passed.length, `pullout at ${tick}: ${passed}`).toBeGreaterThanOrEqual(6);
  }
});

it('recovers at the very next ring after pulling up too early by releasing glide sooner', () => {
  expect(flyLine(approach(415, 14), 225, firstWave(76, 114))).toEqual([424, 430, 442, 448, 454, 460, 466]);
});

it('links every Sunbreak ring from the first glide through the dive, spring and final descent', () => {
  const race = approach(415, 14);
  const changes: Change[] = [...firstWave(), [221, RIGHT], [227, GLIDE], [310, DIVE], [348, GLIDE]];
  // Pull out under the second wave, then climb at a steady cadence.
  for (let flap = 385; flap <= 533; flap += 37) changes.push([flap - 5, RIGHT], [flap, GLIDE]);
  const passed = flyLine(race, 1260, [
    ...changes,
    [599, RIGHT],
    [635, GLIDE],
    [700, RIGHT], // drop onto the spring
    [793, GLIDE],
    [825, RIGHT],
    [830, GLIDE],
    [1011, RIGHT],
    [1017, GLIDE],
    [1051, RIGHT],
    [1056, GLIDE],
    [1075, RIGHT],
    [1082, GLIDE],
    [1116, RIGHT],
    [1152, GLIDE],
    [1165, RIGHT],
    [1210, GLIDE],
  ]);
  const dive = [485, 491, 497, 503, 509, 515, 521, 527, 533, 539, 545, 551, 557];
  const spring = [563, 569, 575, 581, 587, 593, 607, 613, 619, 625, 631];
  const descent = [657, 663, 669, 675, 681, 687, 693, 699, 705, 711, 717, 723];
  expect(passed).toEqual([...FIRST_WAVE, ...dive, ...spring, ...descent]);
  expect(ticksOfRacer(race.log, 'racer.bounced')).toHaveLength(1);
});

it('leaves the upper cannon through all six rings without spending the flap tapped on entry', () => {
  const race = approach(1238, 6);
  expect(
    flyLine(race, 84, [
      [0, GLIDE],
      [1, RIGHT],
      [8, GLIDE],
    ]),
  ).toEqual([1247, 1257, 1263, 1269, 1275, 1281]);
  expect(ticksOfRacer(race.log, 'racer.flapped')).toEqual([1]);
  expect(centreOf(race.player).x).toBeGreaterThan(1290 * TILE);
});

it(
  'flies through the lower opening after a rival breaks only the bottom of the mooring deck puff wall',
  () => {
    const run = race(BOT_PROFILES.expert, 'rudy', 145, 'hard', 'thunderhead-pass');
    expect(run.finish.player).not.toBeNull();
    expect(run.longestStall.player).toBeLessThan(600);
  },
  racesTimeoutMs(1),
);
