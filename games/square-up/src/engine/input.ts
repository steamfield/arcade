/**
 * The game's input actions, keys and touch controls. There are two key sets: the main set (arrows,
 * Z and X or K and L to turn, and the touch controls) and the alt set (W A S D, F and G to turn).
 * Solo, the menus and versus cpu read either set; versus on one device gives the alt set to seat 0
 * and the main set to seat 1.
 */
import { createInput } from '@arcade/input';

/** Every action the game understands. Scenarios are typed against this. */
export type Action =
  | 'left'
  | 'right'
  | 'up'
  | 'down'
  | 'rotateCw'
  | 'rotateCcw'
  | 'altLeft'
  | 'altRight'
  | 'altUp'
  | 'altDown'
  | 'altRotateCw'
  | 'altRotateCcw'
  | 'confirm'
  | 'pause';

export const input = createInput<Action, never>({
  actions: {
    left: ['ArrowLeft'],
    right: ['ArrowRight'],
    up: ['ArrowUp'],
    down: ['ArrowDown'],
    rotateCw: ['KeyX', 'KeyL'],
    rotateCcw: ['KeyZ', 'KeyK'],
    altLeft: ['KeyA'],
    altRight: ['KeyD'],
    altUp: ['KeyW'],
    altDown: ['KeyS'],
    altRotateCw: ['KeyG'],
    altRotateCcw: ['KeyF'],
    confirm: ['Enter', 'Space'],
    pause: ['Escape', 'KeyP'],
  },
  touch: {
    dpad: { left: 'left', right: 'right', up: 'up', down: 'down' },
    buttons: [
      { action: 'rotateCw', label: '↻' },
      { action: 'rotateCcw', label: '↺' },
    ],
  },
});
