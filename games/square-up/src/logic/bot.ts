/**
 * The CPU player. It reads a playfield and returns the intent a person would press, so it plays
 * by the same rules and timing and works on any board. It searches on copies and never writes to
 * the playfield it is given.
 */
import { createRng, type Rng } from '@arcade/core';
import { cellAt, setCell } from './grid.ts';
import { canRest, dropRow, fits, pairCells, rotated, shifted } from './pair.ts';
import type { Playfield } from './playfield.ts';
import { fallStep, findLines, removeCells } from './resolve.ts';
import {
  type Cell,
  COLS,
  type Colour,
  type Grid,
  type Intent,
  NO_INTENT,
  type PairColours,
  type Placement,
  ROWS,
} from './types.ts';

/** How well a bot plays. */
export interface BotSkill {
  /** Ticks it waits after a pair appears before steering. */
  reactionTicks: number;
  /** Chance, 0 to 1, that it aims for a random legal spot. */
  mistakeRate: number;
  /** 1 also weighs the best spot for the next pair. */
  lookahead: 0 | 1;
}

/** Five skills, weakest first. */
export const BOT_SKILLS: readonly BotSkill[] = [
  { reactionTicks: 45, mistakeRate: 0.45, lookahead: 0 },
  { reactionTicks: 30, mistakeRate: 0.3, lookahead: 0 },
  { reactionTicks: 20, mistakeRate: 0.15, lookahead: 0 },
  { reactionTicks: 10, mistakeRate: 0.05, lookahead: 1 },
  { reactionTicks: 3, mistakeRate: 0, lookahead: 1 },
];

/** A bot's state between ticks. */
export interface Bot {
  skill: BotSkill;
  rng: Rng;
  /** Where it is steering the current pair, or null before it has chosen. */
  target: Placement | null;
  /** Ticks left before it reacts to the current pair. */
  wait: number;
  /** The piece index `target` was chosen for. */
  pieceIndex: number;
}

/** A bot with its own random stream. */
export function createBot(skill: BotSkill, seed: number): Bot {
  return { skill, rng: createRng(seed), target: null, wait: 0, pieceIndex: -1 };
}

/** Where every pair enters; the lookahead pair is searched from here. */
const SPAWN: Placement = { col: 3, row: 0, orientation: 0 };

type Steer = 'left' | 'right' | 'cw' | 'ccw';

/** A (column, orientation) the pair can reach, and the first button on the way there. */
interface Reach {
  placement: Placement;
  first: Steer | null;
}

function reachKey({ col, orientation }: Placement): number {
  return col * 4 + orientation;
}

/** The placements one button press away, tagged with that button. */
function neighbours(grid: Grid, from: Placement): { placement: Placement; button: Steer }[] {
  const moves: [Placement | null, Steer][] = [
    [shifted(grid, from, -1), 'left'],
    [shifted(grid, from, 1), 'right'],
    [rotated(grid, from, 'cw'), 'cw'],
    [rotated(grid, from, 'ccw'), 'ccw'],
  ];
  return moves.flatMap(([placement, button]) => (placement ? [{ placement, button }] : []));
}

/** Breadth-first search over (column, orientation) at the pair's current row. */
function reachableFrom(grid: Grid, start: Placement): Map<number, Reach> {
  const reached = new Map<number, Reach>([[reachKey(start), { placement: start, first: null }]]);
  const queue = [start];
  for (let head = 0; head < queue.length; head++) {
    const here = queue[head] as Placement;
    const hereFirst = (reached.get(reachKey(here)) as Reach).first;
    for (const { placement, button } of neighbours(grid, here)) {
      if (reached.has(reachKey(placement))) continue;
      reached.set(reachKey(placement), { placement, first: hereFirst ?? button });
      queue.push(placement);
    }
  }
  return reached;
}

/** Where the pair would rest after being steered anywhere reachable and dropped. */
function restingPlacements(grid: Grid, start: Placement): Placement[] {
  const resting: Placement[] = [];
  for (const { placement } of reachableFrom(grid, start).values()) {
    const landed = { ...placement, row: dropRow(grid, placement) };
    if (canRest(grid, landed)) resting.push(landed);
  }
  return resting;
}

