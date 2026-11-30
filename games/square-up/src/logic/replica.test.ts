import { createRng, EventLog, type Stamped } from '@arcade/core';
import { describe, expect, it } from 'vitest';
import { BOT_SKILLS, botIntent, createBot } from './bot.ts';
import type { GameEvent } from './events.ts';
import { parseGrid } from './grid.ts';
import { hashPlayfield } from './hash.ts';
import { junkColumns } from './junk.ts';
import { createPlayfield, type Playfield, type PlayfieldConfig, stepPlayfield } from './playfield.ts';
import { applyFinish, applyMove } from './replica.ts';
import {
  COLS,
  type FinishRecord,
  type Intent,
  type JunkBatch,
  type MoveRecord,
  NO_INTENT,
  type PairColours,
  ROWS,
} from './types.ts';

const FLOOR = ROWS - 1;
const SPAWN_COLUMN = 3;
const CONFIG: PlayfieldConfig = {
  seat: 1,
  level: 0,
  speed: 'low',
  pace: 'modern',
  boardSeed: 41,
  sequenceSeed: 42,
  junkSeed: 43,
};
const PAIR_PY: PairColours = { a: 'p', b: 'y' };
const PAIR_YP: PairColours = { a: 'y', b: 'p' };

type Log = EventLog<GameEvent>;
type Logged<T extends GameEvent['type']> = Extract<Stamped<GameEvent>, { type: T }>;

function newPlayfield(overrides: Partial<PlayfieldConfig> = {}): { pf: Playfield; log: Log } {
  const log: Log = new EventLog<GameEvent>();
  return { pf: createPlayfield({ ...CONFIG, ...overrides }, log), log };
}

function eventsOf<T extends GameEvent['type']>(log: Log, type: T): Logged<T>[] {
  return log.all().filter((event): event is Logged<T> => event.type === type);
}

const recordsOf = (log: Log): MoveRecord[] => eventsOf(log, 'move.settled').map((event) => event.record);

function boardRows(rows: Record<number, string>): string {
  return Array.from({ length: ROWS }, (_, row) => rows[row] ?? '........').join('\n');
}

function withLetters(row: string, letters: Record<number, string>): string {
  return [...row].map((letter, col) => letters[col] ?? letter).join('');
}

/** Overwrites the board and pairs the same way on a live playfield and on its replica. */
function withBoard(pf: Playfield, ascii: string): void {
  if (!pf.active) throw new Error('withBoard: the playfield has no pair in play');
  pf.grid = parseGrid(ascii);
  pf.trianglesLeft = pf.grid.filter((cell) => cell?.kind === 'triangle').length;
  pf.active.colours = PAIR_PY;
  pf.next = PAIR_YP;
}

function step(pf: Playfield, held: Partial<Intent>): void {
  stepPlayfield(pf, { ...NO_INTENT, ...held });
}

function junkSeedWhere(accept: (columns: number[]) => boolean): number {
  for (let seed = 1; seed < 500; seed++) {
    if (accept(junkColumns(2, createRng(seed)))) return seed;
  }
  throw new Error('junkSeedWhere: no seed below 500 gives the columns this test needs');
}

type Action = 'left' | 'right' | 'rotate' | 'wait' | 'drop';

/** One piece's keystrokes, one per tick: turn if vertical, tap to a target column, then hard drop. */
function planFor(piece: number): Action[] {
  const vertical = piece % 3 === 2;
  const targetColumn = vertical ? (piece * 3) % COLS : (piece * 2) % (COLS - 1);
  const shift = targetColumn - SPAWN_COLUMN;
  const taps = Array.from({ length: Math.abs(shift) }, (): Action[] => [shift < 0 ? 'left' : 'right', 'wait']).flat();
  return [...(vertical ? (['rotate'] as Action[]) : []), ...taps, 'drop'];
}

