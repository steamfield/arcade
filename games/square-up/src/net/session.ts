/**
 * One online match as one browser runs it: the local board live, the opponent's as a replica
 * advanced only by their frames, and each game decided from what both sides sent (see
 * `session-result.ts`), so both screens agree however the messages cross.
 *
 * Every local lock goes out as a `lock` frame and every local end as a `finish` frame, on the tick
 * it happens. Spawns and player movement send throttled `pose` frames, with the rival's fall
 * extrapolated between them. Hearing the opponent's finish while not finished freezes the local
 * board and sends a `yield`. The counters in `session-watch.ts` send watermarks, let a side that
 * has sent nothing claim a game when the opponent stays hidden or silent, and raise `wantsKick`
 * for an answer left owed. `session-next.ts` holds the handshake between games. The match routes
 * each seat's junk outbox to the other, and every record says how many batches its board had landed.
 * Ticks are the only clock.
 */
import type { EventSink } from '@arcade/core';
import type { GameEvent } from '../logic/events.ts';
import { createMatch, endGame, endMatch, nextGame, stepMatch } from '../logic/match.ts';
import { dropRow, fits } from '../logic/pair.ts';
import type { Playfield } from '../logic/playfield.ts';
import { type ApplyResult, applyFinish, applyMove, nextLockIndex } from '../logic/replica.ts';
import { gravityTicks } from '../logic/speed.ts';
import { type FinishRecord, type Intent, type MoveRecord, NO_INTENT, type Placement } from '../logic/types.ts';
import {
  decodeFrame,
  encodeFinish,
  encodeLock,
  encodePose,
  encodeWatermark,
  encodeYield,
  type Frame,
} from './codec.ts';
import type { CreateSession, DesyncReason, GameResult, OnlineSeat, SessionView } from './contracts.ts';
import { type ClaimReason, type OutgoingMessage, parseSessionMessage, type SessionMessage } from './messages.ts';
import { frameProblem, matchConfig, recordProblem } from './online-match.ts';
import { type PairPose, POSE_GAP_TICKS, playerMovedPair } from './pose.ts';
import { preview } from './preview.ts';
import { bothReady, nextOwed, nobodyReady, withReady } from './session-next.ts';
import { decideGame, hasSpoken, NO_FACTS, otherSeat, type SideFacts } from './session-result.ts';
import * as watch from './session-watch.ts';

/** The session's mutable state; `view` is what the engine reads. */
interface State {
  view: SessionView;
  /** What each seat has sent for the current game. */
  facts: [SideFacts, SideFacts];
  /** The current game's result once decided. It is final. */
  decided: GameResult | null;
  /** Ticks this session has been stepped. */
  tick: number;
  watch: watch.Watch;
  lastPoseIndex: number;
  lastPoseTick: number;
  posePending: boolean;
  localAway: boolean;
  /** A malformed message has been warned about; later ones are dropped quietly. */
  warnedMalformed: boolean;
}

function freshFacts(): [SideFacts, SideFacts] {
  return [{ ...NO_FACTS }, { ...NO_FACTS }];
}

