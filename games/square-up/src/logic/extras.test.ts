/**
 * Combos and the streak, played through a real playfield: each move sets a small ASCII board under
 * the pair in play, hard-drops it (Modern pace) and runs until the next pair is in play.
 */
import { createRng, EventLog, type Stamped } from '@arcade/core';
import { describe, expect, it } from 'vitest';
import type { GameEvent } from './events.ts';
import { parseGrid } from './grid.ts';
import { junkColumns } from './junk.ts';
import { createMatch, nextGame, stepMatch } from './match.ts';
import { createPlayfield, type Playfield, type PlayfieldConfig, stepPlayfield } from './playfield.ts';
import { type Intent, NO_INTENT, type PairColours, ROWS } from './types.ts';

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
const PINK_YELLOW: PairColours = { a: 'p', b: 'y' };

/** The pair lands at columns 3 and 4: pink completes `Ppp` into a line of four with one triangle. */
const ONE_TRIANGLE_LINE = boardRows({ [FLOOR]: 'Ppp....V' });
/** Pink and yellow each complete a floor run with a triangle at its end: a double. */
const DOUBLE = boardRows({ 14: 'V.......', [FLOOR]: 'Ppp..yyY' });
/** Pink and yellow each complete a run of squares on the floor: a double with no triangle. */
const SQUARES_DOUBLE = boardRows({ 14: 'V.......', [FLOOR]: 'ppp..yyy' });
/** Nothing lines up. */
const NO_LINE = boardRows({ [FLOOR]: 'P......V' });

type Log = EventLog<GameEvent>;
type Logged<T extends GameEvent['type']> = Extract<Stamped<GameEvent>, { type: T }>;

function boardRows(rows: Record<number, string>): string {
  return Array.from({ length: ROWS }, (_, row) => rows[row] ?? '........').join('\n');
}

function newPlayfield(overrides: Partial<PlayfieldConfig> = {}): { pf: Playfield; log: Log } {
  const log: Log = new EventLog<GameEvent>(5000);
  return { pf: createPlayfield({ ...CONFIG, ...overrides }, log), log };
}

function eventsOf<T extends GameEvent['type']>(log: Log, type: T): Logged<T>[] {
  return log.all().filter((event): event is Logged<T> => event.type === type);
}

function step(pf: Playfield, held: Partial<Intent> = {}): void {
  stepPlayfield(pf, { ...NO_INTENT, ...held });
}

function stepUntil(pf: Playfield, done: () => boolean, maxTicks = 2000): void {
  for (let tick = 0; tick < maxTicks && !done(); tick++) step(pf);
  if (!done()) throw new Error(`stepUntil: not reached in ${maxTicks} ticks; phase ${pf.phase}`);
}

/** Puts `ascii` under the pair in play, as if the board had always looked like that. */
function withBoard(pf: Playfield, ascii: string): void {
  if (!pf.active) throw new Error('withBoard: the playfield has no pair in play');
  pf.grid = parseGrid(ascii);
  pf.trianglesLeft = pf.grid.filter((cell) => cell?.kind === 'triangle').length;
  pf.active.colours = PINK_YELLOW;
}

/**
 * One move on `ascii`: hard drop at once, or let gravity bring the pair down when `slow`. Returns
 * the points it scored once the next pair is in play.
 */
function play(pf: Playfield, ascii: string, { slow = false } = {}): number {
  stepUntil(pf, () => pf.phase === 'falling');
  withBoard(pf, ascii);
  const before = pf.score;
  const piece = pf.pieceIndex;
  if (!slow) step(pf, { hardDrop: true });
  stepUntil(pf, () => pf.phase === 'cleared' || (pf.phase === 'falling' && pf.pieceIndex === piece + 1));
  return pf.score - before;
}

describe('combos', () => {
  it('a double scores 100 on top of its triangles and reports it on move.settled', () => {
    const { pf, log } = newPlayfield();
    expect(play(pf, DOUBLE)).toBe(100 + 200 + 100);
    expect(eventsOf(log, 'move.settled')).toMatchObject([{ lines: 2, triangles: 2, combo: 100 }]);
  });

  it('scores a double with no triangles in it, at medium speed twice over', () => {
    const { pf, log } = newPlayfield({ speed: 'medium' });
    expect(play(pf, SQUARES_DOUBLE)).toBe(200);
    expect(eventsOf(log, 'move.settled')).toMatchObject([{ lines: 2, triangles: 0, combo: 200 }]);
  });

  it('a one-line move reports no combo', () => {
    const { pf, log } = newPlayfield();
    expect(play(pf, ONE_TRIANGLE_LINE)).toBe(100);
    expect(eventsOf(log, 'move.settled')).toMatchObject([{ lines: 1, combo: 0 }]);
  });
});

