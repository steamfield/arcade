import { describe, expect, it } from 'vitest';
import type { RunResult } from '../logic/best.ts';
import { DIFFICULTY_IDS } from '../logic/difficulty.ts';
import { NEW_GAME, type Settings } from '../logic/save.ts';
import {
  activate,
  difficultyPanel,
  gameOverPanel,
  levelClearPanel,
  moveCursor,
  type Panel,
  pausePanel,
  settingsPanel,
  titlePanel,
  tutorialPanel,
} from './panels.ts';

const SETTINGS: Settings = NEW_GAME.settings;

const RESULT: RunResult = {
  difficulty: 'fly',
  level: 9,
  score: 12_400,
  triangles: 32,
  bestChain: 4,
  ticks: 368 * 60,
};

const ids = (panel: Panel) => panel.items.map((item) => item.id);

/** Activates the settings row with this id in the given direction. */
function cycle(id: string, direction: -1 | 1, settings: Settings = SETTINGS) {
  const panel = settingsPanel(settings);
  const cursor = ids(panel).indexOf(id);
  return activate({ ...panel, cursor }, settings, direction);
}

describe('panel contents', () => {
  it('lists the items of every panel in order', () => {
    expect(ids(titlePanel())).toEqual(['solo', 'settings']);
    expect(ids(difficultyPanel(NEW_GAME))).toEqual([...DIFFICULTY_IDS]);
    expect(ids(settingsPanel(SETTINGS))).toEqual([
      'pace',
      'ghost',
      'track',
      'sound',
      'reducedMotion',
      'highContrast',
      'tutorial',
      'back',
    ]);
    expect(ids(pausePanel())).toEqual(['resume', 'retry', 'quit']);
    expect(ids(levelClearPanel(RESULT))).toEqual(['next']);
    expect(ids(gameOverPanel(RESULT, null, false))).toEqual(['retry', 'difficulty', 'title']);
  });

  it('shows the settings values in words', () => {
    const panel = settingsPanel({ ...SETTINGS, pace: 'modern', track: 'off', ghost: false, sound: true });
    const values = Object.fromEntries(panel.items.map((item) => [item.id, item.value]));
    expect(values).toMatchObject({
      pace: 'modern',
      ghost: 'off',
      track: 'off',
      sound: 'on',
      reducedMotion: 'off',
      highContrast: 'off',
    });
    expect(settingsPanel(SETTINGS).items.find((item) => item.id === 'track')?.value).toBe('track a');
  });

  it('shows each difficulty with its level and speed, a best only where one is saved, and the cursor on the saved pick', () => {
    const save = {
      settings: { ...SETTINGS, difficulty: 'fly' as const },
      solo: { best: { chill: { score: 4200, level: 3 }, fly: { score: 12_450, level: 9 } } },
    };
    const panel = difficultyPanel(save);
    expect(panel.items.map((item) => [item.id, item.value, item.hint])).toEqual([
      ['chill', 'level 1, low', 'best 4,200'],
      ['fresh', 'level 4, low', undefined],
      ['fly', 'level 7, medium', 'best 12,450'],
      ['rad', 'level 10, medium', undefined],
      ['wicked', 'level 14, high', undefined],
      ['gnarly', 'level 18, high', undefined],
    ]);
    expect(panel.cursor).toBe(2);
  });

  it('shows the run on the level-clear panel', () => {
    const panel = levelClearPanel({ ...RESULT, level: 7, ticks: 161 * 60 });
    expect(panel.title).toBe('level 7 clear');
    expect(panel.stats).toEqual([
      { label: 'triangles', value: '32' },
      { label: 'best chain', value: 'x4' },
      { label: 'time', value: '2:41' },
    ]);
  });

  it('says "new best" on game over only when isBest', () => {
    expect(gameOverPanel(RESULT, { score: 12_400, level: 9 }, true).note).toBe('new best');
    expect(gameOverPanel(RESULT, { score: 20_000, level: 9 }, false).note).toBeUndefined();
  });

  it('shows the score, level, chain and time on game over, plus the saved best when the run did not beat it', () => {
    expect(gameOverPanel(RESULT, { score: 12_400, level: 9 }, true).stats).toEqual([
      { label: 'score', value: '12,400' },
      { label: 'level', value: '9' },
      { label: 'best chain', value: 'x4' },
      { label: 'time', value: '6:08' },
    ]);
    expect(gameOverPanel(RESULT, { score: 20_000, level: 9 }, false).stats).toContainEqual({
      label: 'best',
      value: '20,000',
    });
  });

  it('uses the tutorial prompt as the title with a skip item', () => {
    const panel = tutorialPanel({ id: 'move', prompt: 'move with the arrows' });
    expect(panel.id).toBe('tutorial');
    expect(panel.title).toBe('move with the arrows');
    expect(ids(panel)).toEqual(['skip']);
  });
});

