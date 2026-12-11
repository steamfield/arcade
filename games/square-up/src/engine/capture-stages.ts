/**
 * Capture stages: `?stage=<name>` replaces the match with a hand-built one frozen at a moment worth
 * looking at, so `arcade see` can capture it without playing there. A staged match is never
 * stepped and never saved. Stages are honoured only with `?debug=1` or in test mode.
 *
 * Add a name to `STAGES` and a case to `stagedMatch` for each moment worth reviewing.
 */
import { createRng, type EventSink, type Logger } from '@arcade/core';
import { createCodeEntry, editCodeEntry } from '@arcade/online';
import { drawPair } from '../logic/active.ts';
import type { GameEvent } from '../logic/events.ts';
import { linkCells, parseGrid } from '../logic/grid.ts';
import type { Match } from '../logic/match.ts';
import type { Playfield } from '../logic/playfield.ts';
import { findLines } from '../logic/resolve.ts';
import { type CellPos, COLS, type Colour, type Grid } from '../logic/types.ts';
import type { ClientView, LobbyPeer } from '../net/contracts.ts';
import type { PairPose } from '../net/pose.ts';
import { joinPanel, onlineMenuPanel, roomPanel } from './flow/online-panels.ts';
import { type Panel, titlePanel } from './panels.ts';
import { onlineSeats, type SeatInfo, SOLO_SEATS } from './seats.ts';

/** Every stage name `stagedMatch` knows. */
export const STAGES = [
  'kit',
  'clearing',
  'title',
  'difficulty',
  'settings',
  'paused',
  'levelClear',
  'gameOver',
  'versus',
  'onlineRival',
  'heat',
  'online',
  'join',
  'roomInvite',
  'roomReady',
] as const;

/** A name from `STAGES`. */
export type StageName = (typeof STAGES)[number];

/** The launch params that decide whether `?stage=` is honoured. */
export interface StageGate {
  debug: boolean;
  testMode: boolean;
}

