import { createRng, EventLog, type Stamped } from '@arcade/core';
import { describe, expect, it } from 'vitest';
import type { GameEvent } from './events.ts';
import { gridToAscii, parseGrid } from './grid.ts';
import { hashPlayfield } from './hash.ts';
import { junkColumns } from './junk.ts';
import {
  createPlayfield,
  ghostPlacement,
  type Playfield,
  type PlayfieldConfig,
  playfieldToAscii,
  stepPlayfield,
  summarizePlayfield,
} from './playfield.ts';
import {
  CLEAR_TICKS,
  ENTRY_TICKS,
  LOCK_DELAY_TICKS,
  REPEAT_DELAY_TICKS,
  REPEAT_RATE_TICKS,
  SOFT_DROP_TICKS,
} from './speed.ts';
import { COLOURS, type Grid, type Intent, type JunkBatch, NO_INTENT, type PairColours, ROWS } from './types.ts';

const FLOOR = ROWS - 1;
const PAIR_PY: PairColours = { a: 'p', b: 'y' };
const PAIR_YP: PairColours = { a: 'y', b: 'p' };

const BASE_CONFIG: PlayfieldConfig = {
  seat: 0,
  level: 0,
  speed: 'low',
  pace: 'classic',
  boardSeed: 11,
  sequenceSeed: 22,
  junkSeed: 33,
};

type Log = EventLog<GameEvent>;
type Logged<T extends GameEvent['type']> = Extract<Stamped<GameEvent>, { type: T }>;

function newPlayfield(overrides: Partial<PlayfieldConfig> = {}): { pf: Playfield; log: Log } {
  const log: Log = new EventLog<GameEvent>();
  return { pf: createPlayfield({ ...BASE_CONFIG, ...overrides }, log), log };
}

function modernPlayfield(overrides: Partial<PlayfieldConfig> = {}) {
  return newPlayfield({ pace: 'modern', ...overrides });
}

function eventsOf<T extends GameEvent['type']>(log: Log, type: T): Logged<T>[] {
  return log.all().filter((event): event is Logged<T> => event.type === type);
}

/** A 16-row board as text: rows are given by index from the top, every other row is empty. */
function boardRows(rows: Record<number, string>): string {
  return Array.from({ length: ROWS }, (_, row) => rows[row] ?? '........').join('\n');
}

/** A board row with letters written over chosen columns. */
function withLetters(row: string, letters: Record<number, string>): string {
  return [...row].map((letter, col) => letters[col] ?? letter).join('');
}

function countTriangles(grid: Grid): number {
  return grid.filter((cell) => cell?.kind === 'triangle').length;
}

/** Replaces the board and the pairs in play and next, keeping the triangle count in step. */
function withBoard(pf: Playfield, ascii: string, current: PairColours = PAIR_PY, next: PairColours = PAIR_YP): void {
  if (!pf.active) throw new Error('withBoard: the playfield has no pair in play');
  pf.grid = parseGrid(ascii);
  pf.trianglesLeft = countTriangles(pf.grid);
  pf.active.colours = current;
  pf.next = next;
}

const CORNER_TRIANGLE_ONLY = boardRows({ [FLOOR]: 'P.......' });
const FULL_LEDGE_UNDER_SPAWN = boardRows({ 1: 'PPYYPPYY' });

function intent(held: Partial<Intent> = {}): Intent {
  return { ...NO_INTENT, ...held };
}

/** Steps `ticks` times holding `held`; rotate and hard-drop presses count on the first tick only. */
function run(pf: Playfield, held: Partial<Intent>, ticks: number): void {
  for (let tick = 0; tick < ticks; tick++) {
    const first = tick === 0;
    stepPlayfield(
      pf,
      intent({
        ...held,
        rotateCw: Boolean(held.rotateCw) && first,
        rotateCcw: Boolean(held.rotateCcw) && first,
        hardDrop: Boolean(held.hardDrop) && first,
      }),
    );
  }
}

/** Steps until `done` is true, failing if it takes more than `maxTicks`. Returns the ticks stepped. */
function runUntil(pf: Playfield, done: () => boolean, held: Partial<Intent> = {}, maxTicks = 800): number {
  for (let ticks = 0; ticks < maxTicks; ticks++) {
    if (done()) return ticks;
    run(pf, held, 1);
  }
  if (done()) return maxTicks;
  throw new Error(`runUntil: not reached in ${maxTicks} ticks, playfield was ${pf.phase}\n${playfieldToAscii(pf)}`);
}

