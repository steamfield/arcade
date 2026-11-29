import { expect } from '@playwright/test';
import { scenario, TITLE_TO_PLAY, TUTORIAL_SEEN_SAVE } from './kit.ts';

export default scenario({
  description: 'solo from the title, then Chill on the difficulty pick, starts a run with a pair falling',
  start: { save: TUTORIAL_SEEN_SAVE },
  input: TITLE_TO_PLAY,
  expect({ summary, events }) {
    expect(summary).toMatchObject({ scene: 'play', panel: null, status: 'playing', level: 1 });
    expect(summary).toMatchObject({ seats: [{ phase: 'falling', pieces: 1 }] });
    expect(events.filter((e) => e.type === 'scene.started').map((e) => e.scene)).toEqual(['menu', 'play']);
  },
});
