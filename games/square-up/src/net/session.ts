/**
 * One online match as one browser runs it: the local board live, the opponent's as a replica
 * advanced only by their frames, and each game decided from what both sides sent (see
 * `session-result.ts`), so both screens agree however the messages cross.
 *
 * Every local lock goes out as a `lock` frame and every local end as a `finish` frame, on the tick
 * it happens. Hearing the opponent's finish while still playing freezes the local board and sends
 * a `yield`. A `watermark` goes out after `WATERMARK_TICKS` with no other frame. The opponent's tab
 * hidden for `AWAY_CLAIM_TICKS`, or no frame from them for `SILENT_CLAIM_TICKS`, sends a claim.
 * Junk needs no message: the match routes each seat's outbox to the other, and every record says
 * how many batches its board had landed. Ticks are the only clock.
 */
import type { EventSink } from '@arcade/core';
import { difficulty } from '../logic/difficulty.ts';
import type { GameEvent } from '../logic/events.ts';
import { createMatch, endGame, endMatch, nextGame, stepMatch } from '../logic/match.ts';
import type { Playfield } from '../logic/playfield.ts';
import { type ApplyResult, applyFinish, applyMove } from '../logic/replica.ts';
import { type Intent, NO_INTENT } from '../logic/types.ts';
import { decodeFrame, encodeFinish, encodeLock, encodeWatermark, encodeYield, type Frame } from './codec.ts';
import type { CreateSession, GameResult, OnlineSeat, SessionView } from './contracts.ts';
import { type ClaimReason, type OutgoingMessage, parseSessionMessage } from './messages.ts';
import { decideGame, hasSpoken, NO_FACTS, type SideFacts } from './session-result.ts';

/** Game wins that take an online match. */
export const WINS_NEEDED = 3;
/** Ticks with no other frame sent before a watermark goes out. */
export const WATERMARK_TICKS = 120;
/** Ticks the opponent's tab may stay hidden during a game before the game is claimed. */
export const AWAY_CLAIM_TICKS = 180;
/** Ticks with no frame from the opponent during a game before the game is claimed. */
export const SILENT_CLAIM_TICKS = 480;

/** The session's mutable state; `view` is what the engine reads. */
interface State {
  view: SessionView;
  /** What each seat has sent for the current game. */
  facts: [SideFacts, SideFacts];
  /** The current game's result once decided; a claim win may still give way to a crossed finish. */
  decided: GameResult | null;
  /** Ticks this session has been stepped. */
  tick: number;
  quietTicks: number;
  silentTicks: number;
  awayTicks: number;
  localAway: boolean;
}

function otherSeat(seat: OnlineSeat): OnlineSeat {
  return seat === 0 ? 1 : 0;
}

function freshFacts(): [SideFacts, SideFacts] {
  return [{ ...NO_FACTS }, { ...NO_FACTS }];
}

function sameResult(a: GameResult | null, b: GameResult): boolean {
  return a !== null && a.winner === b.winner && a.reason === b.reason;
}

