/**
 * One online match as one browser runs it: the local board live, the opponent's as a replica
 * advanced only by their frames, and each game decided from what both sides sent (see
 * `session-result.ts`), so both screens agree however the messages cross.
 *
 * Every local lock goes out as a `lock` frame and every local end as a `finish` frame, on the tick
 * it happens. Hearing the opponent's finish while not finished freezes the local board and sends a
 * `yield`. A `watermark` goes out after `WATERMARK_TICKS` with no other frame. The opponent's tab
 * hidden for `AWAY_CLAIM_TICKS`, or no frame from them for `SILENT_CLAIM_TICKS`, makes a side that
 * has sent nothing this game freeze and claim; the claim stands only once the other concedes. An
 * answer left owed for `KICK_AFTER_TICKS` sets `wantsKick`. Junk needs no message: the match
 * routes each seat's outbox to the other, and every record says how many batches its board had
 * landed. Ticks are the only clock.
 */
import type { EventSink } from '@arcade/core';
import { difficulty } from '../logic/difficulty.ts';
import type { GameEvent } from '../logic/events.ts';
import { createMatch, endGame, endMatch, type MatchConfig, nextGame, stepMatch } from '../logic/match.ts';
import type { Playfield } from '../logic/playfield.ts';
import { type ApplyResult, applyFinish, applyMove } from '../logic/replica.ts';
import { type FinishRecord, type Intent, NO_INTENT } from '../logic/types.ts';
import { decodeFrame, encodeFinish, encodeLock, encodeWatermark, encodeYield, type Frame } from './codec.ts';
import type { CreateSession, GameResult, OnlineSeat, SessionView, StartInfo } from './contracts.ts';
import { type ClaimReason, type OutgoingMessage, parseSessionMessage, type SessionMessage } from './messages.ts';
import { decideGame, hasSpoken, NO_FACTS, type SideFacts } from './session-result.ts';

/** Game wins that take an online match. */
export const WINS_NEEDED = 3;
/** Ticks with no other frame sent before a watermark goes out. */
export const WATERMARK_TICKS = 120;
/** Ticks the opponent's tab may stay hidden during a game before the game is claimed. */
export const AWAY_CLAIM_TICKS = 180;
/** Ticks with no frame from the opponent during a game before the game is claimed. */
export const SILENT_CLAIM_TICKS = 480;
/**
 * Ticks a claim, a finish the opponent is overdue to answer, or a `next` owed after a claim win
 * may wait before the session asks for the opponent to be removed.
 */
export const KICK_AFTER_TICKS = 300;

/** The session's mutable state; `view` is what the engine reads. */
interface State {
  view: SessionView;
  /** What each seat has sent for the current game. */
  facts: [SideFacts, SideFacts];
  /** The current game's result once decided. It is final. */
  decided: GameResult | null;
  /** Ticks this session has been stepped. */
  tick: number;
  quietTicks: number;
  silentTicks: number;
  awayTicks: number;
  /** Ticks spent waiting for an answer the opponent owes. */
  owedTicks: number;
  localAway: boolean;
}

function otherSeat(seat: OnlineSeat): OnlineSeat {
  return seat === 0 ? 1 : 0;
}

/** The tick counters every game starts from. */
const GAME_COUNTERS = { quietTicks: 0, silentTicks: 0, awayTicks: 0, owedTicks: 0 };

function freshFacts(): [SideFacts, SideFacts] {
  return [{ ...NO_FACTS }, { ...NO_FACTS }];
}

