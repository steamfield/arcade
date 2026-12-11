import { EventLog } from '@arcade/core';
import { describe, expect, it } from 'vitest';
import { BOT_SKILLS, type Bot, botIntent, createBot } from '../logic/bot.ts';
import type { DifficultyId } from '../logic/difficulty.ts';
import type { GameEvent } from '../logic/events.ts';
import { parseGrid } from '../logic/grid.ts';
import { hashPlayfield } from '../logic/hash.ts';
import type { Playfield } from '../logic/playfield.ts';
import { type Intent, NO_INTENT, ROWS } from '../logic/types.ts';
import { decodeFrame, encodePose, type Frame } from './codec.ts';
import type { GameResult, OnlineSeat, OnlineSession, SessionView, StartInfo } from './contracts.ts';
import { createSession } from './session.ts';

const PEERS: [number, number] = [3, 8];
const DROP: Intent = { ...NO_INTENT, hardDrop: true };

type Message = object | Uint8Array;
type Pilot = (side: Side) => Intent;

/** One browser: its session, everything it logged and sent, and how it is driven. */
interface Side {
  seat: OnlineSeat;
  session: OnlineSession;
  log: EventLog<GameEvent>;
  sent: { tick: number; message: Message }[];
  /** What the session warned about through its port. */
  warnings: string[];
  pilot: Pilot;
  /** A paused side stops ticking, like a hidden tab, but still receives. */
  paused: boolean;
  /** A gone side neither ticks nor receives, like a lost network with the socket still open. */
  gone: boolean;
}

interface Options {
  seed?: number;
  picks?: [DifficultyId, DifficultyId];
  evenItOut?: boolean;
  /** Ticks from sending to delivery, per direction: seat 0 to seat 1, then seat 1 to seat 0. */
  latency?: [number, number];
  /** Rewrites a frame from the given seat before delivery. */
  tamper?: (from: OnlineSeat, bytes: Uint8Array) => Uint8Array;
  dropPoses?: boolean;
  /** Called after each frame is handed to a side. */
  delivered?: (to: Side, bytes: Uint8Array) => void;
}

/** Two real sessions joined back to back by a pipe that delays each direction by a number of ticks. */
function createPair(options: Options = {}) {
  const start: StartInfo = {
    seed: options.seed ?? 77,
    pace: 'modern',
    evenItOut: options.evenItOut ?? false,
    peers: PEERS,
    picks: options.picks ?? ['chill', 'chill'],
  };
  const latency = options.latency ?? [0, 0];
  const queues: { at: number; message: Message }[][] = [[], []];
  let tick = 0;
  const sides = ([0, 1] as const).map((seat): Side => {
    const log = new EventLog<GameEvent>(100_000);
    const sent: Side['sent'] = [];
    const port = {
      send(message: Message) {
        sent.push({ tick, message });
        queues[seat]?.push({ at: tick + latency[seat], message });
      },
    };
    const warnings: string[] = [];
    const session = createSession(start, seat, port, log, (message) => warnings.push(message));
    return { seat, session, log, sent, warnings, pilot: () => NO_INTENT, paused: false, gone: false };
  }) as [Side, Side];

  function deliver(from: OnlineSeat): void {
    const queue = queues[from] as { at: number; message: Message }[];
    const to = sides[1 - from] as Side;
    while (queue.length > 0 && (queue[0]?.at ?? 0) <= tick) {
      const { message } = queue.shift() as { message: Message };
      if (to.gone) continue;
      if (message instanceof Uint8Array) {
        const bytes = options.tamper ? options.tamper(from, message.slice()) : message.slice();
        if (options.dropPoses && decodeFrame(bytes)?.kind === 'pose') continue;
        to.session.receiveBinary(bytes);
        options.delivered?.(to, bytes);
      } else {
        to.session.receiveJson({ ...JSON.parse(JSON.stringify(message)), from: PEERS[from] });
      }
    }
  }

  /** One tick on both browsers: deliver what is due, then step each with its pilot. */
  function step(): void {
    tick += 1;
    for (const side of sides) side.log.tick = tick;
    deliver(0);
    deliver(1);
    for (const side of sides) if (!side.paused && !side.gone) side.session.tick(side.pilot(side));
  }

  function runUntil(done: () => boolean, maxTicks = 20_000): void {
    for (let i = 0; i < maxTicks; i++) {
      if (done()) return;
      step();
    }
    throw new Error(`runUntil: not reached in ${maxTicks} ticks; statuses ${sides.map((s) => s.session.view.status)}`);
  }

  return { sides, step, runUntil, run: (ticks: number) => Array.from({ length: ticks }, step), now: () => tick };
}

type Pair = ReturnType<typeof createPair>;

const board = (side: Side, seat: OnlineSeat): Playfield => side.session.match.seats[seat] as Playfield;
const bothDecided = (pair: Pair) => pair.sides.every((side) => side.session.view.result !== null);
/** Picked fields of each side's view, seat 0 first. */
const views = <K extends keyof SessionView>(pair: Pair, ...keys: K[]) =>
  pair.sides.map((side) => keys.map((key) => side.session.view[key]));

