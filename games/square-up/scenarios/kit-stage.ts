import { expect } from '@playwright/test';
import { scenario, wait } from './kit.ts';

export default scenario({
  description: 'the kit capture stage shows a frozen mid-level board that ticks do not change',
  start: { query: { stage: 'kit' } },
  input: [wait(30)],
  expect({ summary, state }) {
    expect(summary).toMatchObject({ scene: 'play', status: 'playing', seats: [{ phase: 'falling', pieces: 12 }] });
    expect(state).toMatchObject({ stage: 'kit', match: { tick: 0 } });
  },
});
