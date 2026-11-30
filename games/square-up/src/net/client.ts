/**
 * One peer's whole online flow over a `RoomConnection`: waiting to be welcomed, the lobby, a match
 * driven by a session, and back to the lobby. It is the only net module the engine talks to. It has
 * no clock and no DOM: the engine calls `tick` once per logic step and everything the network sent
 * is handled there. Setters and `leave` send at once, because a hiding tab stops ticking before it
 * can wait for one.
 */
import { RelayedSchema, type RoomMessage, RoomMessageSchema } from '@arcade/api/protocol';
import { z } from 'zod';
import type {
  ClientCloseReason,
  ClientOptions,
  ClientView,
  OnlineClient,
  OnlineSeat,
  OnlineSession,
} from './contracts.ts';
import { createLobby } from './lobby.ts';
import {
  isLobbyMessageType,
  type RelayedLobbyMessage,
  RelayedLobbyMessageSchema,
  type StartMessage,
} from './lobby-messages.ts';
import type { ConnectionEvent } from './transport/types.ts';

/** How far a ping must move, in ms, before the room is told: each lobby message wakes the room. */
const PING_RESEND_MS = 8;
/** At most this much of a malformed message goes into its warning. */
const PREVIEW_CHARS = 80;
/** Seats in a match. */
const SEATS = 2;

/** What a relayed message of any type carries: its type and the sender. */
const RelayedFromSchema = RelayedSchema.extend({ from: z.number().int() });

/** A short, printable form of whatever arrived, for a warning; never throws, whatever the value. */
function preview(message: unknown): string {
  try {
    return (JSON.stringify(message) ?? String(message)).slice(0, PREVIEW_CHARS);
  } catch {
    // A cycle, a BigInt or a hostile toString: the type is all a warning needs.
    return `a value of type ${typeof message}`;
  }
}

/** What a client tracks between calls. */
interface ClientState {
  status: ClientView['status'];
  reason: ClientCloseReason | null;
  session: OnlineSession | null;
  /** The other player's peer id while in a match. */
  opponent: number | null;
  opponentGone: boolean;
  endSent: boolean;
  kickSent: boolean;
  /** The local tab is hidden; kept here too so a session started while hidden hears it. */
  away: boolean;
  /** The kinds of drop already warned about. */
  warned: Set<string>;
  /** The ping carried by the last lobby entry sent; null before the first. */
  sentPing: number | null;
}