/** Starts the pair's first game as if earlier games had left these wins, as both screens would hold them. */
function startAtWins(pair: Pair, wins: readonly [number, number]): void {
  for (const side of pair.sides) side.session.match.wins = [...wins];
}
const bothBetween = (pair: Pair) => pair.sides.every((side) => side.session.view.status === 'between');
const results = (pair: Pair): (GameResult | null)[] => pair.sides.map((side) => side.session.view.result);

/** A bot that plays the local board, rebuilt for each game. */
function botPilot(skill: number, seed: number): Pilot {
  const bots = new Map<number, Bot>();
  return (side) => {
    const game = side.session.view.game;
    if (!bots.has(game)) bots.set(game, createBot(BOT_SKILLS[skill] as (typeof BOT_SKILLS)[number], seed + game));
    return botIntent(bots.get(game) as Bot, board(side, side.seat));
  };
}

/** Hard drops once on the given tick of the pair and does nothing else. */
function dropAt(pair: Pair, tick: number): Pilot {
  return () => (pair.now() === tick ? DROP : NO_INTENT);
}

/**
 * Gives `seat` the same board on both browsers (its live board and the other's replica of it),
 * with the pair in play pink over yellow.
 */
function setBoard(pair: Pair, seat: OnlineSeat, ascii: string): void {
  for (const side of pair.sides) {
    const pf = board(side, seat);
    pf.grid = parseGrid(ascii);
    pf.trianglesLeft = pf.grid.filter((cell) => cell?.kind === 'triangle').length;
    if (!pf.active) throw new Error(`setBoard: seat ${seat} has no pair in play`);
    pf.active.colours = { a: 'p', b: 'y' };
  }
}

/** One hard drop of a pink-yellow pair clears the last triangle. */
const ONE_DROP_CLEAR = 'Ppp.....';
/** Columns 3 and 4 are triangles from row 1 down, so the pair after one drop cannot spawn. */
const SPAWN_BLOCKED = Array.from({ length: ROWS - 1 }, (_, i) => (i % 2 === 0 ? '...PY...' : '...YP...')).join('\n');

/** The records `seat`'s board settled, as this side logged them. */
const settledRecords = (side: Side, seat: OnlineSeat) =>
  side.log.all().flatMap((event) => (event.type === 'move.settled' && event.seat === seat ? [event.record] : []));

/** Each junk batch `seat`'s board landed, with how many pairs had spawned on it by then. */
function junkLandings(side: Side, seat: OnlineSeat): { columns: number[]; piece: number }[] {
  let piece = 1; // piece 0 is spawned while the session is built
  const landings: { columns: number[]; piece: number }[] = [];
  for (const event of side.log.all()) {
    if (event.seat !== seat) continue;
    if (event.type === 'piece.spawned' && event.index > 0) piece = event.index + 1;
    if (event.type === 'junk.dropped') landings.push({ columns: event.columns, piece });
  }
  return landings;
}

const framesOf = (side: Side): Frame[] =>
  side.sent.flatMap(({ message }) => (message instanceof Uint8Array ? [decodeFrame(message) as Frame] : []));

