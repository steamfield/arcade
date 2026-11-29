import { expect, test } from '@arcade/testing/playwright';
import { hold, TITLE_TO_PLAY, TUTORIAL_SEEN_SAVE, tap, wait } from '../scenarios/kit.ts';

/**
 * Seat 1's `hashPlayfield` after `SCRIPTED_RUN` from `?scene=play` with seed 1 and no save (Chill,
 * Classic). Every browser project must compute this same number, so a change that makes logic
 * depend on the engine or the browser fails here. `src/engine/runtime.test.ts` pins the same run;
 * change both only together with a deliberate change to the rules or the run's seeding.
 */
const SCRIPTED_RUN_HASH = 2649878372;

/** 300 ticks: slide left, drop, turn, slide right, drop, then let the board play on. */
const SCRIPTED_RUN = [
  hold('left', 20),
  hold('down', 40),
  tap('rotateCw'),
  wait(1),
  hold('right', 30),
  hold('down', 60),
  wait(148),
];

test('starts on WebGL and shows the staged board', async ({ game }) => {
  await game.open({ query: { stage: 'kit' } });
  expect(await game.renderer()).toBe('webgl');
  expect(await game.summary()).toMatchObject({ scene: 'play', status: 'playing' });
});

test('boots to the title and walks into a run', async ({ game }) => {
  await game.open();
  expect(await game.summary()).toMatchObject({ scene: 'menu', panel: 'title', selected: 'solo' });
  await game.loadState(TUTORIAL_SEEN_SAVE);
  await game.play(TITLE_TO_PLAY);
  expect(await game.summary()).toMatchObject({ scene: 'play', panel: null, status: 'playing', level: 1 });
});

test('the same input reaches the same board hash on every browser', async ({ game }) => {
  await game.open({ scene: 'play' });
  await game.play(SCRIPTED_RUN);
  expect(await game.state()).toMatchObject({ match: { tick: 300, seats: [{ hash: SCRIPTED_RUN_HASH }] } });
});

test('the turn buttons walk from the title into a run on a phone @touch', async ({ game }) => {
  await game.open();
  await game.loadState(TUTORIAL_SEEN_SAVE);
  await game.touch('rotateCw', 1);
  await game.advance(1);
  await game.touch('rotateCw', 1);
  await game.advance(5);
  expect(await game.summary()).toMatchObject({ scene: 'play', panel: null, status: 'playing' });
});
