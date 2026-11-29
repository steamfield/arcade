import { createRng, EventLog, type Stamped } from '@arcade/core';
import { describe, expect, it } from 'vitest';
import type { GameEvent } from './events.ts';
import { parseGrid } from './grid.ts';
import { hashPlayfield } from './hash.ts';
import { junkColumns } from './junk.ts';
import { createPlayfield, ghostPlacement, type Playfield, type PlayfieldConfig, stepPlayfield } from './playfield.ts';
import { applyMove } from './replica.ts';
import { settleLock } from './settle.ts';
import { type Intent, type JunkBatch, type MoveRecord, NO_INTENT, type PairColours, ROWS } from './types.ts';

const CONFIG: PlayfieldConfig = {
  seat: 0,
  level: 0,
  speed: 'low',
  pace: 'modern',
  boardSeed: 3,
  sequenceSeed: 4,
  junkSeed: 5,
};

type Log = EventLog<GameEvent>;

function newPlayfield(overrides: Partial<PlayfieldConfig> = {}): { pf: Playfield; log: Log } {
  const log: Log = new EventLog<GameEvent>();
  return { pf: createPlayfield({ ...CONFIG, ...overrides }, log), log };
}

function boardRows(rows: Record<number, string>): string {
  return Array.from({ length: ROWS }, (_, row) => rows[row] ?? '........').join('\n');
}

function withBoard(pf: Playfield, ascii: string, colours: PairColours): void {
  if (!pf.active) throw new Error('withBoard: the playfield has no pair in play');
  pf.grid = parseGrid(ascii);
  pf.trianglesLeft = pf.grid.filter((cell) => cell?.kind === 'triangle').length;
  pf.active.colours = colours;
}

function step(pf: Playfield, held: Partial<Intent> = {}): void {
  stepPlayfield(pf, { ...NO_INTENT, ...held });
}

function runUntilPiece(pf: Playfield, pieceNumber: number): void {
  for (let tick = 0; tick < 800; tick++) {
    if (pf.phase === 'falling' && pf.pieceIndex === pieceNumber) return;
    step(pf);
  }
  throw new Error(`runUntilPiece: piece ${pieceNumber} never spawned; phase ${pf.phase}`);
}

/** Events with the parts that legitimately differ between the two paths left out. */
function comparable(log: Log): unknown[] {
  return log
    .all()
    .filter((event) => event.type !== 'piece.rotated')
    .map(({ tick: _tick, seq: _seq, ...event }: Stamped<GameEvent>) => {
      if (event.type === 'piece.locked') return { ...event, hard: 'either' };
      if (event.type === 'move.settled') return { ...event, record: { ...event.record, tick: 'either' } };
      return event;
    });
}

describe('settleLock', () => {
  it('ends where the ticked path ends, with the same events, for a two-step chain', () => {
    const chainBoard = boardRows({ [ROWS - 1]: 'Ppp.yyYV' });
    const ticked = newPlayfield();
    const instant = newPlayfield();
    for (const { pf } of [ticked, instant]) {
      withBoard(pf, chainBoard, { a: 'p', b: 'y' });
      step(pf, { rotateCcw: true });
    }

    step(ticked.pf, { hardDrop: true });
    runUntilPiece(ticked.pf, 2);
    settleLock(instant.pf, ghostPlacement(instant.pf) as NonNullable<ReturnType<typeof ghostPlacement>>);

    expect(instant.pf.phase).toBe('falling');
    expect(instant.pf.pieceIndex).toBe(2);
    expect(instant.pf.score).toBe(300);
    expect(hashPlayfield(instant.pf)).toBe(hashPlayfield(ticked.pf));
    expect(comparable(instant.log)).toEqual(comparable(ticked.log));
  });
});

describe('a replica whose next spawn is blocked until junk clears it', () => {
  it('waits instead of topping out, then lands the junk and follows the next move', () => {
    const junkSeed = (() => {
      for (let seed = 1; seed < 500; seed++) if (junkColumns(2, createRng(seed))[0] === 2) return seed;
      throw new Error('no junk seed below 500 starts at column 2');
    })();
    // The pair locks into the spawn cells on the ledge. Junk pink lands at column 2 and completes
    // row 0 from column 1 to 4, which clears the spawn cells again.
    const board = boardRows({ 0: '.p......', 1: 'PYVPYVPY' });
    const batch: JunkBatch = { colours: ['p', 'y'] };
    const pinkPair: PairColours = { a: 'p', b: 'p' };

    const live = newPlayfield({ junkSeed });
    withBoard(live.pf, board, pinkPair);
    live.pf.inbox.push(batch);
    step(live.pf, { hardDrop: true });
    runUntilPiece(live.pf, 2);
    // Off to the left wall, so this pair leaves the spawn cells free.
    for (const held of [{ left: true }, {}, { left: true }, {}, { left: true }, { hardDrop: true }])
      step(live.pf, held);
    runUntilPiece(live.pf, 3);
    const records = live.log
      .all()
      .flatMap((event) => (event.type === 'move.settled' ? [event.record] : [])) as MoveRecord[];
    expect(records.map((record) => record.junkApplied)).toEqual([0, 1]);

    const { pf: replica } = newPlayfield({ junkSeed });
    withBoard(replica, board, pinkPair);
    expect(applyMove(replica, records[0] as MoveRecord)).toEqual({ ok: true });
    expect(replica.phase).toBe('entering');
    replica.inbox.push(batch);
    expect(applyMove(replica, records[1] as MoveRecord)).toEqual({ ok: true });
    expect(hashPlayfield(replica)).toBe(hashPlayfield(live.pf));
  });
});