describe('the rival falling pair', () => {
  it('shows steering before a lock, then clears the pose when the lock applies', () => {
    const pair = createPair();
    const [a, b] = pair.sides;
    setBoard(pair, 0, 'V.......');
    const replica = board(b, 0);
    const replicaHash = hashPlayfield(replica);
    a.pilot = () => ({
      ...NO_INTENT,
      left: pair.now() === 1,
      rotateCcw: pair.now() === 2,
      down: pair.now() >= 3,
      hardDrop: pair.now() === 7,
    });

    pair.run(2);
    expect(b.session.view.rivalPair).toEqual({ index: 0, col: 2, row: 0, orientation: 0 });
    pair.run(4);
    expect(b.session.view.rivalPair).toEqual({ index: 0, col: 2, row: 2, orientation: 1 });
    expect(replica.active?.placement).toEqual({ col: 3, row: 0, orientation: 0 });
    expect(hashPlayfield(replica)).toBe(replicaHash);
    expect(settledRecords(b, 0)).toEqual([]);

    pair.run(2);
    expect(b.session.view.rivalPair).toBeNull();
    expect(replica).toMatchObject({ active: null, phase: 'entering', piecesLocked: 1 });
    expect(framesOf(a).filter(({ kind }) => kind === 'pose')).toEqual([
      { kind: 'pose', pose: { index: 0, col: 2, row: 0, orientation: 0 } },
      { kind: 'pose', pose: { index: 0, col: 2, row: 2, orientation: 1 } },
    ]);

    pair.runUntil(() => b.session.view.rivalPair?.index === 1, 20);
    expect(b.session.view.rivalPair).toEqual({ index: 1, col: 3, row: 0, orientation: 0 });
    expect(replica).toMatchObject({ active: null, phase: 'entering', piecesLocked: 1 });
  });

  it('delivers throttled steering with the gravity row reached while waiting', () => {
    const pair = createPair({ picks: ['wicked', 'chill'] });
    const [a, b] = pair.sides;
    a.pilot = () => ({
      ...NO_INTENT,
      left: pair.now() === 11,
      rotateCcw: pair.now() === 13,
    });

    pair.run(12);
    expect(b.session.view.rivalPair).toEqual({ index: 0, col: 2, row: 0, orientation: 0 });
    pair.run(3);
    expect(b.session.view.rivalPair).toEqual({ index: 0, col: 2, row: 0, orientation: 0 });
    pair.run(1);
    expect(b.session.view.rivalPair).toEqual({ index: 0, col: 2, row: 1, orientation: 1 });
    pair.run(28);
    expect(framesOf(a).filter(({ kind }) => kind === 'pose')).toEqual([
      { kind: 'pose', pose: { index: 0, col: 3, row: 0, orientation: 0 } },
      { kind: 'pose', pose: { index: 0, col: 2, row: 0, orientation: 0 } },
      { kind: 'pose', pose: { index: 0, col: 2, row: 1, orientation: 1 } },
    ]);
  });

  it('falls at the replica speed and stops over a filled cell or the floor', () => {
    const pair = createPair({ picks: ['wicked', 'chill'] });
    const [a, b] = pair.sides;
    a.gone = true;
    setBoard(pair, 0, '...V....\n........\n........\n........');
    const replica = board(b, 0);
    const hash = hashPlayfield(replica);
    const sequence = replica.sequence.state();
    const pose = { index: 0, col: 3, row: 9, orientation: 0 } as const;
    b.session.receiveBinary(encodePose(pose));

    pair.run(13);
    expect(b.session.view.rivalPair).toEqual(pose);
    pair.run(1);
    expect(b.session.view.rivalPair).toEqual({ ...pose, row: 10 });
    pair.run(14);
    expect(b.session.view.rivalPair).toEqual({ ...pose, row: 11 });
    pair.run(42);
    expect(b.session.view.rivalPair).toEqual({ ...pose, row: 11 });

    b.session.receiveBinary(encodePose({ ...pose, col: 5, row: 13, orientation: 1 }));
    pair.run(42);
    expect(b.session.view.rivalPair).toEqual({ ...pose, col: 5, row: 15, orientation: 1 });
    expect(replica.active?.placement).toEqual({ col: 3, row: 0, orientation: 0 });
    expect(hashPlayfield(replica)).toBe(hash);
    expect(replica.sequence.state()).toBe(sequence);
    expect(views(pair, 'result')).toEqual([[null], [null]]);
  });

  it('restarts the fall from the latest pose and waits a full interval', () => {
    const pair = createPair();
    const [a, b] = pair.sides;
    a.gone = true;
    setBoard(pair, 0, 'V.......');
    const pose = { index: 0, col: 3, row: 0, orientation: 0 } as const;
    b.session.receiveBinary(encodePose(pose));
    pair.run(79);
    expect(b.session.view.rivalPair).toEqual({ ...pose, row: 1 });

    const steered = { ...pose, col: 2, orientation: 1 } as const;
    b.session.receiveBinary(encodePose(steered));
    expect(b.session.view.rivalPair).toEqual(steered);
    pair.run(39);
    expect(b.session.view.rivalPair).toEqual(steered);
    pair.run(1);
    expect(b.session.view.rivalPair).toEqual({ ...steered, row: 1 });
  });

  it('ignores already-locked and early poses without replacing the current pose', () => {
    const pair = createPair();
    const [a, b] = pair.sides;
    setBoard(pair, 0, 'V.......');
    a.pilot = dropAt(pair, 4);
    pair.runUntil(() => b.session.view.rivalPair?.index === 1, 20);
    const current = { ...b.session.view };
    b.session.receiveBinary(encodePose({ index: 0, col: 1, row: 3, orientation: 1 }));
    expect(b.session.view).toEqual(current);
    b.session.receiveBinary(encodePose({ index: 3, col: 6, row: 5, orientation: 2 }));
    expect(b.session.view).toEqual(current);
  });

  it('keeps a pose that crosses the wall and overlaps a filled cell', () => {
    const pair = createPair();
    const [, b] = pair.sides;
    setBoard(pair, 0, '.......V');
    const pose = { index: 0, col: 7, row: 15, orientation: 0 } as const;
    b.session.receiveBinary(encodePose(pose));
    expect(b.session.view).toMatchObject({ status: 'playing', rivalPair: pose });
    pair.sides[0].gone = true;
    setBoard(pair, 0, '......V.\n........');
    const overlapping = { ...pose, col: 6, row: 14 };
    b.session.receiveBinary(encodePose(overlapping));
    pair.run(40);
    expect(b.session.view).toMatchObject({ status: 'playing', rivalPair: overlapping });
  });

  it.each([
    ['a short pose', new Uint8Array([5, 0, 0, 0])],
    ['a pose with reserved bits', new Uint8Array([5, 0, 0, 0, 2])],
  ])('desyncs on %s, clears the view and ignores later poses', (_label, bytes) => {
    const pair = createPair();
    const [, b] = pair.sides;
    pair.run(2);
    expect(b.session.view.rivalPair).toEqual({ index: 0, col: 3, row: 0, orientation: 0 });
    b.session.receiveBinary(bytes);
    expect(b.session.view).toMatchObject({ status: 'desync', desyncReason: 'frame', rivalPair: null });
    b.session.receiveBinary(encodePose({ index: 0, col: 2, row: 0, orientation: 1 }));
    expect(b.session.view).toMatchObject({ status: 'desync', desyncReason: 'frame', rivalPair: null });
  });

  it('clears the pose when the rival leaves and ignores later poses', () => {
    const pair = createPair();
    const [, b] = pair.sides;
    pair.run(2);
    expect(b.session.view.rivalPair).toEqual({ index: 0, col: 3, row: 0, orientation: 0 });
    b.session.opponentLeft();
    expect(b.session.view).toMatchObject({ status: 'over', rivalPair: null, result: { winner: 1, reason: 'left' } });
    b.session.receiveBinary(encodePose({ index: 0, col: 2, row: 0, orientation: 1 }));
    expect(b.session.view).toMatchObject({ status: 'over', rivalPair: null, result: { winner: 1, reason: 'left' } });
  });

  it('clears the pose on a finish, keeps it clear between games and starts the next game fresh', () => {
    const pair = createPair({ latency: [2, 2] });
    const [a, b] = pair.sides;
    setBoard(pair, 0, SPAWN_BLOCKED);
    a.pilot = dropAt(pair, 3);
    pair.runUntil(() => board(b, 0).piecesLocked === 1, 15);
    const pose = { index: 1, col: 0, row: 0, orientation: 0 } as const;
    b.session.receiveBinary(encodePose(pose));
    expect(b.session.view.rivalPair).toEqual(pose);
    pair.runUntil(() => bothBetween(pair), 30);
    expect(views(pair, 'status', 'rivalPair')).toEqual([
      ['between', null],
      ['between', null],
    ]);
    b.session.receiveBinary(encodePose(pose));
    expect(b.session.view.rivalPair).toBeNull();

    for (const side of pair.sides) side.session.readyForNext();
    pair.run(2);
    expect(views(pair, 'status', 'game', 'rivalPair')).toEqual([
      ['playing', 1, null],
      ['playing', 1, null],
    ]);
    pair.run(2);
    expect(b.session.view.rivalPair).toEqual({ index: 0, col: 3, row: 0, orientation: 0 });
  });

  it('leaves the replica hashes and game result the same if poses are dropped', () => {
    const play = (dropPoses: boolean) => {
      const pair = createPair({ latency: [12, 7], dropPoses });
      pair.sides[0].pilot = botPilot(2, 1);
      pair.sides[1].pilot = botPilot(1, 2);
      pair.runUntil(() => bothBetween(pair));
      return pair.sides.map((side) => ({
        result: side.session.view.result,
        hash: hashPlayfield(board(side, side.seat === 0 ? 1 : 0)),
      }));
    };
    expect(play(false)).toEqual(play(true));
  });

  it('sends only inputs and spawns during 600 ticks of occasional steering', () => {
    const pair = createPair({ picks: ['wicked', 'chill'] });
    const [a, b] = pair.sides;
    setBoard(pair, 0, 'V.......');
    setBoard(pair, 1, 'V.......');
    a.pilot = () => ({
      ...NO_INTENT,
      left: pair.now() === 2 || pair.now() === 580,
      right: pair.now() === 350,
      rotateCcw: pair.now() === 3 || pair.now() === 352,
      down: pair.now() === 80,
    });

    pair.run(600);

    expect(views(pair, 'status')).toEqual([['playing'], ['playing']]);
    const poses = a.sent.flatMap(({ message, tick }) => {
      const frame = message instanceof Uint8Array ? decodeFrame(message) : null;
      return frame?.kind === 'pose' ? [{ tick, ...frame.pose }] : [];
    });
    expect(poses).toEqual([
      { tick: 1, index: 0, col: 3, row: 0, orientation: 0 },
      { tick: 5, index: 0, col: 2, row: 0, orientation: 1 },
      { tick: 80, index: 0, col: 2, row: 6, orientation: 1 },
      { tick: 229, index: 1, col: 3, row: 0, orientation: 0 },
      { tick: 350, index: 1, col: 4, row: 8, orientation: 0 },
      { tick: 354, index: 1, col: 4, row: 8, orientation: 1 },
      { tick: 462, index: 2, col: 3, row: 0, orientation: 0 },
      { tick: 580, index: 2, col: 2, row: 8, orientation: 0 },
    ]);
    expect(framesOf(b).filter(({ kind }) => kind === 'pose')).toEqual([
      { kind: 'pose', pose: { index: 0, col: 3, row: 0, orientation: 0 } },
    ]);
    expect(b.session.view.rivalPair).toEqual({ index: 2, col: 2, row: 9, orientation: 0 });
  });

  it('sends at most 150 poses per player across 600 ticks of constant steering', () => {
    const pair = createPair();
    for (const side of pair.sides) {
      side.pilot = () => ({
        ...NO_INTENT,
        left: pair.now() % 6 < 3,
        right: pair.now() % 6 >= 3,
        rotateCw: pair.now() % 3 === 0,
      });
    }
    pair.run(600);
    for (const side of pair.sides) {
      expect(side.session.view.status).toBe('playing');
      const ticks = side.sent.flatMap(({ message, tick }) =>
        message instanceof Uint8Array && decodeFrame(message)?.kind === 'pose' ? [tick] : [],
      );
      expect(ticks.length).toBeGreaterThan(100);
      expect(ticks.length).toBeLessThanOrEqual(150);
      ticks.slice(1).forEach((tick, i) => {
        expect(tick - (ticks[i] ?? 0)).toBeGreaterThanOrEqual(4);
      });
    }
  });
});

