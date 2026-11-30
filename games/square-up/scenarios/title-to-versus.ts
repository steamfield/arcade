import { expect } from '@playwright/test';
import { scenario, TUTORIAL_SEEN_SAVE, tap, wait } from './kit.ts';

export default scenario({
  description: 'versus cpu from the title, then start on its setup, puts two boards in play',
  start: { save: TUTORIAL_SEEN_SAVE },
  // Down to versus cpu and confirm; on the setup, down past level, skill and even it out to start.
  input: [
    tap('down'),
    wait(1),
    tap('confirm'),
    wait(1),
    tap('down'),
    wait(1),
    tap('down'),
    wait(1),
    tap('down'),
    wait(1),
    tap('confirm'),
    wait(5),
  ],
  expect({ summary, events }) {
    expect(summary).toMatchObject({ scene: 'play', panel: null, mode: 'cpu', status: 'playing', wins: [0, 0] });
    expect(summary).toMatchObject({
      seats: [
        { name: 'you', phase: 'falling' },
        { name: 'cpu', phase: 'falling' },
      ],
    });
    expect(events.filter((e) => e.type === 'scene.started').map((e) => e.scene)).toEqual(['menu', 'play']);
  },
});
