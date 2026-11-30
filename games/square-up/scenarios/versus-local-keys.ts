import { expect } from '@playwright/test';
import { scenario, TUTORIAL_SEEN_SAVE, tap, wait } from './kit.ts';

export default scenario({
  description: "on one keyboard, the W A S D set moves seat 0's pair and leaves seat 1's where it spawned",
  start: { scene: 'play', save: TUTORIAL_SEEN_SAVE, query: { mode: 'local' } },
  input: [tap('altLeft'), wait(1), tap('altLeft'), wait(2)],
  expect({ summary, state }) {
    expect(summary).toMatchObject({ mode: 'local', seats: [{ name: 'player 1' }, { name: 'player 2' }] });
    expect(state).toMatchObject({
      match: { seats: [{ active: { placement: { col: 1 } } }, { active: { placement: { col: 3 } } }] },
    });
  },
});
