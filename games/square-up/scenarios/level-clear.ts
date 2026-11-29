import { expect } from '@playwright/test';
import { hold, scenario, TUTORIAL_SEEN_SAVE, tap, wait } from './kit.ts';

export default scenario({
  description: 'dropping a pink pair beside the last triangle clears the level, and confirm starts the next one',
  start: { scene: 'play', save: TUTORIAL_SEEN_SAVE, query: { setup: 'oneTriangle' } },
  // The drop, the clear and the 40-tick burst fit well inside 160 ticks; then confirm on the panel.
  input: [hold('down', 40), wait(120), tap('confirm'), wait(2)],
  expect({ summary, events }) {
    expect(summary).toMatchObject({ scene: 'play', panel: null, status: 'playing', level: 2 });
    expect(summary).toMatchObject({ seats: [{ score: 100, phase: 'falling' }] });
    expect(events.filter((e) => e.type === 'playfield.cleared')).toHaveLength(1);
    // The boot and the save fixture's restart each start level 1 before the scenario's input.
    expect(events.filter((e) => e.type === 'level.started').map((e) => e.level)).toEqual([1, 1, 2]);
  },
});
