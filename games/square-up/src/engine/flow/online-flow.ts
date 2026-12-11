/**
 * Versus online around the match: opening its panel, creating a room, joining one by code or link,
 * the room panel, leaving, and the one tick the runtime delegates to while online. The client is
 * ticked exactly once per logic tick, and the page's answers (room created, link copied) are taken
 * at the start of a tick, never applied from a callback.
 */

import { createCodeEntry, editCodeEntry, roomLinkParam } from '@arcade/online';
import type { CreateRoomResult } from '@arcade/online/browser';
import type { Intent } from '../../logic/types.ts';
import { createClient } from '../../net/client.ts';
import type { OnlineClient } from '../../net/contracts.ts';
import { createSession } from '../../net/session.ts';
import { closedNotice, LINK_NOTICES, NOTICES } from '../online/notices.ts';
import { type FlowState, settingsOf, showMenuScene } from './flow-state.ts';
import { openMenu } from './menus.ts';
import { followMatch, localIntent } from './online-match.ts';
import { joinPanel, onlineMenuPanel, roomPanel } from './online-panels.ts';
import { createOnlineState, type OnlineState } from './online-state.ts';

/**
 * Shows `panel`, keeping the cursor on the item it was on when it is the same panel with the same
 * title and that item is still there. Each room layout starts on its first action.
 */
export function keepCursor(state: FlowState, panel: FlowState['panel']): void {
  const same = state.panel?.id === panel?.id && state.panel?.title === panel?.title;
  const selected = same ? state.panel?.items[state.panel.cursor]?.id : undefined;
  const cursor = panel?.items.findIndex((item) => item.id === selected) ?? -1;
  state.panel = panel && { ...panel, cursor: cursor < 0 ? panel.cursor : cursor };
}

/** Leaves any room and shows versus online's first panel on the menu scene. */
export function openOnlineMenu(state: FlowState): void {
  closeOnline(state);
  showMenuScene(state);
  state.online = createOnlineState();
  state.panel = onlineMenuPanel(null);
}

/** Leaves any room and drops online play, without changing the screen. */
export function closeOnline(state: FlowState): void {
  if (!state.online) return;
  state.online.client?.leave();
  state.ports.setRoomInUrl(null);
  state.online = null;
}

/** Leaves online play for the title, which shows `notice` when there is one. */
export function leaveOnline(state: FlowState, notice: string | null): void {
  closeOnline(state);
  openMenu(state, 'title');
  if (notice !== null && state.panel) state.panel = { ...state.panel, message: notice };
}

/** Opens code entry, prefilled when the previous join was refused. */
export function openJoin(state: FlowState, online: OnlineState, code = '', message: string | null = null): void {
  online.creation.cancel();
  online.joiningByCode = false;
  online.entry = createCodeEntry();
  editCodeEntry(online.entry, { text: code });
  online.message = message;
  state.panel = joinPanel(online.entry, state.touch, message);
}

/** Connects to room `code` and shows the room panel on the menu scene. */
export function joinRoom(state: FlowState, code: string, source: 'code' | 'create'): void {
  const online = state.online ?? createOnlineState();
  online.client?.leave();
  online.creation.cancel();
  online.copy.cancel();
  state.ports.setRoomInUrl(code);
  online.canShare = state.touch && state.ports.canShareLink(code);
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
  Object.assign(online, { code, joiningByCode: source === 'code', message: null, wait: null, game: 0 });
  showMenuScene(state);
  state.online = online;
  state.panel = roomPanel(online.client.view, code, null);
}

/**
 * Joins the room `search` (a `location.search`) names with `?room=` and returns true; false when it
 * names none. A `?room=` that is not a room code is warned about and ignored.
 */
export function joinFromLink(state: FlowState, search: string): boolean {
  const param = roomLinkParam(search);
  if (param.kind === 'invalid') state.warn(`?room=${param.value} is not a room code, so no room was joined`);
  if (param.kind !== 'room') return false;
  joinRoom(state, param.code, 'code');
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
  if (created?.ok) joinRoom(state, created.code, 'create');
  else if (created) online.message = created.reason === 'quota' ? NOTICES.quota : NOTICES.unavailable;
  const copied = online.copy.take();
  if (copied) online.message = LINK_NOTICES[copied.value];
}

/**
 * Follows what the client's tick changed. A refused join returns to code entry, other closes
 * return to the title, and an open connection updates the room or match.
 * False if the tick's input should be dropped after closing.
 */
function followClient(state: FlowState, online: OnlineState, client: OnlineClient, connecting: boolean): boolean {
  const { view } = client;
  if (view.status === 'closed') {
    const notice = closedNotice(view.reason);
    const wrongRoomVersion = view.reason === 'version' && online.joiningByCode;
    if (connecting && (view.reason === 'unknown-room' || view.reason === 'full' || wrongRoomVersion)) {
      const code = online.code ?? '';
      state.ports.setRoomInUrl(null);
      Object.assign(online, { client: null, code: null, canShare: false });
      openJoin(state, online, code, wrongRoomVersion ? NOTICES.wrongRoomVersion : notice);
    } else {
      leaveOnline(state, notice);
    }
    return false;
  }
  if (view.session?.status === 'desync') {
    leaveOnline(state, NOTICES.outOfSync);
    return false;
  }
  if (view.status === 'playing') followMatch(state, online, client);
  else if (state.panel?.id === 'room') {
    const code = online.code ?? '';
    let panel = roomPanel(view, code, online.message, online.canShare);
    const wasBlocked = state.panel.items.find((item) => item.id === 'start')?.value;
    const blocked = panel.items.find((item) => item.id === 'start')?.value;
    // A seat change retires invite feedback; a readiness change updates any start feedback.
    if (panel.title !== state.panel.title) {
      online.message = null;
      online.copy.cancel();
      panel = roomPanel(view, code, null, online.canShare);
    } else if (online.message === wasBlocked && wasBlocked !== blocked) {
      online.message = blocked ?? null;
      panel = roomPanel(view, code, online.message, online.canShare);
    }
    keepCursor(state, panel);
  }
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
  const connecting = client.view.status === 'connecting';
  client.tick(localIntent(state, client, read));
  return followClient(state, online, client, connecting);
}