/** Builds the session for a started match; see `CreateSession`. */
export const createSession: CreateSession = (start, localSeat, port, events, warn) => {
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
      rivalPair: null,
      nextReady: nobodyReady(),
      wantsKick: false,
      desyncReason: null,
    },
    facts: freshFacts(),
    decided: null,
    tick: 0,
    watch: watch.FRESH_WATCH,
    lastPoseIndex: -1,
    lastPoseTick: Number.NEGATIVE_INFINITY,
    posePending: false,
    localAway: false,
    warnedMalformed: false,
  };
  const { view } = state;
  // Only consulted while a pose is visible. Every accepted pose starts a new fall.
  const rivalFall = { row: 0, tick: 0, interval: 1, restingRow: 0 };
  const local = () => state.facts[localSeat];
  const remote = () => state.facts[remoteSeat];

  function sendFrame(bytes: Uint8Array): void {
    port.send(bytes);
    state.watch = watch.sentFrame(state.watch);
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
    if (!inGame()) view.rivalPair = null;
  }

  /** Stops the match for good, keeping why and saying so once. */
  function desync(reason: DesyncReason, problem: string): void {
    view.status = 'desync';
    view.desyncReason = reason;
    view.rivalPair = null;
    warn?.(`online: out of sync with the opponent in game ${view.game} (${reason}): ${problem}`);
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
    state.watch = watch.oweTick(state.watch, owed);
    if (watch.kickDue(state.watch)) view.wantsKick = true;
  }

  /**
   * Counts the ticks the opponent has been hidden or quiet. When either runs out, a side that has
   * sent nothing claims; a side that has finished cannot, so it starts the kick count instead.
   */
  function watchOpponent(): void {
    state.watch = watch.opponentTick(state.watch, view.opponentAway);
    const overdue = watch.overdueClaim(state.watch);
    if (overdue && !hasSpoken(local())) claim(overdue);
    owe(local().claim !== null || (local().finish !== null && overdue !== null));
  }

  function startNextGameWhenBothReady(): void {
    if (view.status !== 'between' || !bothReady(view.nextReady)) return;
    nextGame(match);
    Object.assign(state, { facts: freshFacts(), decided: null, watch: watch.FRESH_WATCH });
    state.lastPoseIndex = -1;
    state.posePending = false;
    Object.assign(view, {
      game: match.game,
      nextReady: nobodyReady(),
      status: 'playing',
      wantsKick: false,
      rivalPair: null,
    });
  }

  /** Applies a record to the replica; anything but a clean apply stops the match. */
  function applied(result: ApplyResult, kind: 'lock' | 'finish', record: MoveRecord | FinishRecord): boolean {
    if (result.ok) view.rivalPair = null;
    else desync(result.reason, recordProblem(kind, record, result.reason));
    return result.ok;
  }

  /** The opponent finished: a side that has not finished yields, dropping any claim of its own. */
  function onRemoteFinish(record: FinishRecord): void {
    if (!applied(applyFinish(board(remoteSeat), record), 'finish', record)) return;
    remote().finish = { outcome: record.outcome, tick: record.tick };
    if (!local().finish && !local().yielded && !local().conceded) {
      local().yielded = true;
      sendFrame(encodeYield(board(localSeat).tick));
    }
    refresh();
  }

  function takeRivalPose(pose: PairPose): boolean {
    const rival = board(remoteSeat);
    if (!inGame() || remote().finish || pose.index !== nextLockIndex(rival)) return false;
    view.rivalPair = pose;
    rivalFall.row = pose.row;
    rivalFall.tick = state.tick;
    rivalFall.interval = gravityTicks(rival.config.speed, rival.piecesLocked);
    // Junk can make the replica's grid differ from the sender's. Keep clipping an overlapping
    // pose in the view and wait for the next pose or record to correct it.
    rivalFall.restingRow = fits(rival.grid, pose) ? dropRow(rival.grid, pose) : pose.row;
    return true;
  }

  function advanceRivalPose(): void {
    const pose = view.rivalPair;
    if (!pose) return;
    const { row, tick, interval, restingRow } = rivalFall;
    const shownRow = Math.min(row + Math.floor((state.tick - tick) / interval), restingRow);
    if (shownRow !== pose.row) view.rivalPair = { ...pose, row: shownRow };
  }

  function onFrame(frame: Frame): void {
    if (frame.kind === 'pose' && !takeRivalPose(frame.pose)) return;
    state.watch = watch.heardFrame(state.watch);
    if (frame.kind === 'lock') applied(applyMove(board(remoteSeat), frame.record), 'lock', frame.record);
    else if (frame.kind === 'finish') onRemoteFinish(frame.record);
    else if (frame.kind === 'yield') {
      remote().yielded = true;
      refresh();
    }
  }

  function sendLocalPose(before: Placement | undefined, intent: Intent): void {
    const pf = board(localSeat);
    if (pf.phase !== 'falling' || !pf.active) return;
    const index = pf.pieceIndex - 1;
    const { placement } = pf.active;
    if (index !== state.lastPoseIndex || (before && playerMovedPair(before, placement, intent))) {
      state.posePending = true;
    }
    if (!state.posePending || state.tick - state.lastPoseTick < POSE_GAP_TICKS) return;
    state.lastPoseIndex = index;
    state.lastPoseTick = state.tick;
    state.posePending = false;
    sendFrame(encodePose({ index, ...placement }));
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
      view.nextReady = withReady(view.nextReady, remoteSeat);
      startNextGameWhenBothReady();
    } else if (message.type === 'away') {
      view.opponentAway = message.away;
      if (!message.away) state.watch = watch.opponentShown(state.watch);
    } else if (message.type === 'claim') {
      onClaim(message.reason);
    } else {
      remote().conceded = true;
      refresh();
    }
  }

  /** Warns about the first malformed message; one for another game is normal crossing traffic. */
  function dropped(message: unknown, problem: string): void {
    if (state.warnedMalformed) return;
    state.warnedMalformed = true;
    warn?.(`online: dropped a malformed session message (${problem}): ${preview(message)}`);
  }

  return {
    match,
    get view() {
      return view;
    },
    tick(intent: Intent): void {
      if (view.status === 'between') owe(nextOwed(state.decided, localSeat, view.nextReady));
      if (!inGame()) return;
      state.tick += 1;
      state.watch = watch.quietTick(state.watch);
      // A side that has finished or claimed waits with its board frozen.
      const before = board(localSeat).active?.placement;
      if (view.status === 'playing') stepMatch(match, localSeat === 0 ? [intent, NO_INTENT] : [NO_INTENT, intent]);
      refresh();
      if (!inGame()) return;
      watchOpponent();
      if (!inGame()) return;
      advanceRivalPose();
      if (view.status === 'playing') sendLocalPose(before, intent);
      if (inGame() && watch.watermarkDue(state.watch)) sendFrame(encodeWatermark(state.tick));
    },
    receiveBinary(bytes: Uint8Array): void {
      if (stopped()) return;
      const frame = decodeFrame(bytes);
      if (frame) onFrame(frame);
      else desync('frame', frameProblem(bytes));
    },
    receiveJson(message: unknown): void {
      if (stopped()) return;
      const parsed = parseSessionMessage(message, { game: view.game, from: opponentPeer });
      if (parsed.ok) onMessage(parsed.message);
      else if (!parsed.stale) dropped(message, parsed.problem);
    },
    opponentLeft(): void {
      if (stopped()) return;
      endMatch(match, localSeat);
      view.result = { winner: localSeat, reason: 'left' };
      syncView();
    },
    readyForNext(): void {
      if (view.status !== 'between' || view.nextReady[localSeat]) return;
      view.nextReady = withReady(view.nextReady, localSeat);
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