function spawnedPieceInPlay(pf: Playfield, pieceNumber: number): boolean {
  return pf.phase === 'falling' && pf.pieceIndex === pieceNumber;
}

const boardRowsOf = (ascii: string) => ascii.split('\n');

/** Where the pair in play is, read off the picture: its first row and leftmost column. */
function pairPosition(pf: Playfield): { row: number; col: number } {
  const lines = boardRowsOf(playfieldToAscii(pf));
  const row = lines.findIndex((line) => /[pyv]/.test(line));
  return { row, col: row < 0 ? -1 : (lines[row] as string).search(/[pyv]/) };
}

function junkSeedWhere(count: number, accept: (columns: number[]) => boolean): number {
  for (let seed = 1; seed < 500; seed++) {
    if (accept(junkColumns(count, createRng(seed)))) return seed;
  }
  throw new Error('junkSeedWhere: no seed below 500 gives the columns this test needs');
}

const PAIR_COLUMNS = [3, 4];
const avoidsPairColumns = (columns: number[]) => columns.every((column) => !PAIR_COLUMNS.includes(column));
const TWO_JUNK: JunkBatch = { colours: ['p', 'y'] };

describe('a new playfield', () => {
  it('has the level triangles, the first pair at columns 3 and 4 of row 0, a next pair, and announces the spawn', () => {
    const { pf, log } = newPlayfield({ level: 5 });
    const spawnRow = boardRowsOf(playfieldToAscii(pf))[0] as string;
    expect(pf.phase).toBe('falling');
    expect(pf.trianglesLeft).toBe(24); // 4 * (5 + 1)
    expect(countTriangles(pf.grid)).toBe(24);
    expect(spawnRow).toMatch(/^\.\.\.[pyv]{2}\.\.\.$/);
    expect(COLOURS).toContain(pf.next.a);
    expect(COLOURS).toContain(pf.next.b);
    expect(eventsOf(log, 'piece.spawned')).toMatchObject([
      { seat: 0, index: 0, colours: { a: spawnRow[3], b: spawnRow[4] } },
    ]);
    expect(summarizePlayfield(pf)).toEqual({
      phase: 'falling',
      level: 5,
      trianglesLeft: 24,
      score: 0,
      pieceIndex: 1,
      chain: 0,
    });
  });
});

