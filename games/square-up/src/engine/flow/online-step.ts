/**
 * The runtime's three entry points into versus online: one tick (the client, then the panel input),
 * the tab hiding or showing, and the strip the play scene shows while the rival's tab is hidden.
 */
import type { Intent } from '../../logic/types.ts';
import { NOTICES } from '../online/notices.ts';
import type { FlowState } from './flow-state.ts';
import type { MenuMoves } from './menus.ts';
import { moveOnline } from './online-choices.ts';
import { tickOnline } from './online-flow.ts';
import type { OnlineState } from './online-state.ts';

/** One tick while online: the client with the local intent from `read`, then this tick's menu input. */
export function stepOnline(state: FlowState, moves: MenuMoves, tapped: number | null, read: () => Intent): void {
  if (!tickOnline(state, read)) return;
  if (state.online) moveOnline(state, state.online, moves, tapped);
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
