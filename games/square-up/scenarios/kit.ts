/**
 * The typed scenario kit and the presets scenarios and smoke tests share, so a change to the save
 * shape or the opening input updates them in one place.
 */
import { scenarioKit } from '@arcade/testing';
import type { Action } from '../src/engine/input.ts';
import { NEW_GAME, SAVE_VERSION, type SaveData } from '../src/logic/save.ts';

/** Scenario builders typed against the game's actions, so a misspelt action fails typecheck. */
export const { scenario, hold, tap, wait } = scenarioKit<Action>();

/** A first-time player's save pinned to Chill at Classic pace, as the store's save envelope. */
export const CHILL_CLASSIC_SAVE = {
  version: SAVE_VERSION,
  savedAt: '2026-11-29T00:00:00.000Z',
  data: { ...NEW_GAME, settings: { ...NEW_GAME.settings, difficulty: 'chill', pace: 'classic' } } satisfies SaveData,
};