/** A frozen host's lobby. The rival has already readied up in the two-player fixture. */
function stagedRoom(withRival: boolean): ClientView {
  const peers: LobbyPeer[] = [{ id: 1, you: true, host: true, player: true, pick: 'chill', ready: false, ping: 19 }];
  if (withRival) peers.push({ id: 2, you: false, host: false, player: true, pick: 'fly', ready: true, ping: 42 });
  return {
    status: 'lobby',
    reason: null,
    session: null,
    lobby: { you: 1, host: 1, peers, pace: 'classic', evenItOut: true, canStart: false },
  };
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

/** `CLEARING_BOARD` with two more lines (yellow in row 13, violet down column 6): a triple. */
const HEAT_BOARD = `
  ..Pv...Y
  ..yy.V..
  .V.p.Yv.
  Yp.pY.vP
  yyYy.Yvv
  Y..V.Pvp
  vPyyyyVy
  Vpy.Pv.Y
  yV.pPvyV`;

/** Row of `CLEARING_BOARD`'s line of four, and its columns. */
const CLEARING_ROW = 11;
const CLEARING_COLS = [0, 1, 2, 3];

/**
 * The opponent's board in the versus mock, a taller stack, here mid-chain: a violet line of four in
 * row `RIVAL_CLEARING_ROW` clears as the chain's second step, so the stage shows the right-hand
 * board's callout.
 */
const VERSUS_RIVAL_BOARD = `
  ....y...
  ...Pv...
  .Y.vV.P.
  .V.yP.v.
  P.Vy.Y.V
  vY.pV.pY
  vvvvy.P.
  pV.Y.vYp
  .YvP.V.y
  V.pYvP.Y
  yP.V.Yv.
  PvY.pV.P`;
const RIVAL_CLEARING_ROW = 10;

/** A rival placement between lock records. */
export const ONLINE_RIVAL_POSE: PairPose = { index: 12, col: 6, row: 3, orientation: 1 };

/** Who sits where on a stage. */
export function stagedSeats(stage: StageName): readonly SeatInfo[] {
  if (stage === 'onlineRival') return onlineSeats(0);
  return stage === 'versus'
    ? [
        { name: 'you', kind: 'human' },
        { name: 'cpu', kind: 'cpu' },
      ]
    : SOLO_SEATS;
}

/**
 * The versus mock: game four of a first to 3 at 2 wins to 1, with three junk squares on their way
 * to seat 0. The CPU is mid-chain and the online rival has a falling pose between records.
 */
function versusMatch(events: EventSink<GameEvent>, online: boolean): Match {
  const you: Playfield = { ...kitPlayfield(events), inbox: [{ colours: ['v', 'p', 'p'] }] };
  const rivalGrid = parseGrid(VERSUS_RIVAL_BOARD);
  const base = basePlayfield(rivalGrid, events);
  if (online) {
    for (let index = 0; index <= base.pieceIndex; index++) base.next = drawPair(base.sequence);
  }
  const rival: Playfield = {
    ...base,
    config: {
      seat: 1,
      level: 12,
      speed: 'high',
      pace: 'classic',
      boardSeed: 1,
      sequenceSeed: 1,
      junkSeed: 2,
      replica: online,
    },
    next: online ? base.next : { a: 'y', b: 'y' },
    score: 9800,
    phase: online ? 'entering' : 'clearing',
    chain: online ? 0 : 2,
    clearing: online ? [] : [0, 1, 2, 3].map((col) => ({ col, row: RIVAL_CLEARING_ROW })),
    phaseTimer: online ? 0 : 9,
  };

  const handicaps = [
    { level: 7, speed: 'medium' as const },
    { level: 12, speed: 'high' as const },
  ];
  return {
    config: { mode: 'versus', seed: 1, pace: 'classic', seats: handicaps, winsNeeded: 3, evenItOut: true },
    events,
    seats: [you, rival],
    handicaps,
    game: 3,
    wins: [2, 1],
    status: 'playing',
    lastWinner: 0,
    winner: null,
    tick: 0,
  };
}

/** The frozen match for a stage, emitting nothing. */
export function stagedMatch(stage: StageName, events: EventSink<GameEvent>): Match {
  if (stage === 'versus' || stage === 'onlineRival') return versusMatch(events, stage === 'onlineRival');
  const seat =
    stage === 'clearing' ? clearingPlayfield(events) : stage === 'heat' ? heatPlayfield(events) : kitPlayfield(events);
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

/** Three lines clearing from one lock (a triple) with the streak at 3 and its window half run out. */
function heatPlayfield(events: EventSink<GameEvent>): Playfield {
  const grid = parseGrid(HEAT_BOARD);
  const lines = findLines(grid);
  const clearing = new Map(lines.flatMap((line) => line.cells).map((pos) => [pos.row * COLS + pos.col, pos]));
  const tick = 2000;
  const move = { index: 11, col: 4, row: 13, orientation: 0 as const, tick, junkApplied: 0 };
  return {
    ...basePlayfield(grid, events),
    phase: 'clearing',
    chain: 1,
    clearing: [...clearing.values()],
    phaseTimer: 9,
    tick,
    resolution: { move, lineColours: lines.map((line) => line.colour), triangles: 0 },
    streak: { streak: 3, expiresAt: tick + 240 },
  };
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
    streak: { streak: 0, expiresAt: 0 },
  };
}

/**
 * The scene a stage shows on, and its frozen panel when it has one. The title is the real title
 * panel for the device (`touch` leaves out versus on one keyboard); the rest are hand-written so
 * captures need no flow.
 */
export function stagedPanel(stage: StageName, touch = false): { scene: 'menu' | 'play'; panel: Panel | null } {
  switch (stage) {
    case 'online':
      return { scene: 'menu', panel: onlineMenuPanel(null) };
    case 'join': {
      const entry = createCodeEntry();
      editCodeEntry(entry, { text: 'KM' });
      return { scene: 'menu', panel: joinPanel(entry, touch, null) };
    }
    case 'roomInvite':
    case 'roomReady':
      return { scene: 'menu', panel: roomPanel(stagedRoom(stage === 'roomReady'), 'KQMR', null) };
    case 'title':
      return { scene: 'menu', panel: titlePanel(touch) };
    case 'difficulty':
      return {
        scene: 'menu',
        panel: {
          id: 'difficulty',
          title: 'pick a level',
          stats: [],
          items: [
            { id: 'chill', label: 'chill', value: 'level 1, low', hint: 'best 4,200' },
            { id: 'fresh', label: 'fresh', value: 'level 4, low' },
            { id: 'fly', label: 'fly', value: 'level 7, medium', hint: 'best 12,450' },
            { id: 'rad', label: 'rad', value: 'level 10, medium' },
            { id: 'wicked', label: 'wicked', value: 'level 14, high' },
            { id: 'gnarly', label: 'gnarly', value: 'level 18, high' },
          ],
          cursor: 2,
        },
      };
    case 'settings':
      return {
        scene: 'menu',
        panel: {
          id: 'settings',
          title: 'settings',
          stats: [],
          items: [
            { id: 'pace', label: 'pace', value: 'classic' },
            { id: 'ghost', label: 'ghost', value: 'on' },
            { id: 'track', label: 'music', value: 'track a' },
            { id: 'sound', label: 'sound', value: 'on' },
            { id: 'reducedMotion', label: 'reduced motion', value: 'off' },
            { id: 'highContrast', label: 'high contrast', value: 'off' },
            { id: 'tutorial', label: 'show tutorial' },
            { id: 'back', label: 'back' },
          ],
          cursor: 2,
        },
      };
    case 'paused':
      return {
        scene: 'play',
        panel: {
          id: 'pause',
          title: 'paused',
          stats: [],
          items: [
            { id: 'resume', label: 'resume' },
            { id: 'retry', label: 'retry' },
            { id: 'quit', label: 'quit' },
          ],
          cursor: 0,
        },
      };
    case 'levelClear':
      return {
        scene: 'play',
        panel: {
          id: 'levelClear',
          title: 'level 7 clear',
          stats: [
            { label: 'triangles', value: '32' },
            { label: 'best chain', value: 'x3' },
            { label: 'time', value: '2:41' },
          ],
          items: [{ id: 'next', label: 'next level' }],
          cursor: 0,
        },
      };
    case 'gameOver':
      return {
        scene: 'play',
        panel: {
          id: 'gameOver',
          title: 'game over',
          note: 'new best',
          stats: [
            { label: 'score', value: '12,400' },
            { label: 'level', value: '9' },
            { label: 'best chain', value: 'x4' },
            { label: 'time', value: '6:08' },
          ],
          items: [
            { id: 'retry', label: 'retry' },
            { id: 'difficulty', label: 'change difficulty' },
            { id: 'title', label: 'title' },
          ],
          cursor: 0,
        },
      };
    default:
      return { scene: 'play', panel: null };
  }
}