describe('falling and steering', () => {
  it('falls one row every 40 ticks at low speed with no input', () => {
    const { pf } = newPlayfield();
    withBoard(pf, CORNER_TRIANGLE_ONLY);
    run(pf, {}, 39);
    expect(pairPosition(pf).row).toBe(0);
    run(pf, {}, 1);
    expect(pairPosition(pf).row).toBe(1);
    run(pf, {}, 39);
    expect(pairPosition(pf).row).toBe(1);
    run(pf, {}, 1);
    expect(pairPosition(pf).row).toBe(2);
  });

  it('moves left once at once, again after the repeat delay, then at the repeat rate, and stops at the wall', () => {
    const { pf } = newPlayfield();
    withBoard(pf, CORNER_TRIANGLE_ONLY);
    const movedOnTicks: number[] = [];
    let column = pairPosition(pf).col;
    for (let tick = 1; tick <= 40; tick++) {
      run(pf, { left: true }, 1);
      const now = pairPosition(pf).col;
      if (now !== column) movedOnTicks.push(tick);
      column = now;
    }
    expect(movedOnTicks).toEqual([1, 1 + REPEAT_DELAY_TICKS, 1 + REPEAT_DELAY_TICKS + REPEAT_RATE_TICKS]);
    expect(column).toBe(0);
  });

  it('falls a row every 2 ticks while down is held, and locks on touching down in Classic', () => {
    const { pf, log } = newPlayfield();
    withBoard(pf, CORNER_TRIANGLE_ONLY);
    run(pf, { down: true }, 10);
    expect(pairPosition(pf).row).toBe(5);
    runUntil(pf, () => eventsOf(log, 'piece.locked').length > 0, { down: true });
    expect(eventsOf(log, 'piece.locked')).toMatchObject([{ seat: 0, index: 0, hard: false }]);
    expect(boardRowsOf(gridToAscii(pf.grid))[FLOOR]).toBe('P..py...');
  });

  it('does not lock on the tick a soft drop reaches the resting row, and locks one soft-drop step later', () => {
    const { pf, log } = newPlayfield();
    withBoard(pf, CORNER_TRIANGLE_ONLY);
    let restedOn = 0;
    let lockedOn = 0;
    for (let tick = 1; tick <= 60 && lockedOn === 0; tick++) {
      run(pf, { down: true }, 1);
      if (restedOn === 0 && pairPosition(pf).row === FLOOR) restedOn = tick;
      if (eventsOf(log, 'piece.locked').length > 0) lockedOn = tick;
    }
    expect(restedOn).toBeGreaterThan(0);
    expect(lockedOn).toBe(restedOn + SOFT_DROP_TICKS);
  });

  it('lets a grounded Classic pair slide before its gravity tick, then locks it on that tick', () => {
    const { pf, log } = newPlayfield();
    withBoard(pf, boardRows({ 1: '...PP...', [FLOOR]: 'P.......' }));
    run(pf, { right: true }, 1);
    expect(pairPosition(pf)).toEqual({ row: 0, col: 4 });
    run(pf, {}, 38);
    expect(eventsOf(log, 'piece.locked')).toEqual([]);
    run(pf, {}, 1); // tick 40, the low-speed gravity tick
    expect(eventsOf(log, 'piece.locked')).toMatchObject([{ index: 0, hard: false }]);
    expect(boardRowsOf(gridToAscii(pf.grid))[0]).toBe('....py..');
  });

  it('ignores hard drop in Classic', () => {
    const { pf, log } = newPlayfield();
    withBoard(pf, CORNER_TRIANGLE_ONLY);
    run(pf, { hardDrop: true }, 2);
    expect(eventsOf(log, 'piece.locked')).toEqual([]);
    expect(pairPosition(pf).row).toBe(0);
  });

  it('speeds gravity up one index after 10 pieces have locked', () => {
    const { pf } = modernPlayfield();
    const colours = [PAIR_PY, PAIR_YP];
    withBoard(pf, CORNER_TRIANGLE_ONLY, PAIR_PY, PAIR_YP);
    for (let piece = 0; piece < 10; piece++) {
      pf.next = colours[(piece + 1) % 2] as PairColours;
      run(pf, { hardDrop: true }, 1);
      runUntil(pf, () => spawnedPieceInPlay(pf, piece + 2));
    }
    run(pf, {}, 37);
    expect(pairPosition(pf).row).toBe(0);
    run(pf, {}, 1); // gravity table index 16: 38 ticks per row
    expect(pairPosition(pf).row).toBe(1);
  });
});

