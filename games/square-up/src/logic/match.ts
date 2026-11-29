/**
 * A match: one or two seats played through a run of games. Solo is a match with one seat whose
 * "games" are levels. The match steps its seats, carries junk between them and decides who won.
 */
import type { EventSink } from '@arcade/core';
import type { Handicap } from './difficulty.ts';
import type { GameEvent } from './events.ts';
import type { Playfield } from './playfield.ts';
import type { Intent, Pace } from './types.ts';

/** What a match is built from. */
export interface MatchConfig {
  mode: 'solo' | 'versus';
  seed: number;
  pace: Pace;
  /** One starting handicap per seat. */
  seats: Handicap[];
  /** Game wins that take a versus match. Ignored in solo. */
  winsNeeded: number;
  /** Versus: after each game the winner moves one difficulty step up. */
  evenItOut: boolean;
}

/** `playing` steps the seats, `between` waits for `nextGame`, `over` is final. */
export type MatchStatus = 'playing' | 'between' | 'over';

/** The whole match state. */
export interface Match {
  readonly config: MatchConfig;
  readonly events: EventSink<GameEvent>;
  seats: Playfield[];
  /** Each seat's handicap for the current game; solo's level rises here. */
  handicaps: Handicap[];
  /** The index of the current game or level, from 0. */
  game: number;
  /** Games won per seat. */
  wins: number[];
  status: MatchStatus;
  /** The winner of the game just finished, or null for a draw or in solo. */
  lastWinner: number | null;
  /** The match winner once `status` is `over` in versus. */
  winner: number | null;
  /** Ticks stepped while `playing`. */
  tick: number;
}

/**
 * A match on its first game, every seat's playfield built and `level.started` emitted per seat.
 *
 * @throws {Error} When the seat count does not fit the mode (one for solo, two for versus).
 */
export function createMatch(_config: MatchConfig, _events: EventSink<GameEvent>): Match {
  throw new Error('createMatch: not implemented');
}

/**
 * Advances every seat one tick with its intent, moves junk from each outbox to the other seat's
 * inbox, and ends the game when a seat clears its board or tops out. Does nothing unless `playing`.
 */
export function stepMatch(_match: Match, _intents: readonly Intent[]): void {
  throw new Error('stepMatch: not implemented');
}

/**
 * From `between`, starts solo's next level or versus's next game with fresh boards and a new
 * sequence. Does nothing in any other status.
 */
export function nextGame(_match: Match): void {
  throw new Error('nextGame: not implemented');
}
