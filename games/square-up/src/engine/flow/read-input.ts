/**
 * Reads the input actions for one tick: seat 1's intent while a pair is in play, and the keys a
 * menu listens to. This is the only flow file that touches `input`; the rest take what it returns.
 */
import type { Intent } from '../../logic/types.ts';
import { type Action, input } from '../input.ts';
import type { AxisStep } from './key-repeat.ts';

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

/** Seat 1's intent from the input actions: directions held, rotates and hard drop on the press. */
export function readSeatIntent(): Intent {
  return {
    left: input.isDown('left'),
    right: input.isDown('right'),
    down: input.isDown('down'),
    rotateCw: input.justPressed('rotateCw'),
    rotateCcw: input.justPressed('rotateCcw'),
    hardDrop: input.justPressed('up'),
  };
}

/** The menu keys held or pressed this tick. */
export function readMenuKeys(): MenuKeys {
  return {
    vertical: axis('up', 'down'),
    horizontal: axis('left', 'right'),
    confirm: input.justPressed('confirm'),
    turn: input.justPressed('rotateCw') || input.justPressed('rotateCcw'),
    back: input.justPressed('pause'),
  };
}

/** -1 while only `negative` is held, 1 while only `positive` is, else 0. */
function axis(negative: Action, positive: Action): AxisStep {
  const down = (input.isDown(positive) ? 1 : 0) - (input.isDown(negative) ? 1 : 0);
  return down as AxisStep;
}
