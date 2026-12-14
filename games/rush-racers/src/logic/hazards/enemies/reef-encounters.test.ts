/** Swims through the actual Shallows approaches, including the vent and the high current. */
import { EventLog, TICK_DT } from '@arcade/core';
import { expect, it } from 'vitest';
import { COURSES } from '../../courses/index.ts';
import type { GameEvent } from '../../events.ts';
import { effectiveTuning } from '../../media/index.ts';
import { centreOf, playerOf } from '../../racers.ts';
import { eventsIn, giveItems, hold, placeAt, placeOnTile, racerOf, step } from '../../test-world.ts';
import { type Difficulty, type EnemyMode, TILE } from '../../types.ts';
import { createWorld } from '../../world.ts';
import { enemyAt } from './test-arena.ts';

function approach(col: number, row: number, home: number, speed = 100, difficulty: Difficulty = 'normal') {
  const log = new EventLog<GameEvent>(5000);
  const world = createWorld(COURSES['sunlit-shallows'], log, { seed: 1, difficulty });
  world.race.phase = 'racing';
  world.race.raceTick = 100; // The vent at 388 is quiet for the ridge approach.
  const player = playerOf(world);
  placeOnTile(player, col, row);
  // Hold the same cruise across course tuning changes, including drag on the acceleration tick.
  const { force, drag } = effectiveTuning(world);
  player.profile = { ...player.profile, forceMul: (speed * drag) / (force * (1 - drag * TICK_DT)) };
  player.body.vx = speed;
  const index = world.enemies.findIndex((enemy) => enemy.home.x === home);
  const enemy = enemyAt(world, index);
  const swim = (ticks = 1, y = 0, use = false) => step(world, log, ticks, hold({ x: 1, y }, { use }));
  const hits = () => eventsIn(log, 'racer.hit').filter((event) => event.type === 'racer.hit' && event.id === 'player');
  const warnings = () =>
    log
      .all()
      .filter((event) => event.type === 'enemy.telegraphed' && event.index === index)
      .map((event) => event.tick);
  function until(mode: EnemyMode) {
    for (let tick = 0; tick < 240 && enemy.mode !== mode; tick++) swim();
    expect(enemy.mode).toBe(mode);
  }
  return { world, log, player, enemy, index, swim, hits, warnings, until };
}

const EELS = [
  { start: 185, row: 5, home: 209, dodge: 1 },
  { start: 385, row: 10, home: 396, dodge: -1 },
];
const SHARKS = [
  { start: 217, row: 6, home: 228, dodge: 1 },
  { start: 404, row: 10, home: 408, dodge: 1 },
];

it.each(EELS)(
  'the hole at $home waits, warns for 36 ticks and strikes once across the fast line',
  ({ start, row, home }) => {
    const { world, enemy, swim, hits, warnings, until } = approach(start, row, home);
    until('windup');
    const warned = world.tick;
    expect(warned).toBeGreaterThan(1);
    swim(35);
    expect([enemy.mode, hits()]).toEqual(['windup', []]);
    swim(13);
    expect(enemy.mode).toBe('lunge');
    expect(enemy.at.y).toBe((row + 0.5) * TILE);
    swim(12);
    expect(enemy.mode).toBe('hidden');
    expect(hits()).toEqual([{ type: 'racer.hit', cause: 'eel', id: 'player', by: null }]);
    swim(150);
    expect(warnings()).toEqual([warned]);
  },
);

it('skips a late arrival and stays hidden through a whole cycle', () => {
  const { world, log, warnings, hits, enemy } = approach(395, 10, 396);
  step(world, log, 160);
  expect([warnings(), hits(), enemy.mode]).toEqual([[], [], 'hidden']);
});

it.each(SHARKS)(
  'the shark at $home gives a full warning, then catches a straight swimmer in its charge',
  ({ start, row, home }) => {
    const { world, log, enemy, index, swim, hits, warnings, until, player } = approach(start, row, home, 120);
    until('windup');
    const warned = world.tick;
    swim(29);
    expect([enemy.mode, hits()]).toEqual(['windup', []]);
    swim();
    expect(eventsIn(log, 'enemy.charged')).toEqual([{ type: 'enemy.charged', index, kind: 'shark', target: 'player' }]);
    expect(warnings()).toEqual([warned]);
    if (home === 408) expect(centreOf(player).x - enemy.at.x).toBeGreaterThanOrEqual(2 * TILE);
    for (let tick = 0; tick < 48 && !hits().length; tick++) swim();
    expect([enemy.mode, hits()]).toEqual(['charge', [{ type: 'racer.hit', cause: 'shark', id: 'player', by: null }]]);
  },
);