describe('Modern pace', () => {
  it('locks at the ghost row in the same tick on hard drop, announcing a hard lock', () => {
    const { pf, log } = modernPlayfield();
    withBoard(pf, boardRows({ 14: '...PP...' }));
    expect(ghostPlacement(pf)).toEqual({ col: 3, row: 13, orientation: 0 });
    run(pf, { hardDrop: true }, 1);
    expect(eventsOf(log, 'piece.locked')).toMatchObject([{ index: 0, hard: true }]);
    expect(boardRowsOf(gridToAscii(pf.grid))[13]).toBe('...py...');
  });

  it('puts the ghost where a hard drop lands, after steering and turning', () => {
    const { pf, log } = modernPlayfield();
    withBoard(pf, boardRows({ 12: '.PP.....', [FLOOR]: '......PP' }));
    run(pf, { rotateCcw: true }, 1);
    run(pf, { left: true }, 1);
    const ghost = ghostPlacement(pf);
    expect(ghost).toEqual({ col: 2, row: 11, orientation: 1 });
    run(pf, { hardDrop: true }, 1);
    const [settled] = eventsOf(log, 'move.settled');
    expect(settled?.record).toMatchObject({ col: 2, row: 11, orientation: 1 });
  });

  it('locks a grounded pair 15 ticks after its last move', () => {
    const { pf, log } = modernPlayfield();
    withBoard(pf, FULL_LEDGE_UNDER_SPAWN);
    run(pf, { right: true }, 1);
    run(pf, {}, LOCK_DELAY_TICKS - 1);
    expect(eventsOf(log, 'piece.locked')).toEqual([]);
    run(pf, {}, 1);
    expect(eventsOf(log, 'piece.locked')).toMatchObject([{ index: 0, hard: false }]);
    expect(boardRowsOf(gridToAscii(pf.grid))[0]).toBe('....py..');
  });

  it('locks a grounded pair by the 30th grounded tick even when it is turned on every tick', () => {
    const { pf, log } = modernPlayfield();
    withBoard(pf, FULL_LEDGE_UNDER_SPAWN);
    let lockedOn = 0;
    for (let tick = 1; tick <= 60 && lockedOn === 0; tick++) {
      run(pf, { rotateCcw: true }, 1);
      if (eventsOf(log, 'piece.locked').length > 0) lockedOn = tick;
    }
    expect(lockedOn).toBe(30);
  });

  it('is not locked by soft drop on a grounded pair before the lock delay runs out', () => {
    const { pf, log } = modernPlayfield();
    withBoard(pf, FULL_LEDGE_UNDER_SPAWN);
    run(pf, { right: true, down: true }, 1);
    run(pf, { down: true }, LOCK_DELAY_TICKS - 1);
    expect(eventsOf(log, 'piece.locked')).toEqual([]);
    run(pf, { down: true }, 1);
    expect(eventsOf(log, 'piece.locked')).toHaveLength(1);
  });

  it('counts grounded ticks over the whole piece, so sliding off a ledge and landing again does not reset them', () => {
    const { pf, log } = modernPlayfield();
    withBoard(pf, boardRows({ 1: '...PP...', 3: '.....PP.' }));
    const wiggleEvery = 5; // keeps the lock delay alive so only the 30-tick cap can lock the pair
    const groundedBeforeSliding = 2; // ticks 1 and 2, spawned on the first ledge
    let landedOn = 0;
    let lockedOn = 0;
    for (let tick = 1; tick <= 100 && lockedOn === 0; tick++) {
      const sinceLanding = landedOn === 0 ? 0 : tick - landedOn;
      run(
        pf,
        {
          right: tick === 1 || tick === 3,
          down: tick >= 3,
          rotateCcw: landedOn > 0 && sinceLanding % wiggleEvery === 4,
        },
        1,
      );
      if (landedOn === 0 && pairPosition(pf).row === 2) landedOn = tick;
      if (eventsOf(log, 'piece.locked').length > 0) lockedOn = tick;
    }
    expect(landedOn).toBeGreaterThan(0);
    const groundedTicksAfterLanding = 30 - groundedBeforeSliding;
    expect(lockedOn).toBe(landedOn + groundedTicksAfterLanding - 1);
  });
});

describe('locking a pair', () => {
  it('discards a half that locks above row 0 and keeps the other', () => {
    const { pf } = modernPlayfield();
    withBoard(pf, boardRows({ 1: '...P....' }));
    run(pf, { rotateCcw: true }, 1);
    run(pf, { hardDrop: true }, 1);
    expect(gridToAscii(pf.grid)).toBe(boardRows({ 0: '...p....', 1: '...P....' }));
  });
});