/** Builds the session for a started match; see `CreateSession`. */
export const createSession: CreateSession = (start, localSeat, port, events) => {
  const remoteSeat = otherSeat(localSeat);
  const opponentPeer = start.peers[remoteSeat];
  const state: State = {
    view: {
      status: 'playing',
      localSeat,
      game: 0,
      wins: [0, 0],
      result: null,
      winner: null,
      opponentAway: false,
      nextReady: [false, false],
    },
    facts: freshFacts(),
    decided: null,
    tick: 0,
    quietTicks: 0,
    silentTicks: 0,
    awayTicks: 0,
    localAway: false,
  };
  const { view } = state;

  function sendFrame(bytes: Uint8Array): void {
    port.send(bytes);
    state.quietTicks = 0;
  }

  function sendMessage(message: OutgoingMessage): void {
    port.send(message);
  }

  /** Turns the local board's locks and end into frames as they happen. */
  function onLocalEvent(event: GameEvent): void {
    if (event.type === 'move.settled') sendFrame(encodeLock(event.record));
    if (event.type !== 'playfield.cleared' && event.type !== 'playfield.toppedOut') return;
    sendFrame(encodeFinish(event.finish));
    state.facts[localSeat].finish = { outcome: event.finish.outcome, tick: event.finish.tick };
  }

  const sink: EventSink<GameEvent> = {
    emit(event) {
      events.emit(event);
      if (event.seat === localSeat) onLocalEvent(event);
    },
  };

  const match = createMatch(
    {
      mode: 'versus',
      seed: start.seed,
      pace: start.pace,
      seats: start.picks.map((pick) => {
        const { level, speed } = difficulty(pick);
        return { level, speed };
      }),
      winsNeeded: WINS_NEEDED,
      evenItOut: start.evenItOut,
      replicaSeats: [remoteSeat],
    },
    sink,
  );
  const board = (seat: OnlineSeat): Playfield => match.seats[seat] as Playfield;

  function inGame(): boolean {
    return view.status === 'playing' || view.status === 'deciding';
  }

  function stopped(): boolean {
    return view.status === 'over' || view.status === 'desync';
  }

  function syncView(): void {
    view.wins = [match.wins[0] ?? 0, match.wins[1] ?? 0];
    view.winner = match.winner as OnlineSeat | null;
    if (match.status === 'over') view.status = 'over';
    else if (match.status === 'between') view.status = 'between';
  }

  /** Decides the game from the facts so far, or redecides it when a crossed message changed them. */
  function refresh(): void {
    const result = decideGame(state.facts);
    if (!result) {
      view.status = state.facts[localSeat].finish ? 'deciding' : 'playing';
      return;
    }
    if (sameResult(state.decided, result)) return;
    state.decided = result;
    view.result = result;
    endGame(match, result.winner);
    syncView();
  }

  function claim(reason: ClaimReason): void {
    state.facts[localSeat].claim = reason;
    sendMessage({ type: 'claim', game: view.game, reason });
    refresh();
  }

  /** Counts the ticks the opponent has been hidden or quiet, and claims the game when either runs out. */
  function watchOpponent(): void {
    state.silentTicks += 1;
    if (view.opponentAway) state.awayTicks += 1;
    if (state.awayTicks >= AWAY_CLAIM_TICKS) claim('away');
    else if (state.silentTicks >= SILENT_CLAIM_TICKS) claim('silent');
  }

  function startNextGameWhenBothReady(): void {
    if (view.status !== 'between' || !view.nextReady[0] || !view.nextReady[1]) return;
    nextGame(match);
    Object.assign(state, { facts: freshFacts(), decided: null, quietTicks: 0, silentTicks: 0, awayTicks: 0 });
    view.game = match.game;
    view.nextReady = [false, false];
    view.status = 'playing';
  }

  /** Applies a record to the replica; anything but a clean apply stops the match. */
  function applied(result: ApplyResult): boolean {
    if (!result.ok) view.status = 'desync';
    return result.ok;
  }

  function onRemoteFinish(record: Extract<Frame, { kind: 'finish' }>['record']): void {
    if (!applied(applyFinish(board(remoteSeat), record))) return;
    state.facts[remoteSeat].finish = { outcome: record.outcome, tick: record.tick };
    if (!hasSpoken(state.facts[localSeat])) {
      state.facts[localSeat].yielded = true;
      sendFrame(encodeYield(board(localSeat).tick));
    }
    refresh();
  }

  function onFrame(frame: Frame): void {
    state.silentTicks = 0;
    if (frame.kind === 'lock') applied(applyMove(board(remoteSeat), frame.record));
    else if (frame.kind === 'finish') onRemoteFinish(frame.record);
    else if (frame.kind === 'yield') {
      state.facts[remoteSeat].yielded = true;
      refresh();
    }
  }

  return {
    match,
    get view() {
      return view;
    },
    tick(intent: Intent): void {
      if (!inGame()) return;
      state.tick += 1;
      state.quietTicks += 1;
      const intents = localSeat === 0 ? [intent, NO_INTENT] : [NO_INTENT, intent];
      stepMatch(match, intents);
      refresh();
      if (!inGame()) return;
      watchOpponent();
      if (inGame() && state.quietTicks >= WATERMARK_TICKS) sendFrame(encodeWatermark(state.tick));
    },
    receiveBinary(bytes: Uint8Array): void {
      if (stopped()) return;
      const frame = decodeFrame(bytes);
      if (frame) onFrame(frame);
      else view.status = 'desync';
    },
    receiveJson(message: unknown): void {
      if (stopped()) return;
      const parsed = parseSessionMessage(message, { game: view.game, from: opponentPeer });
      if (!parsed) return;
      if (parsed.type === 'next') {
        view.nextReady[remoteSeat] = true;
        startNextGameWhenBothReady();
      } else if (parsed.type === 'away') {
        view.opponentAway = parsed.away;
        if (!parsed.away) state.awayTicks = 0;
      } else {
        state.facts[remoteSeat].claim = parsed.reason;
        refresh();
      }
    },
    opponentLeft(): void {
      if (stopped()) return;
      endMatch(match, localSeat);
      view.result = { winner: localSeat, reason: 'left' };
      syncView();
    },
    readyForNext(): void {
      if (view.status !== 'between' || view.nextReady[localSeat]) return;
      view.nextReady[localSeat] = true;
      sendMessage({ type: 'next', game: view.game });
      startNextGameWhenBothReady();
    },
    setAway(away: boolean): void {
      if (stopped() || away === state.localAway) return;
      state.localAway = away;
      sendMessage({ type: 'away', game: view.game, away });
    },
  };
};
