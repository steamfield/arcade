/**
 * One tick on the play scene: the tutorial, a panel over the board, a versus match or a solo run,
 * whichever is up. Seats read the keys through `read-input.ts`.
 */
import type { FlowState } from './flow-state.ts';
import { followRoute } from './follow.ts';
import { type MenuMoves, navigate } from './menus.ts';
import { readIntent, readSeatIntent } from './read-input.ts';
import { tickRun } from './run-flow.ts';
import { tickTutorial } from './tutorial-flow.ts';
import { tickVersus } from './versus-flow.ts';

/** Moves whatever is on the play scene along by one tick with this tick's menu input. */
export function tickPlay(state: FlowState, moves: MenuMoves): void {
  if (state.tutorial) tickTutorial(state, moves.back || moves.confirm, readSeatIntent);
  else if (state.panel) followRoute(state, navigate(state, moves));
  else if (state.versus) tickVersus(state, moves.back, readIntent);
  else tickRun(state, moves.back, readSeatIntent);
}
