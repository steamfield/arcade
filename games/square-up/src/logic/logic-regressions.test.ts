import { createRng, EventLog, type Stamped } from '@arcade/core';
import { describe, expect, it } from 'vitest';
import type { GameEvent } from './events.ts';
import { generateLevelBoard, triangleCount } from './generate.ts';
import { cellAt, parseGrid } from './grid.ts';
import { hashPlayfield } from './hash.ts';
import { junkColumns } from './junk.ts';
import {
  createPlayfield,
  ghostPlacement,
  type Playfield,
  type PlayfieldConfig,
  playfieldToAscii,
  stepPlayfield,
} from './playfield.ts';
import { applyFinish, applyMove } from './replica.ts';
import { findLines } from './resolve.ts';
import { settleLock } from './settle.ts';
import { GRAVITY_TICKS } from './speed.ts';
import {
  COLS,
  type Colour,
  type FinishRecord,
  type Grid,
  type Intent,
  type JunkBatch,
  type MoveRecord,
  NO_INTENT,
  type PairColours,
  type Placement,
  ROWS,
} from './types.ts';

const FLOOR = ROWS - 1;
const CONFIG: PlayfieldConfig = {
  seat: 0,
  level: 0,
  speed: 'low',
  pace: 'modern',
  boardSeed: 3,
  sequenceSeed: 4,
  junkSeed: 5,
};
const PAIR_PY: PairColours = { a: 'p', b: 'y' };

type Log = EventLog<GameEvent>;
type Logged<T extends GameEvent['type']> = Extract<Stamped<GameEvent>, { type: T }>;

