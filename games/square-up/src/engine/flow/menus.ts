/**
 * Menus and overlays as the player works them: opening a menu panel on the menu scene, moving the
 * cursor, cycling a value, confirming an item, tapping one, and going back. Each returns the
 * `Route` the choice leads to; `follow.ts` carries it out.
 */
import * as panels from '../panels.ts';
import type { FlowState } from './flow-state.ts';
import { saveDataOf, settingsOf, showMenuScene } from './flow-state.ts';
import type { AxisStep } from './key-repeat.ts';
import { backRoute, type MenuPanelId, type Route, routeAction } from './navigation.ts';
import { type PanelTap, tappedIndex } from './panel-tap.ts';
import { pickChange } from './versus-panels.ts';

/** One tick's menu input, with held directions already turned into repeated steps. */
export interface MenuMoves {
  /** Cursor up (-1) or down (1) this tick. */
  cursor: AxisStep;
  /** Cycle the selected value left (-1) or right (1) this tick. */
  cycle: AxisStep;
  confirm: boolean;
  /** A turn button went down; menus take it as confirm. */
  turn: boolean;
  back: boolean;
}

/** A tick with no menu input. */
export const NO_MOVES: MenuMoves = { cursor: 0, cycle: 0, confirm: false, turn: false, back: false };

/** Leaves any run or tutorial and shows a menu panel on the menu scene, with the music stopped. */
export function openMenu(state: FlowState, id: MenuPanelId): void {
  showMenuScene(state);
  state.panel = buildMenu(state, id);
}

function buildMenu(state: FlowState, id: MenuPanelId): panels.Panel {
  if (id === 'title') return panels.titlePanel(state.touch);
  if (id === 'difficulty') return panels.difficultyPanel(saveDataOf(state));
  return panels.settingsPanel(settingsOf(state));
}

/** Applies one tick's input to the panel: back, then the cursor, then a cycle or a confirm. */
export function navigate(state: FlowState, moves: MenuMoves): Route {
  const panel = state.panel;
  if (!panel) return { to: 'none' };
  if (moves.back) return backRoute(panel.id);
  if (moves.cursor !== 0) state.panel = panels.moveCursor(panel, moves.cursor);
  if (moves.cycle !== 0) return choose(state, moves.cycle);
  if (moves.confirm || moves.turn) return choose(state, 0);
  return { to: 'none' };
}

/**
 * A tap: the cursor moves to the tapped item and it is confirmed. A tap on a panel that is no
 * longer up, or an item it no longer has, does nothing.
 */
export function tapItem(state: FlowState, tap: PanelTap): Route {
  const panel = state.panel;
  const index = tappedIndex(panel, tap);
  if (!panel || index === null) return { to: 'none' };
  state.panel = { ...panel, cursor: index };
  return choose(state, 0);
}

/** Activates the selected item; `direction` 0 confirms, -1 and 1 cycle a setting or a versus pick. */
function choose(state: FlowState, direction: -1 | 0 | 1): Route {
  const panel = state.panel;
  if (!panel) return { to: 'none' };
  const picks = state.picks && pickChange(panel, state.picks, direction);
  if (picks) return { to: 'picks', picks };
  const settings = settingsOf(state);
  return routeAction(panels.activate(panel, settings, direction), panel.id, settings);
}
