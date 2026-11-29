import { expect } from '@playwright/test';
import { hold, scenario, TUTORIAL_SEEN_SAVE, wait } from './kit.ts';

export default scenario({
  description:
    'topping out on a near-full board shows game over after the grey-out and saves the result, with no new best for a score of zero',
  start: { scene: 'play', save: TUTORIAL_SEEN_SAVE, query: { setup: 'nearFull' } },
  // The first pair locks on the spawn row, the next has no room, then the 60-tick grey-out.
  input: [hold('down', 12), wait(80)],
  expect({ summary, state, events }) {
    expect(summary).toMatchObject({ scene: 'play', panel: 'gameOver', selected: 'retry', status: 'over' });
    expect((state as { panel?: { note?: string } }).panel?.note).toBeUndefined();
    expect(state).toMatchObject({
      save: { solo: { best: { chill: { score: 0, level: 1 } } } },
    });
    expect(events.filter((e) => e.type === 'playfield.toppedOut')).toHaveLength(1);
    expect(events.filter((e) => e.type === 'save.written')).toHaveLength(1);
  },
});
