/**
 * Versus online around the match: opening its panel, creating a room, joining one by code or link,
 * the room panel, leaving, and the one tick the runtime delegates to while online. The client is
 * ticked exactly once per logic tick, and the page's answers (room created, link copied) are taken
 * at the start of a tick, never applied from a callback.
 */

import type { Intent } from '../../logic/types.ts';
import { createClient } from '../../net/client.ts';
import type { OnlineClient } from '../../net/contracts.ts';
import { createSession } from '../../net/session.ts';
import type { CreateRoomResult } from '../../net/transport/websocket.ts';
import { closedNotice, LINK_NOTICES, NOTICES } from '../online/notices.ts';
import { roomLinkParam } from '../online/room-link.ts';
import { clearPlay, type FlowState, settingsOf } from './flow-state.ts';
import { openMenu } from './menus.ts';
import { followMatch, localIntent } from './online-match.ts';
import { onlineMenuPanel, roomPanel } from './online-panels.ts';
import { createOnlineState, type OnlineState } from './online-state.ts';

/**
 * Shows `panel`, keeping the cursor on the item it was on when it is the same panel with the same
 * title and that item is still there. "joining room" becoming "room KQMR" starts at the top.
 */
export function keepCursor(state: FlowState, panel: FlowState['panel']): void {
  const same = state.panel?.id === panel?.id && state.panel?.title === panel?.title;
  const selected = same ? state.panel?.items[state.panel.cursor]?.id : undefined;
  const cursor = panel?.items.findIndex((item) => item.id === selected) ?? -1;
  state.panel = panel && { ...panel, cursor: Math.max(0, cursor) };
}

/** Leaves any room and shows versus online's first panel on the menu scene. */
export function openOnlineMenu(state: FlowState): void {
  state.online?.client?.leave();
  clearPlay(state);
  state.online = createOnlineState();
  state.panel = onlineMenuPanel(null);
  state.effects.push({ type: 'track', track: null }, { type: 'show', scene: 'menu', restart: false });
}

/** Leaves online play for the title, which shows `notice` when there is one. */
export function leaveOnline(state: FlowState, notice: string | null): void {
  state.online?.client?.leave();
  state.online = null;
  openMenu(state, 'title');
  if (notice !== null && state.panel) state.panel = { ...state.panel, message: notice };
}

/** Connects to room `code` and shows the room panel on the menu scene. */
export function joinRoom(state: FlowState, code: string): void {
  const online = state.online ?? createOnlineState();
  online.client?.leave();
  online.creation.cancel();
  online.copy.cancel();
  const settings = settingsOf(state);
  online.client = createClient({
    connection: state.ports.connect(code),
    pick: settings.difficulty,
    pace: settings.pace,
    evenItOut: true,
    createSession,
    events: state.events,
    warn: state.warn,
  });
  Object.assign(online, { code, message: null, wait: null, game: 0 });
  clearPlay(state);
  state.online = online;
  state.panel = roomPanel(online.client.view, code, null);
  state.effects.push({ type: 'track', track: null }, { type: 'show', scene: 'menu', restart: false });
}

/**
 * Joins the room `search` (a `location.search`) names with `?room=` and returns true; false when it
 * names none. A `?room=` that is not a room code is warned about and ignored.
 */
export function joinFromLink(state: FlowState, search: string): boolean {
  const param = roomLinkParam(search);
  if (param.kind === 'invalid') state.warn(`?room=${param.value} is not a room code, so no room was joined`);
  if (param.kind !== 'room') return false;
  joinRoom(state, param.code);
  return true;
}

/** Asks the page for a new room; the answer is taken on a later tick. */
export function createRoom(state: FlowState, online: OnlineState): void {
  if (online.creation.waiting) return;
  online.message = NOTICES.creating;
  online.creation.start(
    () => state.ports.createRoom(),
    (error): CreateRoomResult => {
      state.warn(`online: creating a room failed: ${error instanceof Error ? error.message : String(error)}`);
      return { ok: false, reason: 'unavailable' };
    },
  );
}

/** Takes whichever page answers arrived since the last tick. */
function takeAnswers(state: FlowState, online: OnlineState): void {
  const created = online.creation.take()?.value;
  if (created?.ok) joinRoom(state, created.code);
  else if (created) online.message = created.reason === 'quota' ? NOTICES.quota : NOTICES.unavailable;
  const copied = online.copy.take();
  if (copied) online.message = LINK_NOTICES[copied.value];
}

/**
 * Follows what the client's tick changed: a closed connection or boards out of sync go to the
 * title with their sentence; otherwise the match, or the room panel, is brought up to date.
 * False when online play has ended.
 */
function followClient(state: FlowState, online: OnlineState, client: OnlineClient): boolean {
  const { view } = client;
  if (view.status === 'closed') {
    leaveOnline(state, closedNotice(view.reason));
    return false;
  }
  if (view.session?.status === 'desync') {
    leaveOnline(state, NOTICES.outOfSync);
    return false;
  }
  if (view.status === 'playing') followMatch(state, online, client);
  else if (state.panel?.id === 'room') keepCursor(state, roomPanel(view, online.code ?? '', online.message));
  return true;
}

/**
 * One tick of versus online: the page's answers, then the client with the local player's intent
 * (read through `read` only while the board takes input), then whatever that changed. Returns
 * false when online play ended this tick, so the caller skips the panel input.
 */
export function tickOnline(state: FlowState, read: () => Intent): boolean {
  const online = state.online;
  if (!online) return false;
  takeAnswers(state, online);
  if (state.panel?.id === 'online') keepCursor(state, onlineMenuPanel(online.message));
  const client = online.client;
  if (!client) return true;
  client.tick(localIntent(state, client, read));
  return followClient(state, online, client);
}