describe('an online match between two sessions', () => {
  it("keeps each replica's hash equal to the sender's board after every delivered lock", () => {
    const checked = [0, 0];
    const pair = createPair({
      latency: [12, 7],
      delivered: (to, bytes) => {
        const frame = decodeFrame(bytes);
        if (frame?.kind !== 'lock') return;
        const senderSeat = (1 - to.seat) as OnlineSeat;
        const sent = settledRecords(pair.sides[senderSeat], senderSeat).find((r) => r.index === frame.record.index);
        expect(hashPlayfield(board(to, senderSeat))).toBe(sent?.hash);
        checked[to.seat] = (checked[to.seat] ?? 0) + 1;
      },
    });
    pair.sides[0].pilot = botPilot(2, 1);
    pair.sides[1].pilot = botPilot(1, 2);
    pair.runUntil(() => bothBetween(pair));
    expect(checked.every((count) => count > 5)).toBe(true);
    expect(results(pair)[0]).toEqual(results(pair)[1]);
  });

  it("lands junk on the receiver's live board and on its replica at the same piece", () => {
    const pair = createPair({ latency: [9, 25] });
    // One drop clears a pink and a yellow line, sending a batch of two; the violet triangle stays.
    setBoard(pair, 0, `V.......\n${'........\n'.repeat(4)}Ppp..yyY`);
    setBoard(pair, 1, `V.......\n${'........\n'.repeat(4)}Ppp..yyY`);
    pair.sides[0].pilot = dropAt(pair, 5);
    pair.sides[1].pilot = dropAt(pair, 30);
    // A replica lands a batch when the next record counts it, so play one piece past the landings.
    pair.runUntil(() => pair.sides.every((side) => board(side, side.seat).piecesLocked >= 3));
    pair.run(30);
    const [a, b] = pair.sides;
    for (const seat of [0, 1] as const) {
      expect(junkLandings(a, seat)).toHaveLength(1);
      expect(junkLandings(a, seat)).toEqual(junkLandings(b, seat));
    }
    // Seat 0's clear settles on tick 23 and reaches seat 1 on tick 32, before seat 1's own clear
    // settles, so it lands before seat 1's second piece. Seat 1's batch reaches seat 0 long after
    // seat 0 settled, so it lands after seat 0's second piece.
    expect([junkLandings(b, 1)[0]?.piece, junkLandings(a, 0)[0]?.piece]).toEqual([1, 2]);
  });

  it('plays a whole first-to-3 match with both sessions agreeing on every result and the winner', () => {
    const pair = createPair({ latency: [20, 20], evenItOut: true });
    pair.sides[0].pilot = botPilot(2, 10);
    pair.sides[1].pilot = botPilot(1, 20);
    const perGame: (GameResult | null)[][] = [];
    pair.runUntil(() => {
      if (pair.sides.some((side) => side.session.view.status === 'desync')) throw new Error('desync');
      if (bothBetween(pair) && perGame.length === pair.sides[0].session.view.game) {
        perGame.push(results(pair));
        for (const side of pair.sides) side.session.readyForNext();
      }
      return pair.sides.every((side) => side.session.view.status === 'over');
    }, 60_000);
    const [a, b] = pair.sides.map((side) => side.session.view);
    perGame.push(results(pair));
    for (const [first, second] of perGame) expect(first).toEqual(second);
    expect(a?.wins).toEqual(b?.wins);
    expect(Math.max(...(a?.wins ?? []))).toBe(3);
    expect(a?.winner).toBe(b?.winner);
    expect(a?.winner).not.toBeNull();
  });
});

