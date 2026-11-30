/**
 * A match: one or two seats played through a run of games. Solo is a match with one seat whose
 * "games" are levels. The match steps its seats, carries junk between them and decides who won.
 */
import type { EventSink } from '@arcade/core';
import { type Handicap, stepUp } from './difficulty.ts';
import type { GameEvent } from './events.ts';
import { createPlayfield, type Playfield, stepPlayfield } from './playfield.ts';
import { streamSeeds } from './seeds.ts';
import { type Intent, NO_INTENT, type Pace } from './types.ts';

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
  /**
   * Seats whose playfield copies another browser's board, advanced only by its records. A match
   * with any never ends a game itself: its owner decides each game with `endGame`.
   */
  replicaSeats?: readonly number[];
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

const SEATS_FOR_MODE: Record<MatchConfig['mode'], number> = { solo: 1, versus: 2 };

/** Builds every seat's playfield for the current game and emits `level.started` for each. */
function startGame(match: Match, carriedScores: readonly number[]): void {
  match.seats = match.handicaps.map((handicap, seat) => {
    match.events.emit({ type: 'level.started', seat, level: handicap.level });
    const seeds = streamSeeds(match.config.seed, match.game, seat, handicap.level);
    const replica = match.config.replicaSeats?.includes(seat) ? { replica: true } : {};
    return createPlayfield(
      { seat, ...handicap, pace: match.config.pace, ...seeds, score: carriedScores[seat] ?? 0, ...replica },
      match.events,
    );
  });
  match.status = 'playing';
}

/**
 * A match on its first game, every seat's playfield built and `level.started` emitted per seat.
 *
 * @throws {Error} When the seat count does not fit the mode (one for solo, two for versus).
 */
export function createMatch(config: MatchConfig, events: EventSink<GameEvent>): Match {
  const expected = SEATS_FOR_MODE[config.mode];
  if (config.seats.length !== expected) {
    throw new Error(`createMatch: ${config.mode} needs ${expected} seat(s), got ${config.seats.length}`);
  }
  const match: Match = {
    config,
    events,
    seats: [],
    handicaps: config.seats.map((handicap) => ({ ...handicap })),
    game: 0,
    wins: config.seats.map(() => 0),
    status: 'playing',
    lastWinner: null,
    winner: null,
    tick: 0,
  };
  startGame(match, []);
  return match;
}

/** Hands every outbox to the other seat's inbox in versus; solo has nobody to send to. */
function routeJunk(match: Match): void {
  match.seats.forEach((sender, seat) => {
    const batches = sender.outbox.splice(0);
    if (match.config.mode === 'solo') return;
    const receiverSeat = 1 - seat;
    const receiver = match.seats[receiverSeat] as Playfield;
    for (const batch of batches) {
      receiver.inbox.push(batch);
      match.events.emit({ type: 'junk.queued', seat: receiverSeat, colours: [...batch.colours] });
    }
  });
}

/** Solo: a cleared board waits for the next level, a top-out ends the run. */
function endSoloLevel(match: Match, seat: Playfield): void {
  match.lastWinner = null;
  if (seat.phase === 'cleared') {
    match.status = 'between';
    return;
  }
  match.status = 'over';
  match.events.emit({ type: 'match.ended', seat: 0, winner: null });
}

/**
 * Versus: the game goes to the seat that cleared, or to the other seat when one topped out. When
 * both finish on one tick, a clear beats a top-out, and two of the same outcome are a draw.
 */
function gameWinner(finished: readonly Playfield[]): number | null {
  const clearers = finished.filter((seat) => seat.phase === 'cleared');
  if (clearers.length === 1) return (clearers[0] as Playfield).config.seat;
  if (finished.length !== 1) return null;
  return 1 - (finished[0] as Playfield).config.seat;
}

/** Records a versus game's winner (null for a draw) and moves on to `between` or `over`. */
function endVersusGame(match: Match, winner: number | null): void {
  match.lastWinner = winner;
  // `game.ended` names the winning seat, or seat 0 for a draw.
  match.events.emit({ type: 'game.ended', seat: winner ?? 0, winner });
  if (winner === null) {
    match.status = 'between';
    return;
  }
  match.wins[winner] = (match.wins[winner] ?? 0) + 1;
  if ((match.wins[winner] ?? 0) < match.config.winsNeeded) {
    match.status = 'between';
    return;
  }
  overFor(match, winner);
}

function overFor(match: Match, winner: number): void {
  match.status = 'over';
  match.winner = winner;
  match.events.emit({ type: 'match.ended', seat: winner, winner });
}

/**
 * Advances every seat one tick with its intent, moves junk from each outbox to the other seat's
 * inbox, and ends the game when a seat clears its board or tops out. Replica seats are skipped:
 * only their records advance them. Does nothing unless `playing`.
 */
export function stepMatch(match: Match, intents: readonly Intent[]): void {
  if (match.status !== 'playing') return;
  match.tick += 1;
  match.seats.forEach((seat, index) => {
    if (!seat.config.replica) stepPlayfield(seat, intents[index] ?? NO_INTENT);
  });
  routeJunk(match);
  if (match.config.replicaSeats?.length) return;
  const finished = match.seats.filter((seat) => seat.phase === 'cleared' || seat.phase === 'toppedOut');
  if (finished.length === 0) return;
  if (match.config.mode === 'solo') endSoloLevel(match, finished[0] as Playfield);
  else endVersusGame(match, gameWinner(finished));
}

/** Takes back the verdict of a game that has ended but not yet been followed by `nextGame`. */
function withdrawVerdict(match: Match): void {
  const winner = match.lastWinner;
  if (winner !== null) match.wins[winner] = (match.wins[winner] ?? 0) - 1;
  match.lastWinner = null;
  match.winner = null;
  match.status = 'playing';
}

/**
 * Ends the current versus game with `winner`, or null for a draw, for a match whose games are
 * decided outside it (online, where each browser sees one board live). Called again before
 * `nextGame`, it replaces the earlier verdict, reopening a match that verdict had ended.
 *
 * @throws {Error} When the match is solo.
 */
export function endGame(match: Match, winner: number | null): void {
  if (match.config.mode !== 'versus') throw new Error('endGame: only a versus match has games to decide');
  if (match.status !== 'playing') withdrawVerdict(match);
  endVersusGame(match, winner);
}

/**
 * Ends a versus match early for `winner`, as when the other player leaves: a game in progress
 * counts as theirs, and between games no win is added. Does nothing once the match is over.
 */
export function endMatch(match: Match, winner: number): void {
  if (match.status === 'over') return;
  if (match.status === 'playing') {
    match.lastWinner = winner;
    match.wins[winner] = (match.wins[winner] ?? 0) + 1;
    match.events.emit({ type: 'game.ended', seat: winner, winner });
  }
  overFor(match, winner);
}

/**
 * From `between`, starts solo's next level or versus's next game with fresh boards and a new
 * sequence. Does nothing in any other status.
 */
export function nextGame(match: Match): void {
  if (match.status !== 'between') return;
  match.game += 1;
  if (match.config.mode === 'solo') {
    const [handicap] = match.handicaps as [Handicap];
    match.handicaps = [{ ...handicap, level: handicap.level + 1 }];
    startGame(
      match,
      match.seats.map((seat) => seat.score),
    );
    return;
  }
  const winner = match.lastWinner;
  if (match.config.evenItOut && winner !== null) {
    match.handicaps[winner] = stepUp(match.handicaps[winner] as Handicap);
  }
  startGame(match, []);
}