const ACTION_INTENTS: Record<Action, Partial<Intent>> = {
  left: { left: true },
  right: { right: true },
  rotate: { rotateCcw: true },
  wait: {},
  drop: { hardDrop: true },
};

/** A scripted player: steers each piece along `planFor`, spreading pieces across the board. */
function createPilot(): (pf: Playfield) => Partial<Intent> {
  let piece = -1;
  let stepInPlan = 0;
  let plan: Action[] = [];
  return (pf) => {
    if (pf.phase !== 'falling') return {};
    if (pf.pieceIndex - 1 !== piece) {
      piece = pf.pieceIndex - 1;
      stepInPlan = 0;
      plan = planFor(piece);
    }
    return ACTION_INTENTS[plan[stepInPlan++] ?? 'drop'];
  };
}

/**
 * Plays `pieces` pieces with the scripted pilot. `junkBeforePiece` pushes a batch into the inbox on
 * the first tick that piece (counting from 0) is in play. Returns the playfield's hash each time a
 * following pair has spawned.
 */
function playLive(pf: Playfield, pieces: number, junkBeforePiece: Map<number, JunkBatch> = new Map()): number[] {
  const pilot = createPilot();
  const hashes: number[] = [];
  for (let tick = 0; tick < 6000 && hashes.length < pieces; tick++) {
    if (pf.phase === 'cleared' || pf.phase === 'toppedOut') throw new Error(`playLive: ended early, ${pf.phase}`);
    const batch = pf.phase === 'falling' ? junkBeforePiece.get(pf.pieceIndex - 1) : undefined;
    if (batch) {
      pf.inbox.push(batch);
      junkBeforePiece.delete(pf.pieceIndex - 1);
    }
    step(pf, pilot(pf));
    if (pf.phase === 'falling' && pf.pieceIndex === hashes.length + 2) hashes.push(hashPlayfield(pf));
  }
  return hashes;
}

describe('a replica fed move records', () => {
  const PIECES = 30;

  it('follows a scripted game piece for piece, reporting ok and the same hash after each', () => {
    const live = newPlayfield();
    playLive(live.pf, PIECES);
    const records = recordsOf(live.log);
    expect(records).toHaveLength(PIECES);

    const { pf: replica } = newPlayfield();
    records.forEach((record, piece) => {
      expect(applyMove(replica, record), `piece ${piece}`).toEqual({ ok: true });
      expect(hashPlayfield(replica), `piece ${piece}`).toBe(record.hash);
    });
  });

  it('follows a game with junk when each batch is queued before the record that includes it', () => {
    const batches = [
      { colours: ['p', 'y'] },
      { colours: ['v', 'p', 'y'] },
      { colours: ['y', 'v'] },
    ] satisfies JunkBatch[];
    const liveInjections = new Map<number, JunkBatch>([
      [5, batches[0] as JunkBatch],
      [12, batches[1] as JunkBatch],
      [20, batches[2] as JunkBatch],
    ]);
    const live = newPlayfield();
    playLive(live.pf, PIECES, liveInjections);
    const records = recordsOf(live.log);
    expect(eventsOf(live.log, 'junk.dropped')).toHaveLength(batches.length);
    expect(records.at(-1)?.junkApplied).toBe(batches.length);

    const { pf: replica } = newPlayfield();
    let queued = 0;
    records.forEach((record, piece) => {
      while (queued < record.junkApplied) replica.inbox.push(batches[queued++] as JunkBatch);
      expect(applyMove(replica, record), `piece ${piece}`).toEqual({ ok: true });
      expect(replica.junkApplied, `piece ${piece}`).toBe(record.junkApplied);
    });
  });
});