describe('deciding a game on both screens', () => {
  it.each([0, 30, 200])('ends the game for both when seat 0 clears, at a latency of %d ticks', (latency) => {
    const pair = createPair({ latency: [latency, latency] });
    setBoard(pair, 0, ONE_DROP_CLEAR);
    pair.sides[0].pilot = dropAt(pair, 5);
    pair.runUntil(() => pair.sides[0].session.view.status !== 'playing');
    expect(pair.sides[0].session.view.status).toBe('deciding');
    pair.runUntil(() => bothBetween(pair));
    expect(results(pair)).toEqual([
      { winner: 0, reason: 'cleared' },
      { winner: 0, reason: 'cleared' },
    ]);
    expect(pair.sides.map((side) => side.session.view.wins)).toEqual([
      [1, 0],
      [1, 0],
    ]);
    expect(framesOf(pair.sides[1]).filter((frame) => frame.kind === 'yield')).toHaveLength(1);
  });

  it('calls two clears 60 ticks apart a draw on both screens, and the game replays', () => {
    const pair = createPair({ latency: [100, 100] });
    setBoard(pair, 0, ONE_DROP_CLEAR);
    setBoard(pair, 1, ONE_DROP_CLEAR);
    pair.sides[0].pilot = dropAt(pair, 5);
    pair.sides[1].pilot = dropAt(pair, 65);
    pair.runUntil(() => bothBetween(pair));
    expect(results(pair)).toEqual([
      { winner: null, reason: 'draw' },
      { winner: null, reason: 'draw' },
    ]);
    for (const side of pair.sides) side.session.readyForNext();
    pair.runUntil(() => pair.sides.every((side) => side.session.view.status === 'playing'));
    expect(pair.sides.map((side) => [side.session.view.game, side.session.view.wins])).toEqual([
      [1, [0, 0]],
      [1, [0, 0]],
    ]);
  });

  it('loses the game for the side that tops out, on both screens', () => {
    const pair = createPair({ latency: [30, 30] });
    setBoard(pair, 1, SPAWN_BLOCKED);
    pair.sides[1].pilot = dropAt(pair, 3);
    pair.runUntil(() => bothBetween(pair));
    expect(results(pair)).toEqual([
      { winner: 0, reason: 'toppedOut' },
      { winner: 0, reason: 'toppedOut' },
    ]);
  });

  it('raises only the winner a step with even it out, the same on both screens', () => {
    const pair = createPair({ latency: [15, 15], evenItOut: true, picks: ['fresh', 'fresh'] });
    setBoard(pair, 1, ONE_DROP_CLEAR);
    pair.sides[1].pilot = dropAt(pair, 5);
    pair.runUntil(() => bothBetween(pair));
    for (const side of pair.sides) side.session.readyForNext();
    pair.runUntil(() => pair.sides.every((side) => side.session.view.status === 'playing'));
    const [a, b] = pair.sides;
    expect(a.session.match.handicaps).toEqual([
      { level: 4, speed: 'low' },
      { level: 7, speed: 'medium' },
    ]);
    expect(b.session.match.handicaps).toEqual(a.session.match.handicaps);
    for (const seat of [0, 1] as const) expect(hashPlayfield(board(a, seat))).toBe(hashPlayfield(board(b, seat)));
  });

  it('starts the next game only once both players have asked', () => {
    const pair = createPair({ latency: [10, 10] });
    setBoard(pair, 0, ONE_DROP_CLEAR);
    pair.sides[0].pilot = dropAt(pair, 5);
    pair.runUntil(() => bothBetween(pair));
    pair.sides[0].session.readyForNext();
    pair.run(100);
    expect(pair.sides.map((side) => [side.session.view.status, side.session.view.nextReady])).toEqual([
      ['between', [true, false]],
      ['between', [true, false]],
    ]);
    pair.sides[1].session.readyForNext();
    pair.run(11);
    expect(pair.sides.map((side) => [side.session.view.status, side.session.view.game])).toEqual([
      ['playing', 1],
      ['playing', 1],
    ]);
  });
});