describe('moveCursor', () => {
  it('wraps in both directions and leaves the input alone', () => {
    const panel = pausePanel();
    expect(moveCursor(panel, -1).cursor).toBe(2);
    expect(moveCursor({ ...panel, cursor: 2 }, 1).cursor).toBe(0);
    expect(moveCursor(panel, 1).cursor).toBe(1);
    expect(panel.cursor).toBe(0);
  });
});

describe('activate', () => {
  const confirmOn = (panel: Panel, id: string) => activate({ ...panel, cursor: ids(panel).indexOf(id) }, SETTINGS, 0);

  it('maps each title item to its action', () => {
    expect(confirmOn(titlePanel(), 'solo')).toEqual({ type: 'open', panel: 'difficulty' });
    expect(confirmOn(titlePanel(), 'settings')).toEqual({ type: 'open', panel: 'settings' });
  });

  it('plays the confirmed difficulty', () => {
    for (const id of DIFFICULTY_IDS) {
      expect(confirmOn(difficultyPanel(NEW_GAME), id)).toEqual({ type: 'play', difficulty: id });
    }
  });

  it('maps the overlay items to their actions', () => {
    expect(confirmOn(pausePanel(), 'resume')).toEqual({ type: 'resume' });
    expect(confirmOn(pausePanel(), 'retry')).toEqual({ type: 'retry' });
    expect(confirmOn(pausePanel(), 'quit')).toEqual({ type: 'quit' });
    expect(confirmOn(levelClearPanel(RESULT), 'next')).toEqual({ type: 'next' });
    const over = gameOverPanel(RESULT, null, false);
    expect(confirmOn(over, 'retry')).toEqual({ type: 'retry' });
    expect(confirmOn(over, 'difficulty')).toEqual({ type: 'open', panel: 'difficulty' });
    expect(confirmOn(over, 'title')).toEqual({ type: 'open', panel: 'title' });
  });

  it('maps tutorial and settings-screen buttons', () => {
    const settings = settingsPanel(SETTINGS);
    expect(confirmOn(settings, 'tutorial')).toEqual({ type: 'tutorial' });
    expect(confirmOn(settings, 'back')).toEqual({ type: 'open', panel: 'title' });
    expect(confirmOn(tutorialPanel({ id: 'move', prompt: 'x' }), 'skip')).toEqual({ type: 'next' });
  });

  it('cycles pace both ways', () => {
    expect(cycle('pace', 1)).toEqual({ type: 'settings', settings: { ...SETTINGS, pace: 'modern' } });
    expect(cycle('pace', -1)).toEqual({ type: 'settings', settings: { ...SETTINGS, pace: 'modern' } });
  });

  it('cycles music a, b, off and back', () => {
    const track = (value: Settings['track'], direction: -1 | 1) =>
      cycle('track', direction, { ...SETTINGS, track: value });
    expect(track('a', 1)).toEqual({ type: 'settings', settings: { ...SETTINGS, track: 'b' } });
    expect(track('b', 1)).toEqual({ type: 'settings', settings: { ...SETTINGS, track: 'off' } });
    expect(track('off', 1)).toEqual({ type: 'settings', settings: { ...SETTINGS, track: 'a' } });
    expect(track('a', -1)).toEqual({ type: 'settings', settings: { ...SETTINGS, track: 'off' } });
  });

  it('flips each toggle and changes nothing else', () => {
    for (const key of ['ghost', 'sound', 'reducedMotion', 'highContrast'] as const) {
      expect(cycle(key, 1)).toEqual({ type: 'settings', settings: { ...SETTINGS, [key]: !SETTINGS[key] } });
      expect(cycle(key, -1)).toEqual({ type: 'settings', settings: { ...SETTINGS, [key]: !SETTINGS[key] } });
    }
  });

  it('confirm on a settings value advances it', () => {
    const panel = settingsPanel(SETTINGS);
    expect(activate(panel, SETTINGS, 0)).toEqual({ type: 'settings', settings: { ...SETTINGS, pace: 'modern' } });
  });

  it('ignores left and right on rows without a value', () => {
    expect(activate(pausePanel(), SETTINGS, 1)).toEqual({ type: 'none' });
    expect(cycle('back', 1)).toEqual({ type: 'none' });
    expect(activate(difficultyPanel(NEW_GAME), SETTINGS, -1)).toEqual({ type: 'none' });
  });

  it('does not mutate the settings it is given', () => {
    const settings = structuredClone(SETTINGS);
    cycle('pace', 1, settings);
    expect(settings).toEqual(SETTINGS);
  });
});