describe('clearing', () => {
  const ONE_TRIANGLE_LINE = boardRows({ [FLOOR]: 'Ppp....V' });
  const TWO_TRIANGLE_LINE = boardRows({ [FLOOR]: 'PPp....V' });

  /** Locks the first pair with a hard drop and runs until the lines are shown as clearing. */
  function lockIntoClearing(pf: Playfield): void {
    run(pf, { hardDrop: true }, 1);
    runUntil(pf, () => pf.phase === 'clearing', {}, 10);
  }

  it('shows a completed line as clearing for 18 ticks, then removes it and scores one triangle at 100', () => {
    const { pf, log } = modernPlayfield();
    withBoard(pf, ONE_TRIANGLE_LINE);
    lockIntoClearing(pf);
    expect(eventsOf(log, 'line.cleared')).toMatchObject([
      {
        seat: 0,
        colour: 'p',
        chain: 1,
        cells: [
          { col: 0, row: FLOOR, colour: 'p', kind: 'triangle' },
          { col: 1, row: FLOOR, colour: 'p', kind: 'square' },
          { col: 2, row: FLOOR, colour: 'p', kind: 'square' },
          { col: 3, row: FLOOR, colour: 'p', kind: 'square' },
        ],
      },
    ]);
    run(pf, {}, CLEAR_TICKS - 1);
    expect(pf.phase).toBe('clearing');
    expect(boardRowsOf(gridToAscii(pf.grid))[FLOOR]).toBe('Ppppy..V');
    run(pf, {}, 1);
    expect(boardRowsOf(gridToAscii(pf.grid))[FLOOR]).toBe('....y..V');
    expect(pf.score).toBe(100);
    expect(pf.trianglesLeft).toBe(1);
  });

  it('scores two triangles cleared in one move 100 then 200', () => {
    const { pf } = modernPlayfield();
    withBoard(pf, TWO_TRIANGLE_LINE);
    lockIntoClearing(pf);
    run(pf, {}, CLEAR_TICKS);
    expect(pf.score).toBe(300);
    expect(pf.trianglesLeft).toBe(1);
  });

  it.each([
    { speed: 'medium' as const, score: 200 },
    { speed: 'high' as const, score: 300 },
  ])('multiplies the score for $speed speed', ({ speed, score }) => {
    const { pf } = modernPlayfield({ speed });
    withBoard(pf, ONE_TRIANGLE_LINE);
    lockIntoClearing(pf);
    run(pf, {}, CLEAR_TICKS);
    expect(pf.score).toBe(score);
  });

  it('carries a chain: a square that falls into a second line is chain step 2 of one settled move', () => {
    const { pf, log } = modernPlayfield();
    withBoard(pf, boardRows({ [FLOOR]: 'Ppp.yyYV' }));
    run(pf, { rotateCcw: true }, 1);
    run(pf, { hardDrop: true }, 1);
    runUntil(pf, () => eventsOf(log, 'move.settled').length > 0);
    expect(eventsOf(log, 'line.cleared')).toMatchObject([
      { colour: 'p', chain: 1 },
      {
        colour: 'y',
        chain: 2,
        cells: [
          { col: 3, row: FLOOR, colour: 'y', kind: 'square' },
          { col: 4, row: FLOOR, colour: 'y', kind: 'square' },
          { col: 5, row: FLOOR, colour: 'y', kind: 'square' },
          { col: 6, row: FLOOR, colour: 'y', kind: 'triangle' },
        ],
      },
    ]);
    expect(eventsOf(log, 'chain.step').filter((step) => step.chain >= 2)).toMatchObject([{ chain: 2 }]);
    expect(eventsOf(log, 'move.settled')).toMatchObject([{ lines: 2, triangles: 2, record: { index: 0 } }]);
    expect(boardRowsOf(gridToAscii(pf.grid))[FLOOR]).toBe('.......V');
    expect(pf.score).toBe(400); // 100 for the 1st triangle of the move, 200 for the 2nd, 100 for the double
  });

  it('sends one junk batch of two colours for a two-line move, and nothing for a one-line move', () => {
    const twoLines = modernPlayfield();
    withBoard(twoLines.pf, boardRows({ [FLOOR]: 'Ppp.yyYV' }));
    run(twoLines.pf, { rotateCcw: true }, 1);
    run(twoLines.pf, { hardDrop: true }, 1);
    runUntil(twoLines.pf, () => spawnedPieceInPlay(twoLines.pf, 2));
    expect(twoLines.pf.outbox).toEqual([{ colours: ['p', 'y'] }]);
    expect(eventsOf(twoLines.log, 'junk.sent')).toMatchObject([{ seat: 0, colours: ['p', 'y'] }]);

    const oneLine = modernPlayfield();
    withBoard(oneLine.pf, ONE_TRIANGLE_LINE);
    run(oneLine.pf, { hardDrop: true }, 1);
    runUntil(oneLine.pf, () => spawnedPieceInPlay(oneLine.pf, 2));
    expect(oneLine.pf.outbox).toEqual([]);
    expect(eventsOf(oneLine.log, 'junk.sent')).toEqual([]);
  });
});