/** A copy of the grid whose cells can be changed without touching the original. */
function copyGrid(grid: Grid): Grid {
  return grid.map((cell) => (cell ? { ...cell } : null));
}

/** What a placement does to a board once everything has cleared and fallen. */
interface Outcome {
  grid: Grid;
  triangles: number;
  lines: number;
  chainSteps: number;
}

/** Locks the pair on a copy of the grid and clears and drops until it is stable, as `settleLock` does. */
function resolveOnCopy(grid: Grid, colours: PairColours, at: Placement): Outcome {
  const copy = copyGrid(grid);
  const halves = pairCells(colours, at);
  const bothOnBoard = halves.every((half) => half.row >= 0);
  for (const half of halves) {
    if (half.row < 0) continue;
    setCell(copy, half.col, half.row, { kind: 'square', colour: half.colour, link: bothOnBoard ? half.link : 'none' });
  }
  const outcome: Outcome = { grid: copy, triangles: 0, lines: 0, chainSteps: 0 };
  for (;;) {
    while (fallStep(copy));
    const lines = findLines(copy);
    if (lines.length === 0) return outcome;
    outcome.chainSteps += 1;
    outcome.lines += lines.length;
    outcome.triangles += removeCells(
      copy,
      lines.flatMap((line) => line.cells),
    );
  }
}

const TRIANGLE_WEIGHT = 1000;
const LINE_WEIGHT = 120;
const CHAIN_WEIGHT = 150;
const TOP_OUT_PENALTY = 100000;
const HEIGHT_WEIGHT = 3;
const HOLE_WEIGHT = 4;

/** Rows from the floor to the top of the highest column. */
function stackHeight(grid: Grid): number {
  const topRow = grid.findIndex((cell) => cell !== null);
  return topRow === -1 ? 0 : ROWS - Math.floor(topRow / COLS);
}

/** Empty cells with something above them in the same column. */
function holeCount(grid: Grid): number {
  let holes = 0;
  for (let col = 0; col < COLS; col++) {
    let covered = false;
    for (let row = 0; row < ROWS; row++) {
      if (cellAt(grid, col, row)) covered = true;
      else if (covered) holes += 1;
    }
  }
  return holes;
}

/** Score for a run of two or three same-colour cells, by length; a run holding a triangle is worth double. */
const RUN_WEIGHTS: readonly number[] = [0, 0, 6, 40];

/** Rewards runs of matching cells that are one or two squares short of a line, triangles most of all. */
function runScore(grid: Grid): number {
  let score = 0;
  const scan = (length: number, at: (index: number) => Cell | null) => {
    let colour: Colour | null = null;
    let run = 0;
    let hasTriangle = false;
    for (let index = 0; index <= length; index++) {
      const cell = index < length ? at(index) : null;
      if (cell && cell.colour === colour) {
        run += 1;
        hasTriangle ||= cell.kind === 'triangle';
        continue;
      }
      score += (RUN_WEIGHTS[run] ?? 0) * (hasTriangle ? 2 : 1);
      colour = cell?.colour ?? null;
      run = cell ? 1 : 0;
      hasTriangle = cell?.kind === 'triangle';
    }
  };
  for (let row = 0; row < ROWS; row++) scan(COLS, (col) => cellAt(grid, col, row));
  for (let col = 0; col < COLS; col++) scan(ROWS, (row) => cellAt(grid, col, row));
  return score;
}

/** How good a resolved board is: triangles and lines cleared first, then a tidy low stack. */
function scoreOutcome({ grid, triangles, lines, chainSteps }: Outcome): number {
  const clearing = triangles * TRIANGLE_WEIGHT + lines * LINE_WEIGHT + Math.max(0, chainSteps - 1) * CHAIN_WEIGHT;
  const blocked = fits(grid, SPAWN) ? 0 : TOP_OUT_PENALTY;
  return clearing - blocked - stackHeight(grid) * HEIGHT_WEIGHT - holeCount(grid) * HOLE_WEIGHT + runScore(grid);
}