describe('the streak', () => {
  it('rises for triangle clears inside the window, and the move after a rise scores at 5/4', () => {
    const { pf, log } = newPlayfield();
    const scored = [play(pf, ONE_TRIANGLE_LINE), play(pf, ONE_TRIANGLE_LINE), play(pf, ONE_TRIANGLE_LINE)];
    expect(scored).toEqual([100, 100, 125]);
    const changes = eventsOf(log, 'streak.changed');
    const locks = eventsOf(log, 'move.settled').map((event) => event.record.tick);
    expect(changes.map(({ seat, streak, expiresAt }) => ({ seat, streak, expiresAt }))).toEqual(
      locks.slice(1).map((tick, i) => ({ seat: 0, streak: i + 1, expiresAt: tick + 600 })),
    );
    expect(pf.streak.streak).toBe(2);
  });

  it('resets to 0 for a triangle clear after the window has closed, which also scores unmultiplied', () => {
    const { pf, log } = newPlayfield();
    play(pf, ONE_TRIANGLE_LINE);
    play(pf, ONE_TRIANGLE_LINE);
    play(pf, ONE_TRIANGLE_LINE);
    // Letting gravity bring a pair down the whole board takes longer than the 600-tick window.
    play(pf, NO_LINE, { slow: true });
    expect(pf.tick).toBeGreaterThan(pf.streak.expiresAt);
    expect(play(pf, ONE_TRIANGLE_LINE)).toBe(100);
    expect(eventsOf(log, 'streak.changed').map((event) => event.streak)).toEqual([1, 2, 0]);
  });

  it('is left alone by a move that clears no triangle between two that do', () => {
    const { pf, log } = newPlayfield();
    play(pf, ONE_TRIANGLE_LINE);
    play(pf, ONE_TRIANGLE_LINE);
    const streak = { ...pf.streak };
    play(pf, NO_LINE);
    play(pf, SQUARES_DOUBLE);
    expect(pf.streak).toEqual(streak);
    expect(play(pf, ONE_TRIANGLE_LINE)).toBe(125);
    expect(eventsOf(log, 'streak.changed').map((event) => event.streak)).toEqual([1, 2]);
  });

  it('stops at 5, where triangles score 9/4', () => {
    const { pf, log } = newPlayfield();
    const scored = Array.from({ length: 8 }, () => play(pf, ONE_TRIANGLE_LINE));
    expect(scored).toEqual([100, 100, 125, 150, 175, 200, 225, 225]);
    // Only changes of value are announced; a clear at the cap still restarts the window.
    expect(eventsOf(log, 'streak.changed').map((event) => event.streak)).toEqual([1, 2, 3, 4, 5]);
    const lastLock = eventsOf(log, 'move.settled').at(-1)?.record.tick ?? Number.NaN;
    expect(pf.streak).toEqual({ streak: 5, expiresAt: lastLock + 600 });
  });

  it('starts at 0 on the next level', () => {
    const log: Log = new EventLog<GameEvent>(5000);
    const match = createMatch(
      { mode: 'solo', seed: 9, pace: 'modern', seats: [{ level: 0, speed: 'low' }], winsNeeded: 1, evenItOut: false },
      log,
    );
    const seat = () => match.seats[0] as Playfield;
    for (let move = 0; move < 3; move++) {
      for (let tick = 0; tick < 100 && seat().phase !== 'falling'; tick++) stepMatch(match, [NO_INTENT]);
      withBoard(seat(), move < 2 ? ONE_TRIANGLE_LINE : boardRows({ [FLOOR]: 'Ppp.....' }));
      stepMatch(match, [{ ...NO_INTENT, hardDrop: true }]);
      for (let tick = 0; tick < 100 && seat().phase !== 'falling' && match.status === 'playing'; tick++) {
        stepMatch(match, [NO_INTENT]);
      }
    }
    expect(match.status).toBe('between');
    expect(seat().streak.streak).toBe(2);
    nextGame(match);
    expect(seat().streak).toEqual({ streak: 0, expiresAt: 0 });
  });
});

describe('junk-caused clears', () => {
  it('score their triangles plainly and leave the streak and combo alone', () => {
    // A batch of two lands at columns 0 and 4 for this junk seed; the pink one completes column 0
    // and the yellow one lands on the pair's yellow half.
    const { pf, log } = newPlayfield({ junkSeed: junkSeedFor(0) });
    play(pf, ONE_TRIANGLE_LINE);
    play(pf, ONE_TRIANGLE_LINE);
    expect(pf.streak.streak).toBe(1);
    const streak = { ...pf.streak };
    const stackOnColumn0 = boardRows({ 12: 'p.......', 13: 'p.......', 14: 'P.......', [FLOOR]: 'Y......V' });
    stepUntil(pf, () => pf.phase === 'falling');
    withBoard(pf, stackOnColumn0);
    pf.inbox.push({ colours: ['p', 'y'] });
    const before = pf.score;
    const settledBefore = eventsOf(log, 'move.settled').length;
    step(pf, { hardDrop: true });
    stepUntil(pf, () => pf.junkApplied === 1 && pf.phase === 'falling');
    expect(eventsOf(log, 'line.cleared').at(-1)).toMatchObject({ colour: 'p', chain: 1 });
    // The pair cleared nothing; the junk's line held one triangle at 100, with no streak multiplier.
    expect(pf.score - before).toBe(100);
    expect(pf.streak).toEqual(streak);
    expect(eventsOf(log, 'move.settled').slice(settledBefore)).toMatchObject([{ lines: 0, combo: 0 }]);
    expect(eventsOf(log, 'streak.changed')).toHaveLength(1);
  });
});

/** The first junk seed whose first batch of two starts at `column`. */
function junkSeedFor(column: number): number {
  for (let seed = 1; seed < 500; seed++) if (junkColumns(2, createRng(seed))[0] === column) return seed;
  throw new Error(`junkSeedFor: no seed below 500 starts a batch of two at column ${column}`);
}