function newPlayfield(overrides: Partial<PlayfieldConfig> = {}): { pf: Playfield; log: Log } {
  const log: Log = new EventLog<GameEvent>(5000);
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

function withBoard(pf: Playfield, ascii: string, colours: PairColours = PAIR_PY): void {
  if (!pf.active) throw new Error('withBoard: the playfield has no pair in play');
  pf.grid = parseGrid(ascii);
  pf.trianglesLeft = pf.grid.filter((cell) => cell?.kind === 'triangle').length;
  pf.active.colours = colours;
}

function step(pf: Playfield, held: Partial<Intent> = {}): void {
  stepPlayfield(pf, { ...NO_INTENT, ...held });
}

/** Steps with nothing held until `done`, failing after `maxTicks`. */
function stepUntil(pf: Playfield, done: () => boolean, maxTicks = 800): void {
  for (let tick = 0; tick < maxTicks && !done(); tick++) step(pf);
  if (!done())
    throw new Error(`stepUntil: not reached in ${maxTicks} ticks; phase ${pf.phase}\n${playfieldToAscii(pf)}`);
}

const inPlay = (pf: Playfield, pieceNumber: number) => () => pf.phase === 'falling' && pf.pieceIndex === pieceNumber;

/** Steps until the first `piece.locked` and returns the tick it happened on. */
function lockTick(pf: Playfield, log: Log, heldOnTick: (tick: number) => Partial<Intent> = () => ({})): number {
  for (let tick = 1; tick <= 200; tick++) {
    step(pf, heldOnTick(tick));
    if (eventsOf(log, 'piece.locked').length > 0) return tick;
  }
  throw new Error('lockTick: the pair never locked');
}

/** The top row of the pair in play, read off the picture. */
function pairRow(pf: Playfield): number {
  return playfieldToAscii(pf)
    .split('\n')
    .findIndex((line) => /[pyv]/.test(line));
}

/** The first seed below 500 whose junk stream gives draws `accept` likes. */
function junkSeedWhere(accept: (rng: ReturnType<typeof createRng>) => boolean): number {
  for (let seed = 1; seed < 500; seed++) if (accept(createRng(seed))) return seed;
  throw new Error('junkSeedWhere: no seed below 500 fits');
}

describe('Modern lock delay', () => {
  it('locks 15 ticks after landing by gravity, the landing tick counting as a restart', () => {
    const { pf, log } = newPlayfield();
    withBoard(pf, boardRows({ 2: 'PYVPYVPY' }));
    expect(lockTick(pf, log)).toBe(40 + 15);
  });
});

describe('gravity', () => {
  it.each([
    { speed: 'medium' as const, ticks: 20 },
    { speed: 'high' as const, ticks: 14 },
  ])('falls a row every $ticks ticks at $speed speed', ({ speed, ticks }) => {
    const { pf } = newPlayfield({ speed });
    withBoard(pf, boardRows({ [FLOOR]: 'P.......' }));
    for (let tick = 1; tick < ticks; tick++) step(pf);
    expect(pairRow(pf)).toBe(0);
    step(pf);
    expect(pairRow(pf)).toBe(1);
  });

  it('speeds up by at most 49 table steps however many pieces have locked', () => {
    const fallTicks = (piecesLocked: number): number => {
      const { pf } = newPlayfield({ pace: 'classic' });
      withBoard(pf, boardRows({ [FLOOR]: 'P.......' }));
      // The spawn set the first row's timer; the row after it is timed from `piecesLocked`.
      pf.piecesLocked = piecesLocked;
      for (let tick = 0; tick < 40; tick++) step(pf);
      for (let ticks = 1; ticks <= 100; ticks++) {
        step(pf);
        if (pairRow(pf) === 2) return ticks;
      }
      throw new Error('fallTicks: the pair did not fall a second row');
    };
    expect(fallTicks(490)).toBe(GRAVITY_TICKS[15 + 49]);
    expect(fallTicks(5000)).toBe(GRAVITY_TICKS[15 + 49]);
  });

  it('restarts the gravity timer on a Classic soft-drop row', () => {
    const { pf } = newPlayfield({ pace: 'classic' });
    withBoard(pf, boardRows({ [FLOOR]: 'P.......' }));
    for (let tick = 1; tick <= 9; tick++) step(pf);
    step(pf, { down: true }); // tick 10: a soft-drop row, then down is let go
    expect(pairRow(pf)).toBe(1);
    for (let tick = 11; tick < 50; tick++) step(pf);
    expect(pairRow(pf)).toBe(1);
    step(pf); // tick 50: 40 ticks after the soft-drop row
    expect(pairRow(pf)).toBe(2);
  });
});

describe('falling after a clear', () => {
  it('moves a loose square one row every 4 ticks once the line has gone', () => {
    const { pf } = newPlayfield();
    withBoard(pf, boardRows({ 13: '...p....', 14: '...p....', [FLOOR]: '...P...V' }));
    step(pf, { rotateCcw: true });
    step(pf, { hardDrop: true }); // tick 2: pink completes column 3, its yellow partner sits on top
    const yellowRow = () => pf.grid.findIndex((cell) => cell?.colour === 'y');
    const rowChanges: number[] = [];
    let last = Math.floor(yellowRow() / COLS);
    for (let tick = 3; tick <= 45; tick++) {
      step(pf);
      const row = Math.floor(yellowRow() / COLS);
      if (row !== last) rowChanges.push(tick);
      last = row;
    }
    // Cleared on tick 2 + 18 = 20, then one row each 4 ticks from row 11 to the floor.
    expect(rowChanges).toEqual([24, 28, 32, 36]);
    expect(last).toBe(FLOOR);
  });
});

describe('junk landing', () => {
  it('skips a column whose row 0 is taken, still drawing it, and lists only the placed squares', () => {
    const junkSeed = junkSeedWhere((rng) => junkColumns(2, rng).every((col) => col !== 3 && col !== 4));
    const [taken, open] = junkColumns(2, createRng(junkSeed)) as [number, number];
    const { pf, log } = newPlayfield({ junkSeed });
    withBoard(pf, boardRows({ 0: withLetters('........', { [taken]: 'V' }), [FLOOR]: 'P......P' }));
    pf.inbox.push({ colours: ['p', 'y'] });
    step(pf, { hardDrop: true });
    stepUntil(pf, inPlay(pf, 2));
    expect(eventsOf(log, 'junk.dropped')).toMatchObject([{ columns: [open], colours: ['y'] }]);
    expect(pf.junkApplied).toBe(1);
    const drawn = createRng(junkSeed);
    junkColumns(2, drawn);
    expect(pf.junk.state()).toBe(drawn.state());
    expect(cellAt(pf.grid, taken, 0)?.kind).toBe('triangle');
  });

  it('drops every batch queued when the move settled, each on its own ladder, and holds a later one', () => {
    // Two draws whose first columns are 1 and 2 in some order, so each pink lands on its own stack.
    const junkSeed = junkSeedWhere((rng) => {
      const starts = [junkColumns(2, rng)[0], junkColumns(2, rng)[0]];
      return starts.includes(1) && starts.includes(2);
    });
    const stacks = (letter: string) => withLetters('........', { 1: letter, 2: letter });
    const { pf, log } = newPlayfield({ junkSeed });
    withBoard(pf, boardRows({ 13: stacks('p'), 14: stacks('p'), [FLOOR]: withLetters(stacks('P'), { 7: 'V' }) }));
    const pinkAndViolet: JunkBatch = { colours: ['p', 'v'] };
    pf.inbox.push(pinkAndViolet, { colours: ['p', 'v'] });
    step(pf, { hardDrop: true });
    stepUntil(pf, () => pf.phase === 'clearing' && pf.junkApplied === 1);
    pf.inbox.push({ colours: ['y', 'y'] });
    stepUntil(pf, inPlay(pf, 2));
    expect(eventsOf(log, 'junk.dropped')).toHaveLength(2);
    expect(pf.score).toBe(100 + 100);
    expect(pf.junkApplied).toBe(2);
    expect(pf.inbox).toEqual([{ colours: ['y', 'y'] }]);
  });
});

describe('junk sent', () => {
  it('lists line colours chain step by chain step in findLines order, capped at four', () => {
    // The pair's yellow completes row 15. Once it goes, everything above drops a row and rows 12
    // to 15 each become a line against column 4: violet, pink, yellow, violet.
    const { pf, log } = newPlayfield();
    withBoard(
      pf,
      boardRows({
        11: '.vvv....',
        12: '.pppv...',
        13: '.yyyp...',
        14: '.vvvy...',
        [FLOOR]: '.yyyV..P',
      }),
      { a: 'y', b: 'p' },
    );
    for (const held of [{ rotateCcw: true }, { left: true }, {}, { left: true }, {}, { left: true }]) step(pf, held);
    step(pf, { hardDrop: true });
    stepUntil(pf, () => eventsOf(log, 'move.settled').length > 0);
    expect(eventsOf(log, 'line.cleared').map((line) => [line.colour, line.chain])).toEqual([
      ['y', 1],
      ['v', 2],
      ['p', 2],
      ['y', 2],
      ['v', 2],
    ]);
    expect(eventsOf(log, 'move.settled')).toMatchObject([{ lines: 5 }]);
    expect(pf.outbox).toEqual([{ colours: ['y', 'v', 'p', 'y'] }]);
    expect(eventsOf(log, 'junk.sent')).toMatchObject([{ colours: ['y', 'v', 'p', 'y'] }]);
  });
});

describe('findLines', () => {
  it('orders vertical lines by column, then top to bottom within a column', () => {
    const rows: Record<number, string> = {};
    for (const row of [1, 2, 3, 4]) rows[row] = '.p......';
    for (const row of [8, 9, 10, 11]) rows[row] = '.y......';
    for (const row of [12, 13, 14, 15]) rows[row] = 'v.......';
    const lines = findLines(parseGrid(boardRows(rows)));
    expect(lines.map((line) => [line.colour, line.cells[0]?.col, line.cells[0]?.row])).toEqual([
      ['v', 0, 12],
      ['p', 1, 1],
      ['y', 1, 8],
    ]);
  });
});

/** A level's board with its loose squares taken out: the triangles as generation placed them. */
function triangleBoard(level: number, seed: number): Grid {
  return generateLevelBoard(level, seed).map((cell) => (cell?.kind === 'triangle' ? cell : null));
}

describe('level board triangles', () => {
  function triangles(grid: Grid): { col: number; row: number; colour: Colour }[] {
    return grid.flatMap((cell, i) => (cell ? [{ col: i % COLS, row: Math.floor(i / COLS), colour: cell.colour }] : []));
  }

  function anyTwoApart(grid: Grid): boolean {
    return triangles(grid).some(({ col, row }) =>
      [cellAt(grid, col + 2, row), cellAt(grid, col, row + 2)].some((other) => other !== null),
    );
  }

  it('gives the i-th triangle colour COLOURS[i % 3] whenever no colour was ever ruled out', () => {
    const expected: Record<number, Record<Colour, number>> = { 0: { p: 2, y: 1, v: 1 }, 1: { p: 3, y: 3, v: 2 } };
    let unconstrained = 0;
    for (const level of [0, 1]) {
      for (let seed = 1; seed <= 50; seed++) {
        const grid = triangleBoard(level, seed);
        // With no two triangles exactly two apart, no colour was ever illegal, so preference alone decided.
        if (anyTwoApart(grid)) continue;
        unconstrained++;
        const counts: Record<Colour, number> = { p: 0, y: 0, v: 0 };
        for (const { colour } of triangles(grid)) counts[colour]++;
        expect(counts, `level ${level}, seed ${seed}`).toEqual(expected[level]);
      }
    }
    expect(unconstrained).toBeGreaterThan(5);
  });

  it('succeeds for every level from 0 to 20 over 50 seeds', () => {
    for (let level = 0; level <= 20; level++) {
      for (let seed = 1; seed <= 50; seed++) {
        expect(triangles(triangleBoard(level, seed)), `level ${level}, seed ${seed}`).toHaveLength(
          triangleCount(level),
        );
      }
    }
  });
});

describe('settleLock', () => {
  it('ends where the ticked path ends, with the same events, for a two-step chain', () => {
    const chainBoard = boardRows({ [FLOOR]: 'Ppp.yyYV' });
    const ticked = newPlayfield();
    const instant = newPlayfield();
    for (const { pf } of [ticked, instant]) {
      withBoard(pf, chainBoard);
      step(pf, { rotateCcw: true });
    }

    step(ticked.pf, { hardDrop: true });
    stepUntil(ticked.pf, inPlay(ticked.pf, 2));
    settleLock(instant.pf, ghostPlacement(instant.pf) as Placement);

    // The paths lock a tick apart, so the streak window is compared as an offset from each path's own lock.
    const comparable = (log: Log) => {
      const lockTick = eventsOf(log, 'move.settled')[0]?.record.tick ?? Number.NaN;
      return log
        .all()
        .filter((event) => event.type !== 'piece.rotated')
        .map(({ tick: _tick, seq: _seq, ...event }: Stamped<GameEvent>) => {
          if (event.type === 'piece.locked') return { ...event, hard: 'either' };
          if (event.type === 'move.settled') return { ...event, record: { ...event.record, tick: 'either' } };
          if (event.type === 'streak.changed') return { ...event, expiresAt: event.expiresAt - lockTick };
          return event;
        });
    };
    expect(instant.pf.phase).toBe('falling');
    expect(instant.pf.pieceIndex).toBe(2);
    expect(instant.pf.score).toBe(400); // 100 + 200 for the triangles, 100 for the double the two steps make
    expect(hashPlayfield(instant.pf)).toBe(hashPlayfield(ticked.pf));
    expect(comparable(instant.log)).toEqual(comparable(ticked.log));
  });

  it.each([
    { name: 'still able to fall', at: { col: 3, row: 5, orientation: 0 } as Placement },
    { name: 'wholly above the board', at: { col: 0, row: -1, orientation: 1 } as Placement },
  ])('refuses a placement $name', ({ at }) => {
    const { pf } = newPlayfield();
    withBoard(pf, boardRows({ 0: 'P.......', [FLOOR]: 'P.......' }));
    expect(() => settleLock(pf, at)).toThrow(/settleLock: placement/);
  });
});

/** Plays `pieces` pieces: each one taps toward a column picked from its index, then hard drops. */
function playScripted(pf: Playfield, pieces: number, junkBeforePiece = new Map<number, JunkBatch>()): void {
  let piece = -1;
  let plan: Partial<Intent>[] = [];
  for (let tick = 0; tick < 6000 && recordsOfPlayed(pf) < pieces; tick++) {
    if (pf.phase === 'cleared' || pf.phase === 'toppedOut') throw new Error(`playScripted: ended early, ${pf.phase}`);
    if (pf.phase === 'falling' && pf.pieceIndex - 1 !== piece) {
      piece = pf.pieceIndex - 1;
      const batch = junkBeforePiece.get(piece);
      if (batch) pf.inbox.push(batch);
      const shift = ((piece * 5) % COLS) - 3;
      const tap: Partial<Intent> = shift < 0 ? { left: true } : { right: true };
      plan = [
        ...(piece % 3 === 1 ? [{ rotateCcw: true }] : []),
        ...Array.from({ length: Math.abs(shift) }, () => [tap, {}]).flat(),
        { hardDrop: true },
      ];
    }
    step(pf, pf.phase === 'falling' ? (plan.shift() ?? { hardDrop: true }) : {});
  }
}

const settledCounts = new WeakMap<Playfield, number>();
function recordsOfPlayed(pf: Playfield): number {
  return settledCounts.get(pf) ?? 0;
}

/** A live playfield whose `move.settled` events are counted for `playScripted`. */
function countedPlayfield(overrides: Partial<PlayfieldConfig> = {}): { pf: Playfield; log: Log } {
  const log: Log = new EventLog<GameEvent>(5000);
  const counting = {
    emit(event: GameEvent) {
      log.emit(event);
      if (event.type === 'move.settled') settledCounts.set(pf, recordsOfPlayed(pf) + 1);
    },
  };
  const pf = createPlayfield({ ...CONFIG, ...overrides }, counting);
  return { pf, log };
}

describe('a replica', () => {
  const BATCHES: JunkBatch[] = [{ colours: ['p', 'y'] }, { colours: ['v', 'p', 'y'] }];
  const INJECTIONS = () =>
    new Map<number, JunkBatch>([
      [3, BATCHES[0] as JunkBatch],
      [7, BATCHES[1] as JunkBatch],
    ]);

  function replicaOf(overrides: Partial<PlayfieldConfig> = {}) {
    return newPlayfield({ ...overrides, replica: true });
  }

  it('cannot be stepped', () => {
    const { pf } = replicaOf({ seat: 4 });
    expect(() => step(pf)).toThrow('stepPlayfield: seat 4 is a replica; advance it with applyMove');
  });

  it('emits the live board’s events, less moves and turns, for a run with junk', () => {
    const live = countedPlayfield();
    playScripted(live.pf, 12, INJECTIONS());
    const records = recordsOf(live.log);
    expect(records.at(-1)?.junkApplied).toBe(2);

    const replica = replicaOf();
    let queued = 0;
    for (const record of records) {
      while (queued < record.junkApplied) replica.pf.inbox.push(BATCHES[queued++] as JunkBatch);
      expect(applyMove(replica.pf, record)).toEqual({ ok: true });
    }
    const types = (log: Log) =>
      log
        .all()
        .map((event) => event.type)
        .filter((type) => type !== 'piece.moved' && type !== 'piece.rotated');
    const replicaTypes = types(replica.log);
    const liveTypes = types(live.log);
    expect(liveTypes.slice(0, replicaTypes.length)).toEqual(replicaTypes);
    expect(liveTypes.slice(replicaTypes.length)).not.toContain('move.settled');
  });

  it('holds a batch that arrives one record early until the record that counts it', () => {
    const live = countedPlayfield();
    playScripted(live.pf, 6, INJECTIONS());
    const records = recordsOf(live.log);
    const firstWithJunk = records.findIndex((record) => record.junkApplied === 1);
    expect(firstWithJunk).toBeGreaterThan(1);

    const { pf: replica } = replicaOf();
    records.forEach((record, piece) => {
      if (piece === firstWithJunk - 1) replica.inbox.push(BATCHES[0] as JunkBatch);
      expect(applyMove(replica, record), `piece ${piece}`).toEqual({ ok: true });
      expect(replica.junkApplied, `piece ${piece}`).toBe(record.junkApplied);
    });
    expect(replica.inbox).toEqual([]);
  });

  it('reaches a top-out the move’s own lock caused', () => {
    const board = boardRows({ 1: '...PP...' });
    const live = newPlayfield();
    withBoard(live.pf, board);
    step(live.pf, { hardDrop: true });
    stepUntil(live.pf, () => live.pf.phase === 'toppedOut');
    const [record] = recordsOf(live.log) as [MoveRecord];
    const [ended] = eventsOf(live.log, 'playfield.toppedOut') as [Logged<'playfield.toppedOut'>];

    const { pf: replica } = replicaOf();
    withBoard(replica, board);
    expect(applyMove(replica, record)).toEqual({ ok: true });
    expect(replica.phase).toBe('entering');
    expect(applyFinish(replica, ended.finish as FinishRecord)).toEqual({ ok: true });
    expect(replica.phase).toBe('toppedOut');
  });

  it.each([
    {
      name: 'a wrong hash',
      locks: 1,
      reason: 'hash',
      change: (record: MoveRecord) => ({ ...record, hash: record.hash ^ 1 }),
    },
    {
      name: 'a placement still able to fall',
      locks: 0,
      reason: 'placement',
      change: (record: MoveRecord) => ({ ...record, row: record.row - 3 }),
    },
    {
      name: 'a placement wholly above the board',
      locks: 0,
      reason: 'placement',
      change: (record: MoveRecord) => ({ ...record, col: 0, row: -1, orientation: 1 as const }),
    },
  ])('reports $reason for $name and rests with no pair in play', ({ locks, reason, change }) => {
    const board = boardRows({ 0: 'P.......', [FLOOR]: 'P.......' });
    const live = newPlayfield();
    withBoard(live.pf, board);
    step(live.pf, { hardDrop: true });
    stepUntil(live.pf, () => recordsOf(live.log).length > 0);

    const { pf: replica, log: replicaLog } = replicaOf();
    withBoard(replica, board);
    expect(applyMove(replica, change(recordsOf(live.log)[0] as MoveRecord))).toEqual({ ok: false, reason });
    expect(replica.phase).toBe('entering');
    expect(replica.active).toBeNull();
    expect(eventsOf(replicaLog, 'piece.locked'), 'a refused placement is never locked').toHaveLength(locks);
  });

  it('waits on a blocked spawn instead of topping out, then lands the junk that clears it', () => {
    const junkSeed = junkSeedWhere((rng) => junkColumns(2, rng)[0] === 2);
    // The pair locks into the spawn cells on the ledge. Junk pink lands at column 2 and completes
    // row 0 from column 1 to 4, which clears the spawn cells again.
    const board = boardRows({ 0: '.p......', 1: 'PYVPYVPY' });
    const batch: JunkBatch = { colours: ['p', 'y'] };
    const pinkPair: PairColours = { a: 'p', b: 'p' };

    const live = newPlayfield({ junkSeed });
    withBoard(live.pf, board, pinkPair);
    live.pf.inbox.push(batch);
    step(live.pf, { hardDrop: true });
    stepUntil(live.pf, inPlay(live.pf, 2));
    // Off to the left wall, so this pair leaves the spawn cells free.
    for (const held of [{ left: true }, {}, { left: true }, {}, { left: true }, { hardDrop: true }])
      step(live.pf, held);
    stepUntil(live.pf, () => recordsOf(live.log).length === 2);
    const records = recordsOf(live.log);
    expect(records.map((record) => record.junkApplied)).toEqual([0, 1]);

    const { pf: replica } = replicaOf({ junkSeed });
    withBoard(replica, board, pinkPair);
    expect(applyMove(replica, records[0] as MoveRecord)).toEqual({ ok: true });
    expect(replica.phase).toBe('entering');
    replica.inbox.push(batch);
    expect(applyMove(replica, records[1] as MoveRecord)).toEqual({ ok: true });
    expect(hashPlayfield(replica)).toBe(records[1]?.hash);
  });
});
