import { expect } from '@playwright/test';
import { CHILL_CLASSIC_SAVE, scenario, tap, wait } from './kit.ts';

export default scenario({
  description: 'changing the pace on the settings menu saves it at once',
  start: { save: CHILL_CLASSIC_SAVE },
  // Up from solo wraps to settings, the title's last item.
  input: [tap('up'), wait(1), tap('confirm'), wait(1), tap('right'), wait(2)],
  expect({ summary, state, events }) {
    expect(summary).toMatchObject({ scene: 'menu', panel: 'settings', selected: 'pace' });
    expect(state).toMatchObject({ save: { settings: { pace: 'modern' } } });
    expect(events.filter((e) => e.type === 'save.written')).toHaveLength(1);
  },
});
