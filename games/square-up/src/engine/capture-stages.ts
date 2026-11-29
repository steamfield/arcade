/**
 * Capture stages: `?stage=<name>` replaces the match with a hand-built one frozen at a moment worth
 * looking at, so `arcade see` can capture it without playing there. A staged match is never
 * stepped and never saved. Stages are honoured only with `?debug=1` or in test mode.
 *
 * Add a name to `STAGES` and a case to `stagedMatch` for each moment worth reviewing.
 */
import { createRng, type EventSink, type Logger } from '@arcade/core';
import type { GameEvent } from '../logic/events.ts';
import { linkCells, parseGrid } from '../logic/grid.ts';
import type { Match } from '../logic/match.ts';
import type { Playfield } from '../logic/playfield.ts';
import type { CellPos, Colour, Grid } from '../logic/types.ts';

/** Every stage name `stagedMatch` knows. */
export const STAGES = ['kit', 'clearing'] as const;

/** A name from `STAGES`. */
export type StageName = (typeof STAGES)[number];

/** The launch params that decide whether `?stage=` is honoured. */
export interface StageGate {
  debug: boolean;
  testMode: boolean;
}

/**
 * The stage `search` (a `location.search` string) asks for, or null when it names none, names an
 * unknown one (logged as a warning listing the valid names), or the page is in neither debug nor test mode.
 */
export function stageFor(gate: StageGate, search: string, log: Logger): StageName | null {
  if (!gate.debug && !gate.testMode) return null;
  const name = new URLSearchParams(search).get('stage');
  const stage = STAGES.find((candidate) => candidate === name);
  if (name !== null && !stage) log.warn(`unknown ?stage=${name}; valid stages: ${STAGES.join(', ')}`);
  return stage ?? null;
}

/** The mid-level board from the phone mock: 37 triangles and squares with a pair falling. */
const KIT_BOARD = `
  ...v....
  ..Pv...Y
  ..yy.V..
  .V.p.Yv.
  Yp.pY.vP
  ppVy.Yvv
  Y..V.P.p
  vP.yy.Vy
  Vpy.Pv.Y
  yV.pPvyV`;

/** The desktop mock's board with a yellow line of four in the row below the chain callout. */
const CLEARING_BOARD = `
  ..Pv...Y
  ..yy.V..
  .V.p.Yv.
  Yp.pY.vP
  yyYy.Yvv
  Y..V.P.p
  vP.yy.Vy
  Vpy.Pv.Y
  yV.pPvyV`;

/** Row of `CLEARING_BOARD`'s line of four, and its columns. */
const CLEARING_ROW = 11;
const CLEARING_COLS = [0, 1, 2, 3];

/** The frozen solo match for a stage, emitting nothing. */
export function stagedMatch(stage: StageName, events: EventSink<GameEvent>): Match {
  const seat = stage === 'kit' ? kitPlayfield(events) : clearingPlayfield(events);
  return {
    config: {
      mode: 'solo',
      seed: 1,
      pace: 'classic',
      seats: [{ level: 7, speed: 'medium' }],
      winsNeeded: 1,
      evenItOut: false,
    },
    events,
    seats: [seat],
    handicaps: [{ level: 7, speed: 'medium' }],
    game: 0,
    wins: [0],
    status: 'playing',
    lastWinner: null,
    winner: null,
    tick: 0,
  };
}

function kitPlayfield(events: EventSink<GameEvent>): Playfield {
  const grid = parseGrid(KIT_BOARD);
  linkCells(grid, 2, 8, 'right');
  linkCells(grid, 3, 7, 'up');
  return {
    ...basePlayfield(grid, events),
    phase: 'falling',
    active: {
      colours: { a: 'y', b: 'v' },
      placement: { col: 5, row: 2, orientation: 1 },
      gravityTimer: 20,
      repeatDir: 0,
      repeatTimer: 0,
      softDropTimer: 0,
      lockTimer: 0,
      lockResets: 0,
      groundedTicks: 0,
    },
  };
}

function clearingPlayfield(events: EventSink<GameEvent>): Playfield {
  const clearing: CellPos[] = CLEARING_COLS.map((col) => ({ col, row: CLEARING_ROW }));
  return { ...basePlayfield(parseGrid(CLEARING_BOARD), events), phase: 'clearing', chain: 2, clearing, phaseTimer: 9 };
}

function basePlayfield(grid: Grid, events: EventSink<GameEvent>): Playfield {
  const next: { a: Colour; b: Colour } = { a: 'p', b: 'y' };
  return {
    config: { seat: 0, level: 7, speed: 'medium', pace: 'classic', boardSeed: 1, sequenceSeed: 1, junkSeed: 1 },
    events,
    grid,
    phase: 'falling',
    active: null,
    next,
    pieceIndex: 12,
    piecesLocked: 11,
    score: 12400,
    trianglesLeft: grid.filter((cell) => cell?.kind === 'triangle').length,
    chain: 0,
    clearing: [],
    phaseTimer: 0,
    inbox: [],
    outbox: [],
    junkApplied: 0,
    tick: 0,
    sequence: createRng(1),
    junk: createRng(2),
    resolution: null,
    junkDue: 0,
  };
}
