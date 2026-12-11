/**
 * Versus online's menu, code entry, room, pause and results panels as plain data.
 */
import type { CodeEntry } from '@arcade/online';
import type { Match } from '../../logic/match.ts';
import type { ClientView, LobbyPeer, LobbyView, SessionView } from '../../net/contracts.ts';
import { displayOrder, inDisplayOrder } from '../online/display-order.ts';
import { NOTICES } from '../online/notices.ts';
import type { Panel, PanelItem, PanelStat } from '../panels.ts';
import { onlineSeats } from '../seats.ts';
import { gameResultPanel, matchOverPanel, type VersusResult } from './versus-panels.ts';
import { versusResult } from './versus-run.ts';

/** Adds `message` to `panel` when there is one. */
function withMessage(panel: Panel, message: string | null): Panel {
  return message === null ? panel : { ...panel, message };
}

export function onlineMenuPanel(message: string | null): Panel {
  const items: PanelItem[] = [
    { id: 'create', label: 'create room', hint: 'get a code to send a friend' },
    { id: 'join', label: 'join room', hint: "type a friend's code" },
    { id: 'back', label: 'back' },
  ];
  return {
    id: 'online',
    title: 'versus online',
    stats: [],
    items,
    cursor: 0,
    steady: true,
    message: message ?? 'play a friend on another device',
  };
}

export function joinPanel(entry: CodeEntry, touch: boolean, message: string | null, cursor = -1): Panel {
  return {
    id: 'join',
    title: 'join room',
    codeTiles: { cells: [...entry.cells], selected: cursor === -1 ? entry.cell : null },
    message:
      message ?? (touch ? 'up and down pick a letter, left and right move' : 'type the 4-letter code your friend sent'),
    stats: [],
    items: [
      { id: 'join', label: 'join' },
      { id: 'back', label: 'back' },
    ],
    cursor,
    steady: true,
  };
}

/** One player as a stat: their pick large, and who they are, whether ready and their ping under it. */
function playerStat(peer: LobbyPeer): PanelStat {
  const ping = peer.ping === null ? [] : [`${peer.ping} ms`];
  const label = [peer.you ? 'you' : 'rival', peer.ready ? 'ready' : 'not ready', ...ping].join(', ');
  return { label, value: peer.pick };
}

/** The start row and its notice use the same reason. */
export function startBlocker(lobby: LobbyView): string | null {
  if (lobby.canStart) return null;
  const youReady = lobby.peers.some((peer) => peer.player && peer.you && peer.ready);
  const rivalReady = lobby.peers.some((peer) => peer.player && !peer.you && peer.ready);
  if (!youReady && !rivalReady) return 'neither ready';
  if (!youReady) return "you're not ready";
  if (!rivalReady) return 'rival not ready';
  return 'waiting for the room';
}

/** What the guest reads of the host's options, which only the host can change. */
function hostPick(lobby: LobbyView): string {
  return `host's pick: ${lobby.pace} pace, even it out ${lobby.evenItOut ? 'on' : 'off'}`;
}

/** The room shows an invite while alone and ready controls when a rival joins. */
export function roomPanel(view: ClientView, code: string, message: string | null, canShare = false): Panel {
  if (view.status === 'connecting') {
    const items = [{ id: 'leave', label: 'leave' }];
    return withMessage({ id: 'room', title: 'joining room', stats: [], items, cursor: 0, steady: true }, message);
  }
  const { lobby } = view;
  const players = lobby.peers.filter((peer) => peer.player);
  const you = players.find((peer) => peer.you);
  const rival = players.find((peer) => !peer.you);
  const invite = !!you?.host && !rival;
  const items: PanelItem[] = [
    invite
      ? { id: 'copy', label: canShare ? 'share invite link' : 'copy invite link' }
      : { id: 'ready', label: "i'm ready", value: you?.ready ? 'yes' : 'no' },
    { id: 'level', label: 'your level', value: you?.pick ?? '' },
  ];
  if (you?.host) {
    items.push(
      { id: 'pace', label: 'pace', value: lobby.pace },
      { id: 'evenItOut', label: 'even it out', value: lobby.evenItOut ? 'on' : 'off' },
    );
    if (!invite) {
      const reason = startBlocker(lobby);
      items.push(reason ? { id: 'start', label: 'start', value: reason } : { id: 'start', label: 'start' });
    }
  }
  items.push({ id: 'leave', label: 'leave' });
  const panel: Panel = { id: 'room', title: `room ${code}`, stats: [], items, cursor: 0, steady: true };
  if (invite) {
    return {
      ...panel,
      title: 'invite a friend',
      codeTiles: { cells: [...code], selected: null },
      stats: [
        { label: 'you', value: you.pick },
        { label: 'friend', value: 'not here yet' },
      ],
      message: message ?? 'send the link, or they pick join room and type the code',
    };
  }
  if (you) panel.stats.push(playerStat(you));
  if (rival) panel.stats.push(playerStat(rival));
  const guestMessage = you?.ready ? "the host starts once you're both ready" : hostPick(lobby);
  return withMessage(panel, message ?? (you && !you.host ? guestMessage : null));
}

/** The online pause panel: resume and leave match. The match keeps running under it. */
export function onlinePausePanel(): Panel {
  const items = [
    { id: 'resume', label: 'resume' },
    { id: 'leave', label: 'leave match' },
  ];
  return { id: 'pause', title: 'paused', stats: [], items, cursor: 0 };
}

/** The finished game's result with you first, in the order the boards are drawn. */
function localFirst(match: Match, session: SessionView): VersusResult {
  const seats = onlineSeats(session.localSeat);
  const order = displayOrder(seats);
  const result = versusResult(match, seats);
  return {
    seats: inDisplayOrder(result.seats, order),
    wins: inDisplayOrder(result.wins, order),
    winner: result.winner === null ? null : order.indexOf(result.winner),
    nextHandicaps: result.nextHandicaps && inDisplayOrder(result.nextHandicaps, order),
  };
}

/** Why a game was won without a finish, from the local player's side; null for a played-out game. */
function claimMessage(session: SessionView): string | null {
  const reason = session.result?.reason;
  if (reason === 'left') return NOTICES.rivalLeft;
  if (reason !== 'away' && reason !== 'silent') return null;
  return session.result?.winner === session.localSeat ? "your rival's game stopped" : 'your game stopped';
}

/**
 * After a game: the result as in versus, next game (which reads "waiting for rival" once asked),
 * and leave, for a rival who never asks.
 */
export function onlineResultPanel(match: Match, session: SessionView): Panel {
  const asked = session.nextReady[session.localSeat] ?? false;
  const panel = gameResultPanel(localFirst(match, session));
  const items = [
    { id: 'nextGame', label: asked ? 'waiting for rival' : 'next game' },
    { id: 'leave', label: 'leave' },
  ];
  return withMessage({ ...panel, items, steady: true }, claimMessage(session));
}

/** Match over: the winner and the games; rematch (back to room once the rival left) and leave. */
export function onlineMatchOverPanel(match: Match, session: SessionView): Panel {
  const panel = matchOverPanel(localFirst(match, session));
  const left = session.result?.reason === 'left';
  const items = [
    { id: 'rematch', label: left ? 'back to room' : 'rematch' },
    { id: 'leave', label: 'leave' },
  ];
  return withMessage({ ...panel, items }, claimMessage(session));
}
