import { expect } from '@playwright/test';
import { scenario, TUTORIAL_SEEN_SAVE, tap, wait } from './kit.ts';

export default scenario({
  description: 'pausing a run stops its ticks until the pause key resumes it',
  start: { scene: 'play', save: TUTORIAL_SEEN_SAVE },
  // 30 ticks of play, 61 paused (the pause tick and 60 more), the resume tick, then 10 of play.
  input: [wait(30), tap('pause'), wait(60), tap('pause'), wait(10)],
  expect({ summary, state, events }) {
    expect(summary).toMatchObject({ scene: 'play', panel: null, status: 'playing' });
    expect(state).toMatchObject({ match: { tick: 40 } });
    expect(events.map((e) => e.type)).not.toContain('piece.locked');
  },
});
