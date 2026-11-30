/**
 * Reads the input actions for one tick: a seat's intent while a pair is in play, from one key set
 * or either, and the keys a menu listens to. This is the only flow file that touches `input`; the
 * rest take what it returns.
 */
import type { Intent } from '../../logic/types.ts';
import { type Action, input } from '../input.ts';
import type { AxisStep } from './key-repeat.ts';

/** Which keys steer a seat: the main set (arrows and touch), the alt set (W A S D), or either. */
export type KeySet = 'main' | 'alt' | 'any';

/** What a menu reads on one tick. */
export interface MenuKeys {
  /** Up is -1 and down is 1, held. */
  vertical: AxisStep;
  /** Left is -1 and right is 1, held. */
  horizontal: AxisStep;
  /** Confirm (Enter or Space) went down this tick. */
  confirm: boolean;
  /** A turn button went down this tick; menus treat it as confirm, play as a turn. */
  turn: boolean;
  /** Pause or Escape went down this tick. */
  back: boolean;
}

/** The actions one key set uses for each part of an intent. */
interface KeyMap {
  left: Action;
  right: Action;
  up: Action;
  down: Action;
  rotateCw: Action;
  rotateCcw: Action;
}

const MAIN_KEYS: KeyMap = {
  left: 'left',
  right: 'right',
  up: 'up',
  down: 'down',
  rotateCw: 'rotateCw',
  rotateCcw: 'rotateCcw',
};

const ALT_KEYS: KeyMap = {
  left: 'altLeft',
  right: 'altRight',
  up: 'altUp',
  down: 'altDown',
  rotateCw: 'altRotateCw',
  rotateCcw: 'altRotateCcw',
};

const MAPS_FOR: Record<KeySet, readonly KeyMap[]> = { main: [MAIN_KEYS], alt: [ALT_KEYS], any: [MAIN_KEYS, ALT_KEYS] };

/** A seat's intent from `keys`: directions held, rotates and hard drop on the press. */
export function readIntent(keys: KeySet): Intent {
  const maps = MAPS_FOR[keys];
  const held = (part: keyof KeyMap) => maps.some((map) => input.isDown(map[part]));
  const pressed = (part: keyof KeyMap) => maps.some((map) => input.justPressed(map[part]));
  return {
    left: held('left'),
    right: held('right'),
    down: held('down'),
    rotateCw: pressed('rotateCw'),
    rotateCcw: pressed('rotateCcw'),
    hardDrop: pressed('up'),
  };
}

/** The intent of a seat steered by either key set, as in solo and the tutorial. */
export function readSeatIntent(): Intent {
  return readIntent('any');
}

/** The menu keys held or pressed this tick, from either key set. */
export function readMenuKeys(): MenuKeys {
  const turned = (map: KeyMap) => input.justPressed(map.rotateCw) || input.justPressed(map.rotateCcw);
  return {
    vertical: axis('up', 'down'),
    horizontal: axis('left', 'right'),
    confirm: input.justPressed('confirm'),
    turn: turned(MAIN_KEYS) || turned(ALT_KEYS),
    back: input.justPressed('pause'),
  };
}

/** -1 while only `negative` is held in either set, 1 while only `positive` is, else 0. */
function axis(negative: keyof KeyMap, positive: keyof KeyMap): AxisStep {
  const held = (part: keyof KeyMap) => input.isDown(MAIN_KEYS[part]) || input.isDown(ALT_KEYS[part]);
  return ((held(positive) ? 1 : 0) - (held(negative) ? 1 : 0)) as AxisStep;
}