it.each([...EELS, ...SHARKS])(
  'at $home a turn evades the strike, a Puffer bonks the enemy and Jet Fins gain time',
  ({ start, row, home, dodge }) => {
    const turn = approach(start, row, home);
    turn.until('windup');
    turn.swim(8);
    turn.swim(30, dodge);
    turn.swim(55);
    expect(turn.hits()).toEqual([]);
    expect(centreOf(turn.player).x).toBeGreaterThan((home + 1) * TILE);
    const defend = approach(start, row, home);
    giveItems(defend.player, ['puffer']);
    defend.until('windup');
    defend.swim(18);
    defend.swim(1, 0, true);
    defend.swim(74);
    expect(defend.hits()).toEqual([]);
    expect(eventsIn(defend.log, 'enemy.bonked')).toEqual([
      {
        type: 'enemy.bonked',
        kind: defend.enemy.kind,
        index: defend.index,
        by: 'player',
        hpLeft: defend.enemy.kind === 'eel' ? 0 : 1,
        how: 'dash',
      },
    ]);
    expect(centreOf(defend.player).x).toBeGreaterThan((home + 1) * TILE);
    const burst = approach(start, row, home);
    giveItems(burst.player, ['jetFin']);
    burst.until('windup');
    burst.swim(30);
    burst.swim(1, 0, true);
    burst.swim(62);
    expect(burst.hits()).toEqual([]);
    expect(centreOf(burst.player).x).toBeGreaterThan(centreOf(turn.player).x);
  },
);

it('commits before the swimmer crosses, then lets them cut back through the resting shark', () => {
  const { enemy, player, swim, hits, until } = approach(404, 10, 408, 120);
  until('charge');
  swim(10);
  const straight = { ...enemy.vel };
  swim(13, 1);
  expect(enemy.vel).toEqual(straight);
  swim(15, 1);
  until('recover');
  expect(hits()).toEqual([]);
  placeAt(player, enemy.at);
  swim();
  expect([enemy.mode, hits()]).toEqual(['recover', []]);
});

it('on Easy lets a human pass and shows a rival pursuit instead', () => {
  const { world, log, swim, hits, index } = approach(404, 10, 408, 100, 'easy');
  const tess = racerOf(world, 'tess');
  placeOnTile(tess, 402, 11);
  tess.body.vx = 90;
  swim(210);
  expect(eventsIn(log, 'enemy.charged')).toEqual([{ type: 'enemy.charged', kind: 'shark', target: 'tess', index }]);
  expect(hits()).toEqual([]);
});

it('gives Easy swimmers an extra 12 ticks to leave the eel lane', () => {
  const { enemy, swim, until, hits } = approach(198, 5, 209, 90, 'easy');
  until('windup');
  swim(17);
  swim(30, 1);
  expect(enemy.mode).toBe('windup');
  swim();
  expect(enemy.mode).toBe('lunge');
  swim(24);
  expect([hits(), enemy.mode]).toEqual([[], 'hidden']);
});

it.each([
  { phase: 'quiet', offset: 150 },
  { phase: 'warning', offset: 10 },
  { phase: 'erupting', offset: 55 },
])('leaves a steering or breach exit when the vent at 402 is $phase', ({ offset, phase }) => {
  const { world, log, enemy, player, swim, hits } = approach(401, 10, 408);
  const vent = world.level.vents.find((v) => v.col === 402);
  if (!vent) throw new Error('The surface approach needs a vent at column 402');
  // The centre enters the vent after five ticks at 100 px/s.
  world.race.raceTick = vent.periodTicks - vent.offsetTicks + offset - 5;
  let dive = false;
  for (let tick = 0; tick < 160; tick++) {
    if (enemy.mode === 'windup') dive = true;
    swim(1, dive && centreOf(player).y < 12 * TILE ? 1 : 0);
  }
  const breaches = eventsIn(log, 'racer.breached').filter((e) => e.type === 'racer.breached' && e.id === 'player');
  expect(breaches).toEqual(phase === 'erupting' ? [{ type: 'racer.breached', id: 'player' }] : []);
  expect(dive || breaches.length > 0).toBe(true);
  expect(hits()).toEqual([]);
  expect(centreOf(player).x).toBeGreaterThan(415 * TILE);
});

it('loses a breaching target during the chase without switching to a trailing racer', () => {
  const { world, enemy, log, swim, until, hits, index } = approach(404, 9, 408, 120);
  until('charge');
  const tess = racerOf(world, 'tess');
  placeOnTile(tess, 408, 10);
  swim(20, -1);
  expect(eventsIn(log, 'enemy.charged', 'racer.breached')).toEqual([
    { type: 'enemy.charged', index, kind: 'shark', target: 'player' },
    { type: 'racer.breached', id: 'player' },
  ]);
  expect([enemy.mode, enemy.target, hits()]).toEqual(['recover', null, []]);
});
