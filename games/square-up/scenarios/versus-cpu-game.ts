import { expect } from '@playwright/test';
import { hold, scenario, TUTORIAL_SEEN_SAVE, tap, wait } from './kit.ts';

export default scenario({
  description:
    'against the cpu, dropping the pink pair on the one-triangle board wins game one, and confirm starts game two',
  start: { scene: 'play', save: TUTORIAL_SEEN_SAVE, query: { mode: 'cpu', setup: 'oneTriangle' } },
  // The drop and clear take about 55 ticks and the result panel follows 60 later; then confirm.
  input: [hold('down', 40), wait(120), tap('confirm'), wait(2)],
  expect({ summary, state, events }) {
    expect(summary).toMatchObject({ scene: 'play', panel: null, mode: 'cpu', status: 'playing', wins: [1, 0] });
    expect(summary).toMatchObject({ seats: [{ name: 'you' }, { name: 'cpu' }] });
    expect(state).toMatchObject({ match: { game: 1 } });
    expect(events.filter((e) => e.type === 'game.ended').map((e) => e.winner)).toEqual([0]);
  },
});
