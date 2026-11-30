/**
 * Checking a relayed `start` before a client begins a match on it, and turning it into the
 * `StartInfo` its session is built from. Pure: the client passes in what its lobby knows.
 */
import type { LobbyView, OnlineSeat, StartInfo } from './contracts.ts';
import type { StartMessage } from './lobby-messages.ts';

/** Seats in a match. */
const SEATS = 2;

/**
 * What a start means for this peer: a match to begin, a start to drop (with the kind of drop, for
 * warning once per kind, and its detail), or `spectator` when it names two other peers.
 */
export type StartCheck =
  | { ok: true; localSeat: OnlineSeat; opponent: number }
  | { ok: false; kind: 'start-not-host' | 'start-busy' | 'start-absent'; detail: string }
  | { ok: false; kind: 'spectator' };

/** Whether this peer, in `lobby` and free to play when `inLobby`, should begin the match `start` from `from` describes. */
export function checkStart(start: StartMessage, from: number, lobby: LobbyView, inLobby: boolean): StartCheck {
  if (from !== lobby.host || start.slots[String(from)] !== 0) {
    return { ok: false, kind: 'start-not-host', detail: `a start from peer ${from}, who is not host` };
  }
  if (!inLobby) return { ok: false, kind: 'start-busy', detail: `a start from peer ${from} during a match` };
  const localSeat = start.slots[String(lobby.you)];
  if (localSeat === undefined) return { ok: false, kind: 'spectator' };
  const present = new Set(lobby.peers.map((peer) => peer.id));
  const named = Object.keys(start.slots);
  if (named.length !== SEATS || !named.every((id) => present.has(Number(id)))) {
    return {
      ok: false,
      kind: 'start-absent',
      detail: `a start naming peers ${named.join(', ')} that are not all in the room`,
    };
  }
  return { ok: true, localSeat, opponent: Number(named.find((id) => Number(id) !== lobby.you)) };
}

/** The match a checked start describes, with each seat's peer id in seat order. */
export function startInfoOf(start: StartMessage): StartInfo {
  const peers = Object.entries(start.slots)
    .sort(([, a], [, b]) => a - b)
    .map(([id]) => Number(id));
  return {
    seed: start.seed,
    pace: start.pace,
    evenItOut: start.evenItOut,
    peers: peers as [number, number],
    picks: start.picks,
  };
}
