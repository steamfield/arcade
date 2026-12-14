import { expect } from '@playwright/test';
import { HARD_SAVE, hold, scenario, TITLE_TO_RACE, wait } from './kit.ts';

/** The burst timing below is Easy's swim speed, and on Easy the shark never winds up on the player, so pin it. */
const EASY_SAVE = {
  ...HARD_SAVE,
  data: { ...HARD_SAVE.data, settings: { ...HARD_SAVE.data.settings, difficulty: 'easy' } },
};

/* Launch into the crab with the staged Jet Fins before it reaches the wall. */
export default scenario({
  description: 'a Jet Fins burst into the crab bonks it once, beats it and bursts a pearl out of it',
  start: { save: EASY_SAVE, seed: 1, query: { stage: 'enemies' } },
  input: [...TITLE_TO_RACE, wait(180), hold('right', 22), hold(['right', 'fire'], 1), hold('right', 30)],
  expect({ events }) {
    expect(events.filter((e) => e.type === 'racer.kicked' && e.id === 'player')).toEqual([]);
    expect(events.filter((e) => e.type === 'item.used' && e.id === 'player')).toMatchObject([{ kind: 'jetFin' }]);
    expect(events.filter((e) => e.type === 'enemy.defeated')).toMatchObject([{ kind: 'crab', by: 'player' }]);
    expect(events.filter((e) => e.type === 'pearls.burst')).toMatchObject([{ count: 1 }]);
    expect(events.filter((e) => e.type === 'racer.hit' && e.id === 'player')).toEqual([]);
  },
});
