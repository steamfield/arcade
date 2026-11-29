import { expect, test } from '@arcade/testing/playwright';

test('starts on WebGL and shows the staged board', async ({ game }) => {
  await game.open({ query: { stage: 'kit' } });
  expect(await game.renderer()).toBe('webgl');
  expect(await game.summary()).toMatchObject({ scene: 'play', status: 'playing' });
});