describe('incoming junk', () => {
  it('lands queued junk before the next spawn at the stream columns, and lets it fall to rest', () => {
    const junkSeed = junkSeedWhere(2, avoidsPairColumns);
    const [first, second] = junkColumns(2, createRng(junkSeed)) as [number, number];
    const { pf, log } = modernPlayfield({ junkSeed });
    withBoard(pf, boardRows({ [FLOOR]: '....V...' }));
    pf.inbox.push(TWO_JUNK);
    run(pf, { hardDrop: true }, 1);
    runUntil(pf, () => spawnedPieceInPlay(pf, 2));
    expect(gridToAscii(pf.grid)).toBe(
      boardRows({ 14: '...py...', [FLOOR]: withLetters('....V...', { [first]: 'p', [second]: 'y' }) }),
    );
    expect(pf.junkApplied).toBe(1);
    expect(pf.inbox).toEqual([]);
    expect(eventsOf(log, 'junk.dropped')).toMatchObject([{ seat: 0, columns: [first, second], colours: ['p', 'y'] }]);
    const order = log
      .all()
      .map((event) => event.type)
      .filter((type) => ['piece.spawned', 'move.settled', 'junk.dropped'].includes(type));
    expect(order).toEqual(['piece.spawned', 'move.settled', 'junk.dropped', 'piece.spawned']);
  });

  it('scores a line junk completes and sends no junk back, even for two lines at once', () => {
    const junkSeed = junkSeedWhere(2, avoidsPairColumns);
    const [pinkColumn, yellowColumn] = junkColumns(2, createRng(junkSeed)) as [number, number];
    const { pf, log } = modernPlayfield({ junkSeed });
    withBoard(
      pf,
      boardRows({
        13: withLetters('........', { [pinkColumn]: 'p', [yellowColumn]: 'y' }),
        14: withLetters('........', { [pinkColumn]: 'p', [yellowColumn]: 'y' }),
        [FLOOR]: withLetters('....V...', { [pinkColumn]: 'P', [yellowColumn]: 'Y' }),
      }),
    );
    pf.inbox.push(TWO_JUNK);
    run(pf, { hardDrop: true }, 1);
    runUntil(pf, () => spawnedPieceInPlay(pf, 2));
    expect(eventsOf(log, 'line.cleared')).toHaveLength(2);
    expect(pf.score).toBe(300); // 100 for the pink column's triangle, 200 for the yellow one
    expect(pf.trianglesLeft).toBe(1);
    expect(pf.outbox).toEqual([]);
    expect(eventsOf(log, 'junk.sent')).toEqual([]);
  });

  it('starts a fresh 100, 200 ladder for junk after the move before it scored', () => {
    const junkSeed = junkSeedWhere(2, avoidsPairColumns);
    const [pinkColumn, yellowColumn] = junkColumns(2, createRng(junkSeed)) as [number, number];
    const { pf } = modernPlayfield({ junkSeed });
    withBoard(
      pf,
      boardRows({
        13: withLetters('...p....', { [pinkColumn]: 'p', [yellowColumn]: 'y' }),
        14: withLetters('...p....', { [pinkColumn]: 'p', [yellowColumn]: 'y' }),
        [FLOOR]: withLetters('...PV...', { [pinkColumn]: 'P', [yellowColumn]: 'Y' }),
      }),
    );
    pf.inbox.push(TWO_JUNK);
    run(pf, { rotateCcw: true }, 1);
    run(pf, { hardDrop: true }, 1); // the vertical pair completes column 3: one triangle, 100
    runUntil(pf, () => spawnedPieceInPlay(pf, 2));
    expect(pf.score).toBe(100 + 100 + 200);
    expect(pf.trianglesLeft).toBe(1);
  });

  it('does not drop a batch pushed during the entering wait until the next move has settled', () => {
    const { pf, log } = modernPlayfield();
    withBoard(pf, CORNER_TRIANGLE_ONLY);
    run(pf, { hardDrop: true }, 1);
    runUntil(pf, () => pf.phase === 'entering', {}, 10);
    pf.inbox.push(TWO_JUNK);
    run(pf, {}, ENTRY_TICKS + 1);
    expect(spawnedPieceInPlay(pf, 2)).toBe(true);
    expect(eventsOf(log, 'junk.dropped')).toEqual([]);
    expect(pf.junkApplied).toBe(0);

    run(pf, { hardDrop: true }, 1);
    runUntil(pf, () => spawnedPieceInPlay(pf, 3));
    expect(eventsOf(log, 'junk.dropped')).toHaveLength(1);
    expect(pf.junkApplied).toBe(1);
    expect(pf.inbox).toEqual([]);
  });
});

