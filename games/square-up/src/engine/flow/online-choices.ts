/**
 * What the player's menu input does while online: moving the cursor, cycling or confirming an item
 * on the online panels, the back key, and the pause key on the
 * board. Each choice calls the client (whose setters send at once) or changes the screen.
 */
import { type CodeEdit, editCodeEntry, enteredCode, moveCodeCursor, stepCodeCharacter } from '@arcade/online';
import type { OnlineClient } from '../../net/contracts.ts';
import { moveCursor, type Panel } from '../panels.ts';
import type { FlowState } from './flow-state.ts';
import type { MenuMoves } from './menus.ts';
import { createRoom, joinRoom, leaveOnline, openJoin, openOnlineMenu } from './online-flow.ts';
import { rematchOnline } from './online-match.ts';
import { joinPanel, onlinePausePanel, startBlocker } from './online-panels.ts';
import type { OnlineState } from './online-state.ts';
import { type PanelTap, tappedIndex } from './panel-tap.ts';
import { stepDifficulty } from './versus-setup.ts';

/** A confirm (0) or a cycle (-1, 1) on the selected item. */
type Direction = -1 | 0 | 1;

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
  // Confirm on your level steps it forward, like a cycle to the right.
  if (item === 'level') client.setPick(stepDifficulty(you.pick, direction === -1 ? -1 : 1));
  else if (item === 'pace') client.setOptions(lobby.pace === 'classic' ? 'modern' : 'classic', lobby.evenItOut);
  else if (item === 'evenItOut') client.setOptions(lobby.pace, !lobby.evenItOut);
  else if (direction !== 0) return;
  else if (item === 'ready') client.setReady(!you.ready);
  else if (item === 'start') {
    const reason = startBlocker(lobby);
    if (reason === null) client.start(state.ports.seed());
    else online.message = reason;
  } else if (item === 'copy' && online.code !== null) {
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
  else if (item === 'join') openJoin(state, online);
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

function incompleteCode(online: OnlineState): void {
  online.message = 'enter all four letters';
  online.entry.cell = Math.max(0, online.entry.cells.indexOf(''));
}

/** Code tiles handle text and directions, and pass focus to the join row before submitting by key. */
function moveJoin(
  state: FlowState,
  online: OnlineState,
  panel: Panel,
  moves: MenuMoves,
  tap: PanelTap | null,
  edits: readonly CodeEdit[],
): void {
  const { entry } = online;
  if (edits.length > 0) {
    for (const edit of edits) editCodeEntry(entry, edit);
    online.message = null;
    if (panel.cursor !== -1) {
      state.panel = joinPanel(entry, state.touch, null);
      return;
    }
  }
  let cursor = panel.cursor;
  if (tap) {
    const tapped = tappedIndex(panel, tap);
    if ('tile' in tap) {
      entry.cell = tap.tile;
      cursor = -1;
    } else if (tapped !== null) {
      cursor = tapped;
    } else {
      return;
    }
  } else if (moves.back) {
    openOnlineMenu(state);
    return;
  } else if (cursor === -1) {
    if (moves.cursor !== 0) {
      online.message = null;
      stepCodeCharacter(entry, moves.cursor === -1 ? 1 : -1);
    }
    if (moves.cycle === 1 && entry.cell === entry.cells.length - 1) cursor = 0;
    else if (moves.cycle !== 0) moveCodeCursor(entry, moves.cycle);
    else if (moves.confirm || moves.turn) {
      if (enteredCode(entry)) cursor = 0;
      else incompleteCode(online);
    }
    state.panel = joinPanel(entry, state.touch, online.message, cursor);
    return;
  } else if (moves.cursor !== 0) {
    cursor = cursor === 0 && moves.cursor === -1 ? -1 : moveCursor(panel, moves.cursor).cursor;
  }
  if (cursor !== -1 && (tap || moves.confirm || moves.turn)) {
    if (panel.items[cursor]?.id === 'back') {
      openOnlineMenu(state);
      return;
    }
    const code = enteredCode(entry);
    if (code !== null) {
      joinRoom(state, code, 'code');
      return;
    }
    incompleteCode(online);
    cursor = -1;
  }
  state.panel = joinPanel(entry, state.touch, online.message, cursor);
}

/**
 * One tick of menu input while online: a tap, else back, the cursor, a cycle or a confirm. The tap
 * is taken only when its panel is still up with its item, wherever a rebuild this tick moved it,
 * and dropped otherwise. A join edit while a row has focus returns to the tiles before the row can
 * act. The caller skips all of it while a results panel holds.
 */
export function moveOnline(
  state: FlowState,
  online: OnlineState,
  moves: MenuMoves,
  tap: PanelTap | null,
  edits: readonly CodeEdit[],
): void {
  const panel = state.panel;
  if (panel?.id === 'join') {
    moveJoin(state, online, panel, moves, tap, edits);
    return;
  }
  const tapped = tap && tappedIndex(panel, tap);
  if (tapped !== null && panel) {
    state.panel = { ...panel, cursor: tapped };
    choose(state, online, panel.items[tapped]?.id ?? '', 0);
    return;
  }
  if (tap) return;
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
