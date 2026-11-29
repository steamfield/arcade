/**
 * The first-board tutorial: three short steps on fixed boards with scripted pairs. It is a solo
 * match whose grid and next pair the tutorial sets at the start of each step, so it plays by the
 * real rules.
 */
import type { EventSink } from '@arcade/core';
import { spawnPair } from './active.ts';
import type { GameEvent } from './events.ts';
import { parseGrid } from './grid.ts';
import { createMatch, type Match, stepMatch } from './match.ts';
import type { Playfield } from './playfield.ts';
import type { Intent, PairColours } from './types.ts';

export type TutorialStepId = 'move' | 'line' | 'chain' | 'done';

/** One step and the line shown to the player. */
export interface TutorialStep {
  id: TutorialStepId;
  /** Lower case, one short sentence. Empty for `done`. */
  prompt: string;
}

/** What the player has done so far in the current step. */
interface StepProgress {
  moved: boolean;
  turned: boolean;
  /** The highest chain step reached by a clear in this step. */
  bestChain: number;
}

/** A tutorial in progress. */
export interface Tutorial {
  match: Match;
  step: TutorialStep;
  progress: StepProgress;
}

/** A step's fixed board and scripted pair. */
interface StepSetup {
  step: TutorialStep;
  /** Bottom rows of the board, as `parseGrid` reads them. */
  board: string;
  pair: PairColours;
}

const PINK_PAIR: PairColours = { a: 'p', b: 'p' };

/** Setups for the steps that play on a board, in order. */
const SETUPS: readonly StepSetup[] = [
  {
    step: { id: 'move', prompt: 'move with the arrows, turn with z and x' },
    board: '.Y....V.',
    pair: { a: 'p', b: 'y' },
  },
  { step: { id: 'line', prompt: 'line up four of a colour' }, board: 'V..PPP.Y', pair: PINK_PAIR },
  {
    step: { id: 'chain', prompt: 'clear one line so another falls into place' },
    board: `
      ...yyy..
      V.YPPP..
    `,
    pair: PINK_PAIR,
  },
];

const DONE_STEP: TutorialStep = { id: 'done', prompt: '' };

/** Fixed, so every tutorial plays the same. */
const TUTORIAL_SEED = 1;

function seatOf(tutorial: Tutorial): Playfield {
  return tutorial.match.seats[0] as Playfield;
}

/**
 * Puts the seat on a step's board with its scripted pair in play, whatever state it was in. The
 * pair after it repeats the scripted colours.
 */
function startStep(tutorial: Tutorial, setup: StepSetup): void {
  const pf = seatOf(tutorial);
  pf.grid = parseGrid(setup.board);
  pf.trianglesLeft = pf.grid.filter((cell) => cell?.kind === 'triangle').length;
  pf.phase = 'falling';
  pf.active = spawnPair(pf, { ...setup.pair });
  pf.next = { ...setup.pair };
  pf.piecesLocked = 0;
  pf.chain = 0;
  pf.clearing = [];
  pf.phaseTimer = 0;
  pf.resolution = null;
  pf.inbox = [];
  pf.outbox = [];
  pf.junkDue = 0;
  pf.pieceIndex += 1;
  pf.events.emit({ type: 'piece.spawned', seat: pf.config.seat, index: pf.pieceIndex - 1, colours: { ...setup.pair } });
  tutorial.match.status = 'playing';
  tutorial.step = setup.step;
  tutorial.progress = { moved: false, turned: false, bestChain: 0 };
}

/** A tutorial at its first step. */
export function createTutorial(events: EventSink<GameEvent>): Tutorial {
  const match = createMatch(
    {
      mode: 'solo',
      seed: TUTORIAL_SEED,
      pace: 'classic',
      seats: [{ level: 0, speed: 'low' }],
      winsNeeded: 1,
      evenItOut: false,
    },
    events,
  );
  const tutorial: Tutorial = {
    match,
    step: DONE_STEP,
    progress: { moved: false, turned: false, bestChain: 0 },
  };
  startStep(tutorial, setupFor('move'));
  return tutorial;
}

/** Notes whether the pair slid or turned during the tick, from where it was before and after. */
function trackSteering(tutorial: Tutorial, before: Playfield['active']): void {
  const after = seatOf(tutorial).active;
  if (!before || !after || before === after) return;
  const from = before.placement;
  const to = after.placement;
  if (to.orientation !== from.orientation) tutorial.progress.turned = true;
  else if (to.col !== from.col) tutorial.progress.moved = true;
}

function goalMet(tutorial: Tutorial): boolean {
  const { moved, turned, bestChain } = tutorial.progress;
  if (tutorial.step.id === 'move') return moved && turned;
  return bestChain >= (tutorial.step.id === 'line' ? 1 : 2);
}

/** True once a lock has fully resolved or the playfield has ended. */
function hasSettled(tutorial: Tutorial): boolean {
  const { phase } = seatOf(tutorial);
  return phase === 'entering' || phase === 'cleared' || phase === 'toppedOut';
}

function setupFor(id: TutorialStepId): StepSetup {
  const setup = SETUPS.find((candidate) => candidate.step.id === id);
  if (!setup) throw new Error(`setupFor: step "${id}" has no board`);
  return setup;
}

/** Starts the step after the current one, or finishes the tutorial after the last. */
function advance(tutorial: Tutorial): void {
  const index = SETUPS.findIndex((setup) => setup.step.id === tutorial.step.id);
  const next = SETUPS[index + 1];
  if (next) startStep(tutorial, next);
  else tutorial.step = DONE_STEP;
}

/** Steps the match one tick and moves to the next step once the current one's goal is met. */
export function stepTutorial(tutorial: Tutorial, intent: Intent): void {
  if (tutorial.step.id === 'done') return;
  const pf = seatOf(tutorial);
  const activeBefore = pf.active && { ...pf.active, placement: { ...pf.active.placement } };
  stepMatch(tutorial.match, [intent]);
  trackSteering(tutorial, activeBefore);
  tutorial.progress.bestChain = Math.max(tutorial.progress.bestChain, pf.chain);
  const settled = hasSettled(tutorial);
  // The move step ends the moment both moves are made; the others wait for the clear to play out.
  if (goalMet(tutorial) && (tutorial.step.id === 'move' || settled)) {
    advance(tutorial);
    return;
  }
  if (settled) startStep(tutorial, setupFor(tutorial.step.id));
}
