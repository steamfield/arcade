/**
 * The runtime's three entry points into versus online: one tick (the client, then the panel input),
 * the tab hiding or showing, and the strip the play scene shows while the rival's tab is hidden.
 */
import type { CodeEdit } from '@arcade/online';
import type { Intent } from '../../logic/types.ts';
import { NOTICES } from '../online/notices.ts';
import type { FlowState } from './flow-state.ts';
import type { MenuMoves } from './menus.ts';
import { moveOnline } from './online-choices.ts';
import { tickOnline } from './online-flow.ts';
import type { OnlineState } from './online-state.ts';
import { holdingInput } from './panel-hold.ts';
import type { PanelTap } from './panel-tap.ts';

/**
 * One tick while online: the client with the local intent from `read`, then this tick's menu input
 * unless a results panel holds. The hold is counted before the client ticks, as offline, so a panel
 * the client opens this tick starts counting on the next one and holds `PANEL_HOLD_TICKS`.
 */
export function stepOnline(
  state: FlowState,
  moves: MenuMoves,
  tap: PanelTap | null,
  read: () => Intent,
  edits: readonly CodeEdit[],
): void {
  const holding = holdingInput(state);
  if (!tickOnline(state, read) || holding) return;
  if (state.online) moveOnline(state, state.online, moves, tap, edits);
}

/** Tells the rival the local tab was hidden or shown. The client sends at once, since a hidden tab stops ticking. */
export function setOnlineAway(state: FlowState, away: boolean): void {
  state.online?.client?.setAway(away);
}

/** "rival's tab is hidden" while the match is on and the rival's tab is; otherwise null. */
export function onlineBanner(online: OnlineState | null): string | null {
  const session = online?.client?.view.session;
  return session?.opponentAway && session.status !== 'over' ? NOTICES.rivalAway : null;
}
