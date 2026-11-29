import { createInput } from '@arcade/input';

/** Every action the game understands. Scenarios are typed against this. */
export type Action = 'left' | 'right' | 'up' | 'down' | 'rotateCw' | 'rotateCcw' | 'confirm' | 'pause';

export const input = createInput<Action, never>({
  actions: {
    left: ['ArrowLeft', 'KeyA'],
    right: ['ArrowRight', 'KeyD'],
    up: ['ArrowUp', 'KeyW'],
    down: ['ArrowDown', 'KeyS'],
    rotateCw: ['KeyX', 'KeyK'],
    rotateCcw: ['KeyZ', 'KeyJ'],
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
