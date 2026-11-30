/**
 * What the player's menu input does while online: moving the cursor, cycling or confirming an item
 * on the online, room, pause, result and match-over panels, the back key, and the pause key on the
 * board. Each choice calls the client (whose setters send at once) or changes the screen.
 */
import { DIFFICULTY_IDS, type DifficultyId } from '../../logic/difficulty.ts';
import type { OnlineClient } from '../../net/contracts.ts';
import { moveCursor } from '../panels.ts';
import type { FlowState } from './flow-state.ts';
import type { MenuMoves } from './menus.ts';
import { createRoom, leaveOnline } from './online-flow.ts';
import { rematchOnline } from './online-match.ts';
import { onlinePausePanel } from './online-panels.ts';
import type { OnlineState } from './online-state.ts';
import { holdingInput } from './panel-hold.ts';

/** A confirm (0) or a cycle (-1, 1) on the selected item. */
type Direction = -1 | 0 | 1;

/** The difficulty `direction` steps from `pick`, wrapping; confirm steps forward. */
function cyclePick(pick: DifficultyId, direction: Direction): DifficultyId {
  const count = DIFFICULTY_IDS.length;
  const index = (DIFFICULTY_IDS.indexOf(pick) + (direction === -1 ? -1 : 1) + count) % count;
  return DIFFICULTY_IDS[index] as DifficultyId;
}

/** A room row: your pick and ready, the link, the host's options and start. */
function chooseInRoom(state: FlowState, online: OnlineState, client: OnlineClient, item: string, direction: Direction) {
  const { lobby } = client.view;
  const you = lobby.peers.find((peer) => peer.you);
  if (item === 'leave' && direction === 0) {
    leaveOnline(state, null);
    return;
  }
  if (client.view.status !== 'lobby' || !you) return;
  online.message = null;
  if (item === 'level') client.setPick(cyclePick(you.pick, direction));
  else if (item === 'pace') client.setOptions(lobby.pace === 'classic' ? 'modern' : 'classic', lobby.evenItOut);
  else if (item === 'evenItOut') client.setOptions(lobby.pace, !lobby.evenItOut);
  else if (direction !== 0) return;
  else if (item === 'ready') client.setReady(!you.ready);
  else if (item === 'start' && lobby.canStart) client.start(state.ports.seed());
  else if (item === 'copy' && online.code !== null) {
    const code = online.code;
    online.copy.start(
      () => state.ports.shareLink(code),
      () => 'failed',
    );
  }
}

/** Confirms or cycles `item` on the panel up now. */
function choose(state: FlowState, online: OnlineState, item: string, direction: Direction): void {
  const { client } = online;
  const panel = state.panel?.id;
  if (panel === 'room' && client) {
    chooseInRoom(state, online, client, item, direction);
    return;
  }
  if (direction !== 0) return;
  if (item === 'create') createRoom(state, online);
  else if (item === 'back' || item === 'leave') leaveOnline(state, null);
  else if (item === 'resume') state.panel = null;
  else if (item === 'nextGame') client?.readyForNext();
  else if (item === 'rematch' && client) rematchOnline(state, online, client);
}

/** The back key: leaves the online or room panel, closes pause, and on the board opens pause. */
function back(state: FlowState): void {
  const panel = state.panel?.id;
  if (panel === 'online' || panel === 'room') leaveOnline(state, null);
  else if (panel === 'pause') state.panel = null;
  else if (!state.panel && state.match) state.panel = onlinePausePanel();
}

/**
 * One tick of menu input while online: a tap on item `tapped`, else back, the cursor, a cycle or a
 * confirm. Results panels ignore input while they hold.
 */
export function moveOnline(state: FlowState, online: OnlineState, moves: MenuMoves, tapped: number | null): void {
  if (holdingInput(state)) return;
  const panel = state.panel;
  if (tapped !== null && panel) {
    state.panel = { ...panel, cursor: tapped };
    choose(state, online, panel.items[tapped]?.id ?? '', 0);
    return;
  }
  if (moves.back) {
    back(state);
    return;
  }
  if (!panel) return;
  if (moves.cursor !== 0) state.panel = moveCursor(panel, moves.cursor);
  const item = state.panel?.items[state.panel.cursor]?.id ?? '';
  if (moves.cycle !== 0) choose(state, online, item, moves.cycle);
  else if (moves.confirm || moves.turn) choose(state, online, item, 0);
}
