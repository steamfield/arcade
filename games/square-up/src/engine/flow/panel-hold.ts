/**
 * Results panels (level clear, game over, a versus game's result, match over) ignore input for a
 * moment after they open. Menus take a turn key as confirm, so without it a player still tapping
 * turn when the board ends would dismiss the panel before reading it.
 */
import type { Panel } from '../panels.ts';
import type { FlowState } from './flow-state.ts';

/** Ticks after a results panel opens before it takes a confirm, a turn key or a tap. */
export const PANEL_HOLD_TICKS = 30;

/** Makes the panel up now ignore input for `PANEL_HOLD_TICKS`. */
export function startPanelHold(state: FlowState): void {
  state.panelHold = PANEL_HOLD_TICKS;
}

/** Shows a results panel and starts its hold. */
export function showResultPanel(state: FlowState, panel: Panel): void {
  state.panel = panel;
  startPanelHold(state);
}

/**
 * Counts one tick of the hold down. True while the panel should still ignore this tick's input,
 * so a press `PANEL_HOLD_TICKS` ticks after it opened is the first one it takes.
 */
export function holdingInput(state: FlowState): boolean {
  if (state.panelHold === 0) return false;
  state.panelHold -= 1;
  return state.panelHold > 0;
}