/** A resting placement and how well it scores. */
interface Candidate {
  at: Placement;
  score: number;
  outcome: Outcome;
}

/** Candidates for a pair, best first. */
function rankedCandidates(grid: Grid, colours: PairColours, start: Placement): Candidate[] {
  return restingPlacements(grid, start)
    .map((at) => {
      const outcome = resolveOnCopy(grid, colours, at);
      return { at, score: scoreOutcome(outcome), outcome };
    })
    .sort((first, second) => second.score - first.score);
}

/** How many first-pair candidates are re-scored with the next pair's best reply. */
const LOOKAHEAD_BEAM = 6;

/** The best placement for a pair; with a follow-up pair, the leading candidates also add their best reply. */
function searchBest(
  grid: Grid,
  colours: PairColours,
  start: Placement,
  followUp: PairColours | null,
): Candidate | null {
  const ranked = rankedCandidates(grid, colours, start);
  if (!followUp) return ranked[0] ?? null;
  const rescored = ranked.slice(0, LOOKAHEAD_BEAM).map((candidate) => {
    if (!fits(candidate.outcome.grid, SPAWN)) return candidate;
    const reply = rankedCandidates(candidate.outcome.grid, followUp, SPAWN)[0];
    return { ...candidate, score: candidate.score + (reply?.score ?? 0) };
  });
  return rescored.reduce<Candidate | null>((best, next) => (best && best.score >= next.score ? best : next), null);
}

/**
 * The resting placement that scores best for the falling pair, searched on copies of the grid.
 *
 * @throws {Error} When there is no pair in play, or it has nowhere to rest.
 */
export function bestPlacement(pf: Playfield, lookahead: 0 | 1): Placement {
  if (!pf.active) throw new Error(`bestPlacement: seat ${pf.config.seat} has no pair in play`);
  const { colours, placement } = pf.active;
  const best = searchBest(pf.grid, colours, placement, lookahead === 1 ? pf.next : null);
  if (!best) throw new Error(`bestPlacement: seat ${pf.config.seat} has no resting placement for the pair`);
  return best.at;
}

/** The target for the current pair: a random legal spot with probability `mistakeRate`, else the best. */
function chooseTarget(bot: Bot, pf: Playfield, pair: NonNullable<Playfield['active']>): Placement {
  const slips = bot.rng.next() < bot.skill.mistakeRate;
  if (!slips) return bestPlacement(pf, bot.skill.lookahead);
  return bot.rng.pick(restingPlacements(pf.grid, pair.placement));
}

/** One button for this tick. A direction already held is released, since a new press moves at once. */
function pressFor(button: Steer, heldDirection: -1 | 0 | 1): Intent {
  if (button === 'cw') return { ...NO_INTENT, rotateCw: true };
  if (button === 'ccw') return { ...NO_INTENT, rotateCcw: true };
  const direction = button === 'left' ? -1 : 1;
  if (heldDirection === direction) return NO_INTENT;
  return button === 'left' ? { ...NO_INTENT, left: true } : { ...NO_INTENT, right: true };
}

/** The buttons the bot holds or presses this tick for `pf`'s falling pair. */
export function botIntent(bot: Bot, pf: Playfield): Intent {
  const pair = pf.active;
  if (!pair) return NO_INTENT;
  if (bot.pieceIndex !== pf.pieceIndex) {
    bot.pieceIndex = pf.pieceIndex;
    bot.target = null;
    bot.wait = bot.skill.reactionTicks;
  }
  if (bot.wait > 0) {
    bot.wait -= 1;
    return NO_INTENT;
  }
  bot.target ??= chooseTarget(bot, pf, pair);
  const route = reachableFrom(pf.grid, pair.placement).get(reachKey(bot.target));
  if (!route) {
    // The pair fell past the point where the target could be reached; choose again next tick.
    bot.target = null;
    return NO_INTENT;
  }
  if (route.first) return pressFor(route.first, pair.repeatDir);
  return { ...NO_INTENT, down: true, hardDrop: pf.config.pace === 'modern' };
}
