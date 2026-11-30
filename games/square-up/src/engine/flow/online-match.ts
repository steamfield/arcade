/**
 * An online match on the play scene: entering it when the host starts, the local player's intent,
 * the result panel after each game's wait, closing it when the next game starts, and going back
 * to the room for a rematch. The session decides every game; this only shows what it decided.
 */

import { type Intent, NO_INTENT } from '../../logic/types.ts';
import type { OnlineClient } from '../../net/contracts.ts';
import { onlineSeats } from '../seats.ts';
import { clearPlay, type FlowState, settingsOf } from './flow-state.ts';
import { onlineMatchOverPanel, onlineResultPanel, roomPanel } from './online-panels.ts';
import type { OnlineState } from './online-state.ts';
import { showResultPanel } from './panel-hold.ts';
import { trackFor } from './sound-policy.ts';
import { VERSUS_RESULT_DELAY_TICKS } from './versus-run.ts';

/** The local player's intent this tick: read only while their board is in play with no panel over it. */
export function localIntent(state: FlowState, client: OnlineClient, read: () => Intent): Intent {
  const inPlay = state.match !== null && state.match === client.match && state.panel === null;
  return inPlay && client.view.session?.status === 'playing' ? read() : NO_INTENT;
}

/** Shows the client's new match on the play scene, the local board first. */
function enterMatch(state: FlowState, online: OnlineState, client: OnlineClient): void {
  clearPlay(state);
  state.match = client.match;
  state.seats = onlineSeats(client.view.session?.localSeat ?? 0);
  state.panel = null;
  Object.assign(online, { wait: null, game: 0, message: null });
  state.effects.push(
    { type: 'track', track: trackFor(settingsOf(state)) },
    { type: 'show', scene: 'play', restart: true },
  );
}

/** Counts the wait after a game ends; true on the tick its panel should open. */
function waitedOut(online: OnlineState, ended: boolean): boolean {
  if (!ended) return false;
  if (online.wait === null) {
    online.wait = VERSUS_RESULT_DELAY_TICKS;
    return false;
  }
  if (online.wait === 0) return false;
  online.wait -= 1;
  return online.wait === 0;
}

/**
 * Keeps the play scene in step with the session: enters a new match, opens the result or
 * match-over panel once a finished game's wait has run out, keeps "waiting for rival" current,
 * and closes the result panel when the next game starts.
 */
export function followMatch(state: FlowState, online: OnlineState, client: OnlineClient): void {
  const { match } = client;
  const session = client.view.session;
  if (!match || !session) return;
  if (state.match !== match) enterMatch(state, online, client);
  if (session.game !== online.game) {
    online.game = session.game;
    online.wait = null;
    if (state.panel?.id === 'gameResult') state.panel = null;
  }
  if (waitedOut(online, match.status !== 'playing')) {
    const over = match.status === 'over';
    showResultPanel(state, over ? onlineMatchOverPanel(match, session) : onlineResultPanel(match, session));
  } else if (state.panel?.id === 'gameResult') {
    state.panel = { ...onlineResultPanel(match, session), cursor: state.panel.cursor };
  }
}

/** From match over: the room again, everyone unready, on the menu scene. */
export function rematchOnline(state: FlowState, online: OnlineState, client: OnlineClient): void {
  client.backToLobby();
  clearPlay(state);
  Object.assign(online, { wait: null, game: 0, message: null });
  state.panel = roomPanel(client.view, online.code ?? '', null);
  state.effects.push({ type: 'track', track: null }, { type: 'show', scene: 'menu', restart: false });
}
