/**
 * Versus online's panels as plain data, like the rest in `panels.ts`: the first panel (create a
 * room), the room with its players and choices, the pause panel, and the result and match-over
 * panels with online's own items. Built afresh from the client's view each tick. Pure.
 */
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

/** Versus online's first panel: create room, back. */
export function onlineMenuPanel(message: string | null): Panel {
  const items: PanelItem[] = [
    { id: 'create', label: 'create room' },
    { id: 'back', label: 'back' },
  ];
  return withMessage({ id: 'online', title: 'versus online', stats: [], items, cursor: 0, steady: true }, message);
}

/** One player as a stat: their pick large, and who they are, whether ready and their ping under it. */
function playerStat(peer: LobbyPeer): PanelStat {
  const ping = peer.ping === null ? [] : [`${peer.ping} ms`];
  const label = [peer.you ? 'you' : 'rival', peer.ready ? 'ready' : 'not ready', ...ping].join(', ');
  return { label, value: peer.pick };
}

/** What the start row reads: start once it can be pressed, else what it waits for. */
function startLabel(lobby: LobbyView): string {
  if (lobby.canStart) return 'start';
  return lobby.peers.filter((peer) => peer.player).length < 2 ? 'waiting for a player' : 'waiting for ready';
}

/** What the guest reads of the host's options, which only the host can change. */
function hostPick(lobby: LobbyView): string {
  return `host's pick: ${lobby.pace} pace, even it out ${lobby.evenItOut ? 'on' : 'off'}`;
}

/**
 * The room: its code as the title, you then your rival as stats, and rows for your level, ready,
 * copy link, then for the host pace, even it out and start, and leave. A guest sees the host's
 * options as the message line instead, unless there is a notice to show. Before the room has
 * welcomed this browser it shows only leave.
 */
export function roomPanel(view: ClientView, code: string, message: string | null): Panel {
  if (view.status === 'connecting') {
    const items = [{ id: 'leave', label: 'leave' }];
    return withMessage({ id: 'room', title: 'joining room', stats: [], items, cursor: 0, steady: true }, message);
  }
  const { lobby } = view;
  const players = lobby.peers.filter((peer) => peer.player);
  const you = players.find((peer) => peer.you);
  const items: PanelItem[] = [
    { id: 'level', label: 'your level', value: you?.pick ?? '' },
    { id: 'ready', label: 'ready', value: you?.ready ? 'yes' : 'no' },
    { id: 'copy', label: 'copy link' },
  ];
  if (you?.host) {
    items.push(
      { id: 'pace', label: 'pace', value: lobby.pace },
      { id: 'evenItOut', label: 'even it out', value: lobby.evenItOut ? 'on' : 'off' },
      { id: 'start', label: startLabel(lobby) },
    );
  }
  items.push({ id: 'leave', label: 'leave' });
  const stats = [...players].sort((a, b) => Number(b.you) - Number(a.you)).map(playerStat);
  const line = message ?? (you && !you.host ? hostPick(lobby) : null);
  return withMessage({ id: 'room', title: `room ${code}`, stats, items, cursor: 0, steady: true }, line);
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
