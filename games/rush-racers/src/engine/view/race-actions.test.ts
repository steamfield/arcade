import { EventLog } from '@arcade/core';
import { expect, it } from 'vitest';
import { DEFAULT_COURSE } from '../../logic/courses/index.ts';
import type { GameEvent } from '../../logic/events.ts';
import { playerOf } from '../../logic/racers.ts';
import { giveItems } from '../../logic/test-world.ts';
import { createWorld } from '../../logic/world.ts';
import { hintConfig, newHintMemory, updateHints } from './hints.ts';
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
