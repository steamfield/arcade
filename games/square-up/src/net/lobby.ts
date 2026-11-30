/**
 * What one peer knows about its room between matches: who is in it, in join order, what each
 * picked, who is ready and the host's pace and even it out. The two lowest peer ids are the
 * players. The host's copy also builds the match start. Pure state: the client feeds it messages
 * and sends what `mine` returns.
 */
import type { RoomMessage, RoomPhase } from '@arcade/api/protocol';
import { DIFFICULTY_IDS, type DifficultyId } from '../logic/difficulty.ts';
import type { Pace } from '../logic/types.ts';
import type { LobbyPeer, LobbyView } from './contracts.ts';
import { type LobbyMessage, MAX_PING_MS, type RelayedLobbyMessage, type StartMessage } from './lobby-messages.ts';

/** What a lobby starts from: this peer's own pick and, should it be host, the match options. */
export interface LobbyOptions {
  pick: DifficultyId;
  pace: Pace;
  evenItOut: boolean;
}

/** One peer's lobby. */
export interface Lobby {
  readonly view: LobbyView;
  /**
   * Takes a message from the room or a relayed lobby message. Messages about peers this lobby does
   * not know are ignored. Returns true when this peer's own entry changed and should be sent again.
   */
  apply(message: RoomMessage | RelayedLobbyMessage): boolean;
  /** Sets this peer's pick; a change clears its ready. */
  setPick(pick: DifficultyId): void;
  /** Sets this peer's measured round trip in milliseconds. */
  setPing(ms: number): void;
  setReady(ready: boolean): void;
  /** Sets the match options; a change clears this peer's ready. Has no effect unless this peer is host. */
  setOptions(pace: Pace, evenItOut: boolean): void;
  /** Unreadies everyone, as when a match ends. */
  resetReady(): void;
  /** The lobby message this peer should send now. A host's carries the options. */
  mine(): LobbyMessage;
  /**
   * The start message for the two players, the host at seat 0.
   *
   * @throws {Error} Whenever `view.canStart` is false, naming the condition that failed.
   */
  buildStart(seed: number): StartMessage;
}

/** A peer's pick, ping and readiness as its lobby messages last gave them. */
interface PeerEntry {
  pick: DifficultyId;
  ping: number | null;
  ready: boolean;
}

/** Players in a match. */
const PLAYERS = 2;
/** How a peer that has sent no lobby message yet is shown. */
const UNKNOWN_PEER: PeerEntry = { pick: DIFFICULTY_IDS[0], ping: null, ready: false };

/** A lobby for a peer that has just connected and not yet been welcomed. */
export function createLobby(options: LobbyOptions): Lobby {
  let you = 0;
  let host = 0;
  let phase: RoomPhase = 'lobby';
  let joinOrder: number[] = [];
  let pace = options.pace;
  let evenItOut = options.evenItOut;
  const own: PeerEntry = { pick: options.pick, ping: null, ready: false };
  const others = new Map<number, PeerEntry>();

  const isHost = (): boolean => you !== 0 && you === host;
  const entryOf = (id: number): PeerEntry => (id === you ? own : (others.get(id) ?? UNKNOWN_PEER));
  const players = (): number[] => [...joinOrder].sort((a, b) => a - b).slice(0, PLAYERS);

  /** Takes the host's options; true when they changed and this peer's ready was cleared with them. */
  function adoptOptions(message: Extract<RelayedLobbyMessage, { type: 'lobby' }>): boolean {
    const nextPace = message.pace ?? pace;
    const nextEven = message.evenItOut ?? evenItOut;
    if (nextPace === pace && nextEven === evenItOut) return false;
    pace = nextPace;
    evenItOut = nextEven;
    const wasReady = own.ready;
    own.ready = false;
    return wasReady;
  }

  function applyLobbyMessage(message: Extract<RelayedLobbyMessage, { type: 'lobby' }>): boolean {
    others.set(message.from, { pick: message.pick, ping: message.ping, ready: message.ready });
    return message.from === host && adoptOptions(message);
  }

  function applyMessage(message: RoomMessage | RelayedLobbyMessage): boolean {
    switch (message.type) {
      case 'welcome':
        you = message.you;
        host = message.host;
        phase = message.phase;
        joinOrder = [...message.peers];
        return false;
      case 'joined':
        if (!joinOrder.includes(message.peer)) joinOrder.push(message.peer);
        host = message.host;
        return false;
      case 'left':
        if (!joinOrder.includes(message.peer)) return false;
        joinOrder = joinOrder.filter((id) => id !== message.peer);
        others.delete(message.peer);
        host = message.host;
        return false;
      case 'phase':
        phase = message.phase;
        return false;
      case 'lobby':
        return joinOrder.includes(message.from) && applyLobbyMessage(message);
      // The room moves the phase for a start and an end; the lobby needs nothing else from them.
      case 'start':
      case 'end':
        return false;
    }
  }

  function peerView(id: number): LobbyPeer {
    return { id, you: id === you, host: id === host, player: players().includes(id), ...entryOf(id) };
  }

  /** Why this peer cannot start a match now, or null when it can. */
  function startBlocker(): string | null {
    if (!isHost()) return `peer ${you} is not host (host is ${host})`;
    if (phase !== 'lobby') return 'the room is in a match';
    const playing = players();
    const ready = playing.filter((id) => entryOf(id).ready).length;
    if (playing.length < PLAYERS || ready < PLAYERS) return `a match needs ${PLAYERS} ready players, ${ready} ready`;
    return null;
  }

  function buildStart(seed: number): StartMessage {
    const blocker = startBlocker();
    if (blocker !== null) throw new Error(`buildStart: ${blocker}`);
    const [first, second] = players() as [number, number];
    return {
      type: 'start',
      slots: { [String(first)]: 0, [String(second)]: 1 },
      seed,
      pace,
      evenItOut,
      picks: [entryOf(first).pick, entryOf(second).pick],
    };
  }

  return {
    get view(): LobbyView {
      return { you, host, peers: joinOrder.map(peerView), pace, evenItOut, canStart: startBlocker() === null };
    },
    apply: applyMessage,
    setPick(pick) {
      if (pick === own.pick) return;
      own.pick = pick;
      own.ready = false;
    },
    setPing(ms) {
      own.ping = Math.min(MAX_PING_MS, Math.max(0, Math.round(ms)));
    },
    setReady(ready) {
      own.ready = ready;
    },
    setOptions(nextPace, nextEven) {
      if (!isHost() || (nextPace === pace && nextEven === evenItOut)) return;
      pace = nextPace;
      evenItOut = nextEven;
      own.ready = false;
    },
    resetReady() {
      own.ready = false;
      for (const entry of others.values()) entry.ready = false;
    },
    mine() {
      const message: LobbyMessage = { type: 'lobby', pick: own.pick, ready: own.ready, ping: own.ping };
      return isHost() ? { ...message, pace, evenItOut } : message;
    },
    buildStart,
  };
}