describe('a replica of a bot game with streaks', () => {
  // Level 10 starts with loose squares too. The second-weakest bot on this seed climbs to the cap, lets
  // the window close, then climbs again, so the run has both rises and a reset.
  const BOT_GAME = { level: 10, speed: 'medium' as const, boardSeed: 8, sequenceSeed: 9, junkSeed: 10 };
  const MOVES = 40;
  const JUNK: JunkBatch[] = [{ colours: ['p', 'y'] }, { colours: ['v', 'p', 'y'] }, { colours: ['y', 'v'] }];

  const windowOpen = (pf: Playfield) => pf.streak.streak >= 1 && pf.tick < pf.streak.expiresAt;

  /**
   * Plays the bot for `MOVES` moves, recording the score after each. With `junk`, each
   * batch is pushed into the inbox on a tick when a streak window is open and the previous batch has landed.
   */
  function playBot(junk: JunkBatch[] = []): { live: { pf: Playfield; log: Log }; scores: number[]; pushed: number } {
    const live = newPlayfield(BOT_GAME);
    const bot = createBot(BOT_SKILLS[1] as (typeof BOT_SKILLS)[number], 11);
    const scores: number[] = [];
    let pushed = 0;
    for (let tick = 0; tick < 20_000 && scores.length < MOVES; tick++) {
      if (live.pf.phase === 'cleared' || live.pf.phase === 'toppedOut') break;
      const batch = junk[pushed];
      if (batch && live.pf.inbox.length === 0 && live.pf.junkApplied === pushed && windowOpen(live.pf)) {
        live.pf.inbox.push(batch);
        pushed += 1;
      }
      const settled = eventsOf(live.log, 'move.settled').length;
      stepPlayfield(live.pf, botIntent(bot, live.pf));
      if (eventsOf(live.log, 'move.settled').length > settled) scores.push(live.pf.score);
    }
    return { live, scores, pushed };
  }

  /** Feeds every record to a fresh replica, queueing each junk batch before the record that includes it. */
  function follow(records: MoveRecord[], junk: JunkBatch[] = []) {
    const replica = newPlayfield({ ...BOT_GAME, replica: true });
    let queued = 0;
    const followed = records.map((record) => {
      while (queued < record.junkApplied) replica.pf.inbox.push(junk[queued++] as JunkBatch);
      const result = applyMove(replica.pf, record);
      return { result, hash: hashPlayfield(replica.pf), score: replica.pf.score };
    });
    return { replica, followed };
  }

  const streaks = (log: Log) => eventsOf(log, 'streak.changed').map(({ streak, expiresAt }) => ({ streak, expiresAt }));
  const expected = (records: MoveRecord[], scores: number[]) =>
    records.map((record, piece) => ({ result: { ok: true }, hash: record.hash, score: scores[piece] }));

  it('ends every move with the live hash and score, streak multiplier and resets included', () => {
    const { live, scores } = playBot();
    const records = recordsOf(live.log);
    expect(records).toHaveLength(MOVES);
    const values = streaks(live.log).map((change) => change.streak);
    expect(Math.max(...values)).toBeGreaterThanOrEqual(2);
    expect(values.some((value, i) => value === 0 && (values[i - 1] ?? 0) >= 1)).toBe(true);

    const { replica, followed } = follow(records);
    expect(followed).toEqual(expected(records, scores));
    expect(streaks(replica.log)).toEqual(streaks(live.log));
  });

  it('still matches when junk lands while a streak window is open', () => {
    const { live, scores, pushed } = playBot(JUNK);
    const records = recordsOf(live.log);
    expect(records).toHaveLength(MOVES);
    expect(pushed).toBe(JUNK.length);
    expect(records.at(-1)?.junkApplied).toBe(JUNK.length);

    const { replica, followed } = follow(records, JUNK);
    expect(followed).toEqual(expected(records, scores));
    expect(streaks(replica.log)).toEqual(streaks(live.log));
    expect(eventsOf(replica.log, 'junk.dropped').map(({ columns }) => columns)).toEqual(
      eventsOf(live.log, 'junk.dropped').map(({ columns }) => columns),
    );
  });
});

