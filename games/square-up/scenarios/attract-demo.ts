import { expect } from '@playwright/test';
import { scenario, TUTORIAL_SEEN_SAVE, wait } from './kit.ts';

/** The landing page's footage (package.json `arcade.attract`): the cpu on both boards at Fly. */
export default scenario({
  description: 'with ?mode=demo the cpu plays both boards of a versus match at Fly and both clear triangles',
  start: {
    scene: 'play',
    save: {
      ...TUTORIAL_SEEN_SAVE,
      data: { ...TUTORIAL_SEEN_SAVE.data, settings: { ...TUTORIAL_SEEN_SAVE.data.settings, difficulty: 'fly' } },
    },
    query: { mode: 'demo', skill: '5' },
  },
  slow: true,
  input: [wait(2300)],
  expect({ summary, events }) {
    expect(summary).toMatchObject({ scene: 'play', mode: 'cpu' });
    const cleared = (seat: number) => events.filter((e) => e.type === 'line.cleared' && e.seat === seat).length;
    expect(cleared(0)).toBeGreaterThan(0);
    expect(cleared(1)).toBeGreaterThan(0);
  },
});
