import { EventLog } from '@arcade/core';
import { expect, it } from 'vitest';
import { DEFAULT_COURSE } from '../../logic/courses/index.ts';
import type { GameEvent } from '../../logic/events.ts';
import { playerOf } from '../../logic/racers.ts';
import { giveItems, placeOnTile } from '../../logic/test-world.ts';
import type { RacerId } from '../../logic/types.ts';
import { createWorld } from '../../logic/world.ts';
import type { RuntimeEvent } from '../runtime.ts';
import { highlight } from './highlight.ts';
import { hintConfig, newHintMemory, updateHints } from './hints.ts';
import { itemAction } from './item-action.ts';
import { promptText } from './threat-hud.ts';

function race() {
  const world = createWorld(DEFAULT_COURSE, new EventLog<GameEvent>(), { seed: 1 });
  world.race.phase = 'racing';
  return { world, racer: playerOf(world) };
}

it('keeps the screen clear until a shake actually works, including for returning players', () => {
  const { world, racer } = race();
  racer.status.stunned = 2;
  racer.status.latched = 70;
  expect(promptText(world, true)).toEqual({ headline: '', hint: '' });
  racer.status.stunned = 0;
  expect(promptText(world, true)).toEqual({ headline: 'SHAKE!', hint: 'PRESS B' });
  expect(promptText(world, false)).toEqual({ headline: 'SHAKE!', hint: 'PRESS X' });
});
it('does not urge a child to give up a shield', () => {
  const { world, racer } = race();
  giveItems(racer, ['bubbleShield']);
  const config = hintConfig(0, 'easy'),
    memory = newHintMemory();
  const first = updateHints(memory, world, config);
  world.tick += 500;
  const later = updateHints(memory, world, config);
  expect([first.pressFire, later.pressFire, later.pulseItems]).toEqual([false, false, false]);
});

it('previews the same lane as firing and reports a blocked stick direction', () => {
  const { world, racer } = race();
  placeOnTile(racer, 3, 1);
  giveItems(racer, ['riptide']);
  expect([itemAction(world, racer, { x: 1, y: 0 }), itemAction(world, racer, { x: 0, y: -1 })]).toEqual([
    'LANE',
    'BLOCK',
  ]);
});

it('reports only the local driver’s strongest ring line since GO, including a missed group', () => {
  const log = new EventLog<RuntimeEvent>();
  const ring = (tick: number, id: RacerId = 'player') => {
    log.tick = tick;
    log.emit({ type: 'ring.passed', id, ring: tick });
  };
  ring(1);
  ring(2);
  ring(3);
  ring(4);
  log.emit({ type: 'race.started' });
  ring(10);
  ring(41);
  ring(76);
  ring(96, 'bo');
  ring(200);
  expect(highlight(log.all(), 'player')).toBe('3 RING STREAK');
  expect(highlight(log.all(), 'tess')).toBe('');
});

it('only suggests firing a lane when there is room in the direction held', () => {
  const { world, racer } = race();
  placeOnTile(racer, 3, 1);
  giveItems(racer, ['riptide']);
  const memory = newHintMemory();
  const config = hintConfig(0, 'easy');
  const blocked = updateHints(memory, world, config, { x: 0, y: -1 });
  const open = updateHints(memory, world, config, { x: 1, y: 0 });
  expect([blocked.pressFire, open.pressFire]).toEqual([false, true]);
});