/** A client on `options.connection`, not yet welcomed. */
export function createClient(options: ClientOptions): OnlineClient {
  const { connection } = options;
  const lobby = createLobby({ pick: options.pick, pace: options.pace, evenItOut: options.evenItOut });
  const state: ClientState = {
    status: 'connecting',
    reason: null,
    session: null,
    opponent: null,
    opponentGone: false,
    endSent: false,
    kickSent: false,
    away: false,
    warned: new Set(),
    sentPing: null,
  };
  const isOpen = () => state.status !== 'closed';
  const isWelcomed = () => state.status === 'lobby' || state.status === 'playing';
  /** True once nothing more can happen in the match: it is decided, out of sync, or the opponent left. */
  const isMatchOver = () =>
    state.opponentGone || state.session?.view.status === 'over' || state.session?.view.status === 'desync';

  /** Warns about the first drop of each kind. */
  function drop(kind: string, detail: string): void {
    if (state.warned.has(kind)) return;
    state.warned.add(kind);
    options.warn(`online: dropped ${detail}`);
  }

  function close(reason: ClientCloseReason): void {
    connection.close();
    state.status = 'closed';
    state.reason = reason;
  }

  function sendEntry(): void {
    if (!isWelcomed()) return;
    const entry = lobby.mine();
    state.sentPing = entry.ping;
    connection.send(entry);
  }

  /** Tells the room this peer is done with the match, once. */
  function sendEnd(): void {
    if (state.endSent) return;
    state.endSent = true;
    connection.send({ type: 'end' });
  }

  function beginMatch(start: StartMessage, localSeat: OnlineSeat, opponent: number): void {
    const peers = Object.entries(start.slots)
      .sort(([, a], [, b]) => a - b)
      .map(([id]) => Number(id));
    state.session = options.createSession(
      {
        seed: start.seed,
        pace: start.pace,
        evenItOut: start.evenItOut,
        peers: peers as [number, number],
        picks: start.picks,
      },
      localSeat,
      { send: (message) => connection.send(message) },
      options.events,
    );
    const fresh = { opponentGone: false, endSent: false, kickSent: false, warned: new Set<string>() };
    Object.assign(state, { ...fresh, opponent, status: 'playing' });
    if (state.away) state.session.setAway(true);
  }

  /** The opponent left the room or said it is done with a match still on: the survivor wins and is done too. */
  function opponentGone(): void {
    if (state.session === null || state.opponentGone || isMatchOver()) return;
    state.opponentGone = true;
    state.session.opponentLeft();
    sendEnd();
  }

  /** After each tick: a desync ends our part so the other side is not left waiting, and a wanted kick goes to the room. */
  function followSession(session: OnlineSession): void {
    if (session.view.status === 'desync') sendEnd();
    if (session.view.wantsKick && !state.kickSent && state.opponent !== null && !isMatchOver()) {
      state.kickSent = true;
      connection.send({ type: 'kick', peer: state.opponent });
    }
  }

  function handleStart(start: StartMessage, from: number): void {
    const { you, host, peers } = lobby.view;
    if (from !== host || start.slots[String(from)] !== 0) {
      drop('start-not-host', `a start from peer ${from}, who is not host`);
      return;
    }
    if (state.status !== 'lobby') {
      drop('start-busy', `a start from peer ${from} during a match`);
      return;
    }
    const localSeat = start.slots[String(you)];
    if (localSeat === undefined) return;
    const present = new Set(peers.map((peer) => peer.id));
    const named = Object.keys(start.slots);
    if (named.length !== SEATS || !named.every((id) => present.has(Number(id)))) {
      drop('start-absent', `a start naming peers ${named.join(', ')} that are not all in the room`);
      return;
    }
    beginMatch(start, localSeat, Number(named.find((id) => Number(id) !== you)));
  }

  function handleRoomMessage(message: RoomMessage): void {
    lobby.apply(message);
    if (message.type === 'welcome' && state.status === 'connecting') {
      const isPlayer = lobby.view.peers.find((peer) => peer.you)?.player;
      if (!isPlayer) {
        close('full');
        return;
      }
      state.status = 'lobby';
      sendEntry();
    }
    // Every newcomer needs everyone's entry, and nobody else will repeat it.
    if (message.type === 'joined') sendEntry();
    if (message.type === 'left' && message.peer === state.opponent) opponentGone();
  }

  function handleLobbyMessage(message: RelayedLobbyMessage): void {
    if (!lobby.view.peers.some((peer) => peer.id === message.from)) {
      drop('stranger', `a ${message.type} message from unknown peer ${message.from}`);
      return;
    }
    if (message.type === 'start') handleStart(message, message.from);
    else if (message.type === 'end' && message.from === state.opponent) opponentGone();
    else if (lobby.apply(message)) sendEntry();
  }

  function handleJson(message: unknown): void {
    const room = RoomMessageSchema.safeParse(message);
    if (room.success) {
      handleRoomMessage(room.data);
      return;
    }
    const relayed = RelayedFromSchema.safeParse(message);
    if (!relayed.success) {
      drop('malformed', `a malformed message: ${preview(message)}`);
      return;
    }
    if (!isLobbyMessageType(relayed.data.type)) {
      if (state.session !== null && relayed.data.from === state.opponent) state.session.receiveJson(message);
      else
        drop('unexpected', `a ${relayed.data.type} message from peer ${relayed.data.from} outside a match with them`);
      return;
    }
    const lobbyMessage = RelayedLobbyMessageSchema.safeParse(message);
    if (lobbyMessage.success) handleLobbyMessage(lobbyMessage.data);
    else drop('malformed', `a malformed ${relayed.data.type} message: ${preview(message)}`);
  }

  function handleBinary(from: number, bytes: Uint8Array): void {
    // The room relays binary only among players, so binary reaching the lobby is the last match's traffic in flight.
    if (state.session === null) return;
    if (from === state.opponent) state.session.receiveBinary(bytes);
    else drop('binary', `${bytes.length} bytes of binary from peer ${from}`);
  }

  function handlePing(roundTripMs: number): void {
    lobby.setPing(roundTripMs);
    const { ping } = lobby.mine();
    // A ping every 2 s that always re-sent would keep the room from hibernating.
    if (ping !== null && (state.sentPing === null || Math.abs(ping - state.sentPing) >= PING_RESEND_MS)) sendEntry();
  }

  /** One connection event; `open` needs nothing, since `welcome` follows it. */
  function handle(event: ConnectionEvent): void {
    if (event.kind === 'json') handleJson(event.message);
    else if (event.kind === 'binary') handleBinary(event.from, event.bytes);
    else if (event.kind === 'ping') handlePing(event.roundTripMs);
    else if (event.kind === 'closed') Object.assign(state, { status: 'closed', reason: event.reason });
  }

  /** Applies a lobby change and tells the room at once; only in the lobby. */
  const change =
    <T extends unknown[]>(apply: (...args: T) => void) =>
    (...args: T): void => {
      if (state.status !== 'lobby') return;
      apply(...args);
      sendEntry();
    };

  return {
    get view(): ClientView {
      return { status: state.status, reason: state.reason, lobby: lobby.view, session: state.session?.view ?? null };
    },
    get match() {
      return state.session?.match ?? null;
    },
    tick(intent) {
      for (const event of connection.poll()) {
        if (!isOpen()) break;
        handle(event);
      }
      const { session } = state;
      if (!isOpen() || session === null) return;
      if (!isMatchOver()) session.tick(intent);
      followSession(session);
    },
    setPick: change(lobby.setPick),
    setReady: change(lobby.setReady),
    setOptions: change(lobby.setOptions),
    start(seed) {
      if (!isOpen()) return;
      const start = lobby.buildStart(seed);
      if (state.status !== 'lobby') throw new Error(`start: this peer is ${state.status}, not in the lobby`);
      connection.send(start);
      handleStart(start, lobby.view.you);
    },
    readyForNext() {
      state.session?.readyForNext();
    },
    setAway(away) {
      state.away = away;
      state.session?.setAway(away);
    },
    backToLobby() {
      if (state.status !== 'playing' || !isMatchOver()) return;
      sendEnd();
      state.session = null;
      state.opponent = null;
      state.status = 'lobby';
      lobby.resetReady();
      sendEntry();
    },
    leave() {
      if (isOpen()) close('left');
    },
  };
}