describe('when something goes wrong', () => {
  it('reports desync on a tampered lock, says why once, and stops play', () => {
    const pair = createPair({
      latency: [5, 5],
      tamper: (from, bytes) => {
        if (from === 0 && bytes[0] === 1) bytes[14] = (bytes[14] ?? 0) ^ 1;
        return bytes;
      },
    });
    pair.sides[0].pilot = botPilot(1, 1);
    pair.sides[1].pilot = botPilot(1, 2);
    pair.runUntil(() => pair.sides[1].session.view.status === 'desync');
    const frozenAt = board(pair.sides[1], 1).tick;
    const sentBefore = pair.sides[1].sent.length;
    pair.run(200);
    expect(pair.sides[1].session.view).toMatchObject({ status: 'desync', desyncReason: 'hash' });
    expect(board(pair.sides[1], 1).tick).toBe(frozenAt);
    expect(pair.sides[1].sent).toHaveLength(sentBefore);
    expect(pair.sides[1].warnings).toEqual([
      expect.stringMatching(/^online: out of sync with the opponent in game 0 \(hash\): their lock for piece \d+ /),
    ]);
    expect(pair.sides[0].warnings).toEqual([]);
  });

  it('reports a lock that puts the pair where it cannot rest as a placement desync', () => {
    const pair = createPair({
      // Rewrites seat 0's first lock to the spawn cell, high above anything it could rest on.
      tamper: (from, bytes) => {
        if (from === 0 && bytes[0] === 1) [bytes[3], bytes[4]] = [3, 0];
        return bytes;
      },
    });
    setBoard(pair, 0, ONE_DROP_CLEAR);
    pair.sides[0].pilot = dropAt(pair, 5);
    pair.runUntil(() => pair.sides[1].session.view.status === 'desync');
    expect(pair.sides[1].session.view.desyncReason).toBe('placement');
    expect(pair.sides[1].warnings).toEqual([
      expect.stringMatching(/\(placement\): their lock for piece 0 .*cannot rest/),
    ]);
  });

  it('reports binary that does not decode as a frame desync', () => {
    const pair = createPair();
    pair.run(3);
    pair.sides[1].session.receiveBinary(new Uint8Array([99, 1, 2]));
    pair.sides[1].session.receiveBinary(new Uint8Array([99, 1, 2]));
    expect(pair.sides[1].session.view).toMatchObject({ status: 'desync', desyncReason: 'frame' });
    expect(pair.sides[1].warnings).toEqual([
      'online: out of sync with the opponent in game 0 (frame): 3 bytes of binary with tag 99 do not decode',
    ]);
  });

  it('warns once about malformed messages, stays quiet about ones for another game, and plays on', () => {
    const pair = createPair();
    const side = pair.sides[1];
    side.session.receiveJson({ type: 'claim', game: 4, reason: 'away', from: PEERS[0] });
    side.session.receiveJson({ type: 'next', game: 'zero', from: PEERS[0] });
    side.session.receiveJson({ type: 'shout', from: PEERS[0] });
    pair.run(3);
    expect(side.warnings).toEqual([
      expect.stringMatching(
        /^online: dropped a malformed session message \(.+ at game\): \{"type":"next","game":"zero"/,
      ),
    ]);
    expect(side.session.view).toMatchObject({ status: 'playing', desyncReason: null });
    expect(pair.sides[0].warnings).toEqual([]);
  });

  it('flags a hidden opponent at once, claims after 180 ticks and wins once they concede', () => {
    const pair = createPair({ latency: [5, 5] });
    pair.sides[1].session.setAway(true);
    pair.run(6); // the away message lands on tick 5, the first of the 180
    expect(pair.sides[0].session.view.opponentAway).toBe(true);
    pair.run(177);
    expect(pair.sides[0].session.view.status).toBe('playing');
    pair.run(1); // tick 184: the claim goes out and seat 0 waits for the answer
    expect(views(pair, 'status', 'result')).toEqual([
      ['deciding', null],
      ['playing', null],
    ]);
    pair.run(5); // tick 189: seat 1 hears the claim and concedes
    expect(views(pair, 'status', 'result')[1]).toEqual(['between', { winner: 0, reason: 'away' }]);
    pair.run(5);
    expect(results(pair)).toEqual([
      { winner: 0, reason: 'away' },
      { winner: 0, reason: 'away' },
    ]);
  });

  it('cancels the away count when the opponent comes back in time', () => {
    const pair = createPair({ latency: [5, 5] });
    pair.sides[1].session.setAway(true);
    pair.run(100);
    pair.sides[1].session.setAway(false);
    pair.run(6);
    expect(pair.sides[0].session.view.opponentAway).toBe(false);
    pair.run(300);
    // Hiding again starts a fresh count rather than carrying on from the first 100 ticks.
    pair.sides[1].session.setAway(true);
    pair.run(150);
    expect(pair.sides.map((side) => side.session.view.status)).toEqual(['playing', 'playing']);
  });

  it('claims the game as silent after 480 ticks with no frame from the opponent', () => {
    const pair = createPair({ latency: [5, 5] });
    pair.run(6); // Seat 1's spawn pose, sent on tick 1, has arrived.
    expect(pair.sides[0].session.view.rivalPair).toEqual({ index: 0, col: 3, row: 0, orientation: 0 });
    pair.sides[1].paused = true;
    const lastHeard = pair.now();
    pair.runUntil(() => pair.sides[0].session.view.status !== 'playing');
    expect(pair.now() - lastHeard + 1).toBe(480);
    pair.run(12);
    expect(results(pair)).toEqual([
      { winner: 0, reason: 'silent' },
      { winner: 0, reason: 'silent' },
    ]);
  });

  describe.each([
    { wins: [0, 0], latency: 20 },
    { wins: [0, 0], latency: 60 },
    { wins: [2, 2], latency: 20 },
    { wins: [2, 2], latency: 60 },
    { wins: [2, 2], latency: 150 },
  ] as const)('a claim at wins $wins with $latency ticks of latency', ({ wins, latency }) => {
    const matchPoint = wins[0] === 2;
    const claimTick = latency + 179; // seat 0 hears seat 1 hide at tick `latency`

    it('stands on both screens once the hidden side concedes', () => {
      const pair = createPair({ latency: [latency, latency] });
      startAtWins(pair, wins);
      pair.sides[1].session.setAway(true);
      pair.runUntil(() => bothDecided(pair), 2000);
      expect(results(pair)).toEqual([
        { winner: 0, reason: 'away' },
        { winner: 0, reason: 'away' },
      ]);
      expect(views(pair, 'status', 'wins', 'winner')).toEqual(
        Array(2).fill(matchPoint ? ['over', [3, 2], 0] : ['between', [1, 0], null]),
      );
    });

    it('is dropped on both screens when it crosses a clear, and the clear decides', () => {
      const pair = createPair({ latency: [latency, latency] });
      startAtWins(pair, wins);
      setBoard(pair, 1, ONE_DROP_CLEAR);
      pair.sides[1].session.setAway(true);
      // The clear settles 18 ticks after the drop, on the tick seat 0 claims: each message is on
      // its way when the other is sent.
      pair.sides[1].pilot = dropAt(pair, claimTick - 18);
      pair.runUntil(() => bothDecided(pair), 2000);
      expect(results(pair)).toEqual([
        { winner: 1, reason: 'cleared' },
        { winner: 1, reason: 'cleared' },
      ]);
      expect(views(pair, 'status', 'wins', 'winner')).toEqual(
        Array(2).fill(matchPoint ? ['over', [2, 3], 1] : ['between', [0, 1], null]),
      );
    });
  });

  it('calls two claims that cross a draw on both screens', () => {
    const pair = createPair({ latency: [5, 5] });
    for (const side of pair.sides) side.session.setAway(true);
    pair.runUntil(() => bothBetween(pair));
    expect(results(pair)).toEqual([
      { winner: null, reason: 'draw' },
      { winner: null, reason: 'draw' },
    ]);
  });

  it('never claims after its own finish, and asks for a kick once the answer is 300 ticks overdue', () => {
    const pair = createPair({ latency: [5, 5] });
    setBoard(pair, 0, ONE_DROP_CLEAR);
    pair.sides[0].pilot = dropAt(pair, 5);
    pair.sides[1].gone = true;
    pair.runUntil(() => pair.sides[0].session.view.wantsKick, 2000);
    // Nothing is ever heard from seat 1, so the silence runs out on tick 480 and the kick 300 later.
    expect(pair.now()).toBe(480 + 299);
    expect(views(pair, 'status', 'result')[0]).toEqual(['deciding', null]);
    expect(pair.sides[0].sent.filter(({ message }) => !(message instanceof Uint8Array))).toEqual([]);
  });

  it('asks for a kick when a claim goes 300 ticks without an answer', () => {
    const pair = createPair({ latency: [5, 5] });
    pair.sides[1].gone = true;
    pair.runUntil(() => pair.sides[0].session.view.status === 'deciding', 1000);
    const claimedAt = pair.now();
    pair.run(298);
    expect(pair.sides[0].session.view.wantsKick).toBe(false);
    pair.run(1);
    expect(pair.sides[0].session.view.wantsKick).toBe(true);
    expect([claimedAt, pair.sides[0].session.view.status]).toEqual([480, 'deciding']);
  });

  it('asks for a kick when the next game is not asked for within 300 ticks of a claim win', () => {
    const pair = createPair({ latency: [5, 5] });
    pair.sides[1].session.setAway(true);
    pair.runUntil(() => bothDecided(pair), 1000);
    pair.sides[1].gone = true;
    pair.run(400);
    // Waiting on the local player is nobody's fault.
    expect(pair.sides[0].session.view.wantsKick).toBe(false);
    pair.sides[0].session.readyForNext();
    pair.run(299);
    expect(pair.sides[0].session.view.wantsKick).toBe(false);
    pair.run(1);
    expect(pair.sides[0].session.view.wantsKick).toBe(true);
  });

  it('gives the game and the match to the side whose opponent left', () => {
    const pair = createPair();
    pair.run(50);
    pair.sides[1].session.opponentLeft();
    const view = pair.sides[1].session.view;
    expect([view.status, view.winner, view.wins, view.result]).toEqual([
      'over',
      1,
      [0, 1],
      { winner: 1, reason: 'left' },
    ]);
  });
});

describe('frames on the wire', () => {
  /** A bot game at a fixed seed, returning both sides' sends with the tick they went out. */
  function playedFrames(): Side['sent'][] {
    const pair = createPair({ latency: [8, 13], seed: 99 });
    // Seat 1 waits 400 ticks before steering, so at first it sends poses only on spawn.
    const late = botPilot(1, 6);
    pair.sides[0].pilot = botPilot(1, 5);
    pair.sides[1].pilot = (side) => (pair.now() > 400 ? late(side) : NO_INTENT);
    pair.runUntil(() => bothBetween(pair));
    return pair.sides.map((side) => side.sent);
  }

  it('sends a watermark only after 120 ticks with no other frame, and never goes longer silent', () => {
    const pair = createPair();
    const [a, b] = pair.sides;
    b.gone = true;
    pair.runUntil(() => a.session.view.status === 'deciding', 500);
    const frozenAt = board(a, 0).tick;
    a.pilot = () => ({ ...NO_INTENT, left: true, rotateCw: true, down: true });
    pair.run(240);
    const frames = a.sent.flatMap(({ tick, message }) => {
      const frame = message instanceof Uint8Array ? decodeFrame(message) : null;
      return frame ? [{ tick, frame }] : [];
    });
    const lastFrame = frames.findLast(({ tick }) => tick <= frozenAt);
    if (!lastFrame) throw new Error('expected a frame before the board froze');
    expect(frames.filter(({ tick }) => tick > frozenAt)).toEqual([
      { tick: lastFrame.tick + 120, frame: { kind: 'watermark', tick: lastFrame.tick + 120 } },
      { tick: lastFrame.tick + 240, frame: { kind: 'watermark', tick: lastFrame.tick + 240 } },
    ]);
    expect(board(a, 0).tick).toBe(frozenAt);
    frames.slice(1).forEach(({ tick, frame }, i) => {
      const gap = tick - (frames[i]?.tick ?? 0);
      if (frame.kind === 'watermark') expect(gap).toBe(120);
      else expect(gap).toBeLessThanOrEqual(120);
    });
  });

  it('sends the same frames byte for byte from the same seed and inputs', () => {
    const first = playedFrames();
    expect(first[0]?.length).toBeGreaterThan(10);
    expect(playedFrames()).toEqual(first);
  });
});
