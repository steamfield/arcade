/**
 * Turns one tick's menu keys into `MenuMoves`: held up/down and left/right become repeated steps,
 * and a direction already held when a new panel opens is latched, so it must be released before
 * it moves that panel's cursor or cycles its values. A direction first pressed then steps at once.
 * Pure apart from the repeat state it is given.
 */
import type { PanelId } from '../panels.ts';
import { createKeyRepeat, type KeyRepeat, latchKeyRepeat, stepKeyRepeat } from './key-repeat.ts';
import type { MenuMoves } from './menus.ts';
import type { MenuKeys } from './read-input.ts';

/** The repeats for both axes and the panel they were last stepped on. */
export interface MenuRepeat {
  readonly cursor: KeyRepeat;
  readonly cycle: KeyRepeat;
  /** The id of the panel up on the last tick, or null when there was none. */
  panel: PanelId | null;
}

/** Repeats with nothing held and no panel seen yet. */
export function createMenuRepeat(): MenuRepeat {
  return { cursor: createKeyRepeat(), cycle: createKeyRepeat(), panel: null };
}

/**
 * This tick's moves with panel `panel` up. When its id differs from last tick's, directions held
 * since before it opened are latched before stepping. `pauseTapped` (the round pause button)
 * counts as back.
 */
export function menuMoves(repeat: MenuRepeat, panel: PanelId | null, keys: MenuKeys, pauseTapped: boolean): MenuMoves {
  if (panel !== repeat.panel) {
    latchKeyRepeat(repeat.cursor, keys.vertical);
    latchKeyRepeat(repeat.cycle, keys.horizontal);
    repeat.panel = panel;
  }
  return {
    cursor: stepKeyRepeat(repeat.cursor, keys.vertical),
    cycle: stepKeyRepeat(repeat.cycle, keys.horizontal),
    confirm: keys.confirm,
    turn: keys.turn,
    back: keys.back || pauseTapped,
  };
}