describe('ending', () => {
  it('ends in cleared when the last triangle goes, with playfield.cleared and no further spawn', () => {
    const { pf, log } = modernPlayfield();
    withBoard(pf, boardRows({ [FLOOR]: 'Ppp.....' }));
    run(pf, { hardDrop: true }, 1);
    runUntil(pf, () => pf.phase === 'cleared');
    run(pf, {}, 60);
    expect(pf.phase).toBe('cleared');
    expect(eventsOf(log, 'playfield.cleared')).toHaveLength(1);
    expect(eventsOf(log, 'piece.spawned')).toHaveLength(1);
  });

  it('tops out when the next pair spawns onto an occupied cell', () => {
    const { pf, log } = modernPlayfield();
    withBoard(pf, boardRows({ 1: '...PP...' }));
    run(pf, { hardDrop: true }, 1);
    runUntil(pf, () => pf.phase === 'toppedOut');
    expect(eventsOf(log, 'playfield.toppedOut')).toHaveLength(1);
    expect(eventsOf(log, 'piece.spawned')).toHaveLength(1);
  });

  it('puts a FinishRecord whose hash equals the playfield hash on the cleared event', () => {
    const { pf, log } = modernPlayfield();
    withBoard(pf, boardRows({ [FLOOR]: 'Ppp.....' }));
    run(pf, { hardDrop: true }, 1);
    runUntil(pf, () => eventsOf(log, 'playfield.cleared').length > 0);
    const [ended] = eventsOf(log, 'playfield.cleared');
    expect(ended?.finish).toEqual({
      outcome: 'cleared',
      index: pf.pieceIndex,
      tick: pf.tick,
      junkApplied: pf.junkApplied,
      hash: hashPlayfield(pf),
    });
  });

  it('puts a FinishRecord whose hash equals the playfield hash on the toppedOut event', () => {
    const { pf, log } = modernPlayfield();
    withBoard(pf, boardRows({ 1: '...PP...' }));
    run(pf, { hardDrop: true }, 1);
    runUntil(pf, () => eventsOf(log, 'playfield.toppedOut').length > 0);
    const [ended] = eventsOf(log, 'playfield.toppedOut');
    expect(ended?.finish).toEqual({
      outcome: 'toppedOut',
      index: pf.pieceIndex,
      tick: pf.tick,
      junkApplied: pf.junkApplied,
      hash: hashPlayfield(pf),
    });
  });
});

describe('determinism', () => {
  const dropEveryTick = intent({ hardDrop: true });

  function settledHashes(pf: Playfield, log: Log, firstIntent: Intent, ticks: number): number[] {
    stepPlayfield(pf, firstIntent);
    for (let tick = 1; tick < ticks; tick++) stepPlayfield(pf, dropEveryTick);
    return eventsOf(log, 'move.settled').map((event) => event.record.hash);
  }

  it('gives two playfields with the same config and intents equal hashes after every settled move', () => {
    const a = modernPlayfield();
    const b = modernPlayfield();
    const hashesA = settledHashes(a.pf, a.log, dropEveryTick, 80);
    const hashesB = settledHashes(b.pf, b.log, dropEveryTick, 80);
    expect(hashesA.length).toBeGreaterThanOrEqual(3);
    expect(hashesA).toEqual(hashesB);
  });

  it('gives different hashes when one piece locks a column over', () => {
    const straight = modernPlayfield();
    const aside = modernPlayfield();
    const [straightHash] = settledHashes(straight.pf, straight.log, dropEveryTick, 20);
    const [asideHash] = settledHashes(aside.pf, aside.log, intent({ left: true }), 20);
    expect(straightHash).toBeDefined();
    expect(asideHash).toBeDefined();
    expect(asideHash).not.toBe(straightHash);
  });
});