describe('a replica fed a finish record', () => {
  /** Runs a live playfield until it ends; returns its one move record and its finish record. */
  function playUntilEnd(
    pf: Playfield,
    log: Log,
    script: Partial<Intent>[],
  ): { record: MoveRecord; finish: FinishRecord } {
    for (const held of script) step(pf, held);
    for (let tick = 0; tick < 800 && pf.phase !== 'cleared' && pf.phase !== 'toppedOut'; tick++) step(pf, {});
    const [ended] = [...eventsOf(log, 'playfield.cleared'), ...eventsOf(log, 'playfield.toppedOut')];
    const [record] = recordsOf(log);
    if (!ended || !record) throw new Error(`playUntilEnd: the playfield ended as ${pf.phase} without both records`);
    return { record, finish: ended.finish };
  }

  it('reaches the same cleared end when junk landing clears the last triangle', () => {
    const junkSeed = junkSeedWhere((columns) => columns.every((column) => column !== 3 && column !== 4));
    const [pinkColumn, yellowColumn] = junkColumns(2, createRng(junkSeed)) as [number, number];
    const stack = (letters: [string, string]) =>
      withLetters('........', { [pinkColumn]: letters[0], [yellowColumn]: letters[1] });
    const board = boardRows({ 13: stack(['p', 'y']), 14: stack(['p', 'y']), [FLOOR]: stack(['P', 'Y']) });
    const batch: JunkBatch = { colours: ['p', 'y'] };

    const live = newPlayfield({ junkSeed });
    withBoard(live.pf, board);
    live.pf.inbox.push(batch);
    const { record, finish } = playUntilEnd(live.pf, live.log, [{ hardDrop: true }]);
    expect(finish.outcome).toBe('cleared');
    expect(finish.junkApplied).toBe(1);

    const { pf: replica } = newPlayfield({ junkSeed });
    withBoard(replica, board);
    expect(applyMove(replica, record)).toEqual({ ok: true });
    replica.inbox.push(batch);
    expect(applyFinish(replica, finish)).toEqual({ ok: true });
    expect(replica.phase).toBe('cleared');
  });

  it('reaches the same top-out when junk fills a spawn cell', () => {
    const junkSeed = junkSeedWhere((columns) => columns.includes(3) || columns.includes(4));
    const board = boardRows({ 1: '...PP...' });
    const batch: JunkBatch = { colours: ['p', 'y'] };
    const slideToLeftWall: Partial<Intent>[] = [
      { left: true },
      {},
      { left: true },
      {},
      { left: true },
      {},
      { hardDrop: true },
    ];

    const live = newPlayfield({ junkSeed });
    withBoard(live.pf, board);
    live.pf.inbox.push(batch);
    const { record, finish } = playUntilEnd(live.pf, live.log, slideToLeftWall);
    expect(finish.outcome).toBe('toppedOut');

    const { pf: replica } = newPlayfield({ junkSeed });
    withBoard(replica, board);
    expect(applyMove(replica, record)).toEqual({ ok: true });
    replica.inbox.push(batch);
    expect(applyFinish(replica, finish)).toEqual({ ok: true });
    expect(replica.phase).toBe('toppedOut');
  });
});

describe('a replica refusing a record', () => {
  function twoRecords(): [MoveRecord, MoveRecord] {
    const live = newPlayfield();
    playLive(live.pf, 2);
    const [first, second] = recordsOf(live.log) as [MoveRecord, MoveRecord];
    return [first, second];
  }

  it('reports a hash mismatch when the record hash is wrong', () => {
    const [first] = twoRecords();
    const { pf: replica } = newPlayfield();
    expect(applyMove(replica, { ...first, hash: first.hash ^ 1 })).toEqual({ ok: false, reason: 'hash' });
  });

  it('reports an order error when the record is not the next piece', () => {
    const [, second] = twoRecords();
    const { pf: replica } = newPlayfield();
    expect(applyMove(replica, second)).toEqual({ ok: false, reason: 'order' });
  });
});