/** The versus match a start describes, with the opponent's seat a replica. */
function matchConfig(start: StartInfo, remoteSeat: OnlineSeat): MatchConfig {
  return {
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
  };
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
      wantsKick: false,
    },
    facts: freshFacts(),
    decided: null,
    tick: 0,
    ...GAME_COUNTERS,
    localAway: false,
  };
  const { view } = state;
  const local = () => state.facts[localSeat];
  const remote = () => state.facts[remoteSeat];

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
    local().finish = { outcome: event.finish.outcome, tick: event.finish.tick };
  }

  const sink: EventSink<GameEvent> = {
    emit(event) {
      events.emit(event);
      if (event.seat === localSeat) onLocalEvent(event);
    },
  };

  const match = createMatch(matchConfig(start, remoteSeat), sink);
  const board = (seat: OnlineSeat): Playfield => match.seats[seat] as Playfield;
  const inGame = () => view.status === 'playing' || view.status === 'deciding';
  const stopped = () => view.status === 'over' || view.status === 'desync';

  function syncView(): void {
    view.wins = [match.wins[0] ?? 0, match.wins[1] ?? 0];
    view.winner = match.winner as OnlineSeat | null;
    if (match.status === 'over') view.status = 'over';
    else if (match.status === 'between') view.status = 'between';
  }

  /** Decides the game once the facts settle it; until then the local side plays or waits. */
  function refresh(): void {
    if (state.decided || !inGame()) return;
    const result = decideGame(state.facts);
    if (!result) {
      view.status = hasSpoken(local()) ? 'deciding' : 'playing';
      return;
    }
    state.decided = result;
    view.result = result;
    endGame(match, result.winner);
    syncView();
  }

  function claim(reason: ClaimReason): void {
    local().claim = reason;
    sendMessage({ type: 'claim', game: view.game, reason });
    refresh();
  }

  /** Counts towards a kick while the opponent owes an answer, and raises `wantsKick` when it runs out. */
  function owe(owed: boolean): void {
    state.owedTicks = owed ? state.owedTicks + 1 : 0;
    if (state.owedTicks >= KICK_AFTER_TICKS) view.wantsKick = true;
  }

  /**
   * Counts the ticks the opponent has been hidden or quiet. When either runs out, a side that has
   * sent nothing claims; a side that has finished cannot, so it starts the kick count instead.
   */
  function watchOpponent(): void {
    state.silentTicks += 1;
    if (view.opponentAway) state.awayTicks += 1;
    const away = state.awayTicks >= AWAY_CLAIM_TICKS;
    const overdue = away || state.silentTicks >= SILENT_CLAIM_TICKS;
    if (overdue && !hasSpoken(local())) claim(away ? 'away' : 'silent');
    owe(local().claim !== null || (local().finish !== null && overdue));
  }

  /** After a claim win, the opponent owes a `next` once the local player has asked for one. */
  function watchNext(): void {
    const claimWon =
      state.decided?.winner === localSeat && (state.decided.reason === 'away' || state.decided.reason === 'silent');
    owe(claimWon && view.nextReady[localSeat] && !view.nextReady[remoteSeat]);
  }

  function startNextGameWhenBothReady(): void {
    if (view.status !== 'between' || !view.nextReady[0] || !view.nextReady[1]) return;
    nextGame(match);
    Object.assign(state, { facts: freshFacts(), decided: null, ...GAME_COUNTERS });
    Object.assign(view, { game: match.game, nextReady: [false, false], status: 'playing', wantsKick: false });
  }

  /** Applies a record to the replica; anything but a clean apply stops the match. */
  function applied(result: ApplyResult): boolean {
    if (!result.ok) view.status = 'desync';
    return result.ok;
  }

  /** The opponent finished: a side that has not finished yields, dropping any claim of its own. */
  function onRemoteFinish(record: FinishRecord): void {
    if (!applied(applyFinish(board(remoteSeat), record))) return;
    remote().finish = { outcome: record.outcome, tick: record.tick };
    if (!local().finish && !local().yielded && !local().conceded) {
      local().yielded = true;
      sendFrame(encodeYield(board(localSeat).tick));
    }
    refresh();
  }

  function onFrame(frame: Frame): void {
    state.silentTicks = 0;
    if (frame.kind === 'lock') applied(applyMove(board(remoteSeat), frame.record));
    else if (frame.kind === 'finish') onRemoteFinish(frame.record);
    else if (frame.kind === 'yield') {
      remote().yielded = true;
      refresh();
    }
  }

  /** A claim against a side that has sent nothing this game is conceded; otherwise it waits on the table. */
  function onClaim(reason: ClaimReason): void {
    remote().claim = reason;
    if (inGame() && !hasSpoken(local())) {
      local().conceded = true;
      sendMessage({ type: 'concede', game: view.game });
    }
    refresh();
  }

  function onMessage(message: SessionMessage): void {
    if (message.type === 'next') {
      view.nextReady[remoteSeat] = true;
      startNextGameWhenBothReady();
    } else if (message.type === 'away') {
      view.opponentAway = message.away;
      if (!message.away) state.awayTicks = 0;
    } else if (message.type === 'claim') {
      onClaim(message.reason);
    } else {
      remote().conceded = true;
      refresh();
    }
  }

  return {
    match,
    get view() {
      return view;
    },
    tick(intent: Intent): void {
      if (view.status === 'between') watchNext();
      if (!inGame()) return;
      state.tick += 1;
      state.quietTicks += 1;
      // A side that has finished or claimed waits with its board frozen.
      if (view.status === 'playing') stepMatch(match, localSeat === 0 ? [intent, NO_INTENT] : [NO_INTENT, intent]);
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
      if (parsed) onMessage(parsed);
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
