/**
 * The seams of online play, so the session, the lobby client and the engine can be built apart.
 * Each browser runs its own playfield live and a replica of the opponent's, advanced only by the
 * opponent's records. Timers count logic ticks; nothing here reads a clock.
 */
import type { EventSink } from '@arcade/core';
import type { DifficultyId } from '../logic/difficulty.ts';
import type { GameEvent } from '../logic/events.ts';
import type { Match } from '../logic/match.ts';
import type { Intent, Pace } from '../logic/types.ts';
import type { PairPose } from './pose.ts';
import type { CloseReason, RoomConnection } from './transport/types.ts';

/** A seat of an online match: the host is always seat 0. */
export type OnlineSeat = 0 | 1;

/** What the host's `start` settles for the whole match. */
export interface StartInfo {
  seed: number;
  pace: Pace;
  evenItOut: boolean;
  /** The peer id sitting at each seat. */
  peers: [number, number];
  /** Each seat's difficulty for the first game. */
  picks: [DifficultyId, DifficultyId];
}

/**
 * How one game ended. `away` (the loser's tab was hidden for 3 seconds), `silent` (nothing heard
 * for 8 seconds) and `left` are wins by claim; `draw` has no winner and the game replays.
 */
export interface GameResult {
  winner: OnlineSeat | null;
  reason: 'cleared' | 'toppedOut' | 'draw' | 'away' | 'silent' | 'left';
}

/**
 * `playing` steps the local board; `deciding` has sent a finish or a claim and waits for the other
 * side's answer (a finish, yield or concede); `between` shows a result and waits for both players;
 * `over` has a match winner; `desync` means the opponent's frames no longer fit the local replica
 * of their board (see `DesyncReason`) and the match cannot go on.
 */
export type SessionStatus = 'playing' | 'deciding' | 'between' | 'over' | 'desync';

/**
 * Why a session went out of sync: `hash` (a lock or finish left the replica with a different
 * board from the sender's), `order` (a record that does not follow on from the last one applied),
 * `placement` (a lock where a pair cannot rest), or `frame` (binary that does not decode).
 */
export type DesyncReason = 'hash' | 'order' | 'placement' | 'frame';

/** What the engine draws of a session. */
export interface SessionView {
  status: SessionStatus;
  localSeat: OnlineSeat;
  /** The index of the current game, from 0. */
  game: number;
  wins: [number, number];
  /** The last finished game's result, or null before any. */
  result: GameResult | null;
  /** The match winner once `status` is `over`. */
  winner: OnlineSeat | null;
  /** The opponent's tab is hidden; they forfeit the game if it stays so. */
  opponentAway: boolean;
  /** The rival's latest falling placement for the piece their replica is waiting to lock. */
  rivalPair: PairPose | null;
  /** Which seats have asked for the next game while `between`. */
  nextReady: [boolean, boolean];
  /**
   * The opponent has left a claim or a finish unanswered, or a `next` after a claim win, for too
   * long: the owner should ask the room to remove them (`kick`), whose `left` ends the match.
   */
  wantsKick: boolean;
  /** Why `status` became `desync`, or null while it has not. */
  desyncReason: DesyncReason | null;
}

/** Where a session sends its messages: JSON objects or binary frames. */
export interface SessionPort {
  send(message: object | Uint8Array): void;
}

/** One online match from the host's `start` to its last game. */
export interface OnlineSession {
  /** A versus match whose local seat is live and whose other seat is a replica. */
  readonly match: Match;
  readonly view: SessionView;
  /** Steps the local board one tick with the player's intent and sends what that tick produced. */
  tick(intent: Intent): void;
  /** A binary frame from the opponent: a lock, a finish, a yield, a watermark or a pose. */
  receiveBinary(bytes: Uint8Array): void;
  /** A relayed JSON message from the opponent, not yet validated. */
  receiveJson(message: unknown): void;
  /** The opponent left the room: the local seat wins the game in progress and the match. */
  opponentLeft(): void;
  /** The local player asks for the next game; it starts once both have. */
  readyForNext(): void;
  /** The local tab was hidden or shown. */
  setAway(away: boolean): void;
}

/**
 * Builds the session for a started match. `warn` hears, once each, a desync's details and the
 * first malformed message dropped; left out, they go unreported.
 */
export type CreateSession = (
  start: StartInfo,
  localSeat: OnlineSeat,
  port: SessionPort,
  events: EventSink<GameEvent>,
  warn?: (message: string) => void,
) => OnlineSession;

/** One peer in the room's lobby. */
export interface LobbyPeer {
  id: number;
  you: boolean;
  host: boolean;
  /** One of the two who will play: the two lowest peer ids. Anyone else is watching the door. */
  player: boolean;
  pick: DifficultyId;
  ready: boolean;
  /** Round trip to the room in milliseconds, or null before the first ping. */
  ping: number | null;
}

/** The room before and between matches. */
export interface LobbyView {
  you: number;
  host: number;
  peers: LobbyPeer[];
  /** The host's choices for the match. */
  pace: Pace;
  evenItOut: boolean;
  /**
   * You are the host, there are two players and both are ready, and the room is in its lobby phase
   * (not still running the last match).
   */
  canStart: boolean;
}

/** Why the client is closed: the connection's close reason, including `full` for a room whose two seats are taken. */
export type ClientCloseReason = CloseReason;

/** What the engine draws of the whole online flow. */
export interface ClientView {
  status: 'connecting' | 'lobby' | 'playing' | 'closed';
  reason: ClientCloseReason | null;
  lobby: LobbyView;
  session: SessionView | null;
}

/** What a client is built from. */
export interface ClientOptions {
  connection: RoomConnection;
  /** The local player's starting choices. */
  pick: DifficultyId;
  pace: Pace;
  evenItOut: boolean;
  createSession: CreateSession;
  events: EventSink<GameEvent>;
  warn(message: string): void;
}

/** The one object the engine talks to for online play: connect, lobby, match, lobby again. */
export interface OnlineClient {
  readonly view: ClientView;
  /** The session's match while `playing`, else null. */
  readonly match: Match | null;
  /** Once per logic tick: drains the connection, then steps the session with the intent. */
  tick(intent: Intent): void;
  setPick(pick: DifficultyId): void;
  setReady(ready: boolean): void;
  /** Host only; ignored from anyone else. */
  setOptions(pace: Pace, evenItOut: boolean): void;
  /**
   * Host only: starts the match with this seed.
   *
   * @throws {Error} When `view.lobby.canStart` is false.
   */
  start(seed: number): void;
  readyForNext(): void;
  setAway(away: boolean): void;
  /** After the match is over: sends `end` and returns to the lobby for a rematch. */
  backToLobby(): void;
  leave(): void;
}
