import { EventLog } from '@arcade/core';
import { describe, expect, it } from 'vitest';
import type { GameEvent } from './events.ts';
import { gridToAscii, parseGrid } from './grid.ts';
import { hashPlayfield } from './hash.ts';
import type { Playfield } from './playfield.ts';
import { createTutorial, stepTutorial, type Tutorial, type TutorialStepId } from './tutorial.ts';
import { type Intent, NO_INTENT } from './types.ts';

const LEFT: Intent = { ...NO_INTENT, left: true };
const RIGHT: Intent = { ...NO_INTENT, right: true };
const TURN: Intent = { ...NO_INTENT, rotateCw: true };
const DOWN: Intent = { ...NO_INTENT, down: true };
const SETTLE_LIMIT_TICKS = 400;

function newTutorial(): { tutorial: Tutorial; log: EventLog<GameEvent> } {
  const log = new EventLog<GameEvent>();
  return { tutorial: createTutorial(log), log };
}

function seat(tutorial: Tutorial): Playfield {
  return tutorial.match.seats[0] as Playfield;
}

function run(tutorial: Tutorial, intents: readonly Intent[]): void {
  for (const intent of intents) stepTutorial(tutorial, intent);
}

/** Moves the pair `cols` columns by tapping, which moves it once every second tick. */
function slide(tutorial: Tutorial, direction: Intent, cols: number): void {
  for (let i = 0; i < cols; i++) run(tutorial, [direction, NO_INTENT]);
}

/** Soft drops the current pair until it locks and the board has settled, the step changes, or the step restarts. */
function dropPair(tutorial: Tutorial): void {
  const startStep = tutorial.step.id;
  const startPiece = seat(tutorial).pieceIndex;
  for (let tick = 0; tick < SETTLE_LIMIT_TICKS; tick++) {
    stepTutorial(tutorial, DOWN);
    if (tutorial.step.id !== startStep) return;
    if (seat(tutorial).phase === 'entering' || seat(tutorial).pieceIndex !== startPiece) return;
  }
  throw new Error(`dropPair: the pair did not settle within ${SETTLE_LIMIT_TICKS} ticks`);
}

function toStep(target: TutorialStepId): { tutorial: Tutorial; log: EventLog<GameEvent> } {
  const made = newTutorial();
  const route: Record<string, () => void> = {
    line: () => run(made.tutorial, [LEFT, TURN]),
    chain: () => {
      run(made.tutorial, [LEFT, TURN]);
      slide(made.tutorial, LEFT, 2);
      dropPair(made.tutorial);
    },
  };
  if (target !== 'move') route[target]?.();
  expect(made.tutorial.step.id).toBe(target);
  return made;
}

const LINE_BOARD = `
  V..PPP.Y
`;

describe('createTutorial', () => {
  it('starts on the move step with a short lower-case prompt on a board with triangles', () => {
    const { tutorial } = newTutorial();
    expect(tutorial.step.id).toBe('move');
    expect(tutorial.step.prompt).toBe(tutorial.step.prompt.toLowerCase());
    expect(tutorial.step.prompt.length).toBeGreaterThan(0);
    expect(seat(tutorial).trianglesLeft).toBeGreaterThan(0);
    expect(seat(tutorial).phase).toBe('falling');
  });
});

describe('the move step', () => {
  it('ends once the pair has moved and turned, and not before', () => {
    const { tutorial } = newTutorial();
    slide(tutorial, LEFT, 1);
    expect(tutorial.step.id).toBe('move');
    run(tutorial, [TURN]);
    expect(tutorial.step.id).toBe('line');
  });

  it('does not count turning alone', () => {
    const { tutorial } = newTutorial();
    run(tutorial, [TURN, NO_INTENT, TURN]);
    expect(tutorial.step.id).toBe('move');
  });

  it('starts the line step on its own board with the scripted pair in play', () => {
    const { tutorial } = toStep('line');
    const pf = seat(tutorial);
    expect(gridToAscii(pf.grid)).toBe(gridToAscii(parseGrid(LINE_BOARD)));
    expect(pf.trianglesLeft).toBe(5);
    expect(pf.active?.colours).toEqual({ a: 'p', b: 'p' });
    expect(pf.active?.placement).toEqual({ col: 3, row: 0, orientation: 0 });
  });

  it('restarts the step when the pair locks before both moves were made', () => {
    const { tutorial } = newTutorial();
    dropPair(tutorial);
    expect(tutorial.step.id).toBe('move');
    expect(seat(tutorial).phase).toBe('falling');
    expect(seat(tutorial).active?.placement).toEqual({ col: 3, row: 0, orientation: 0 });
  });
});

describe('the line step', () => {
  it('ends once a drop clears a line and the board has settled', () => {
    const { tutorial, log } = toStep('line');
    slide(tutorial, LEFT, 2);
    dropPair(tutorial);
    expect(tutorial.step.id).toBe('chain');
    const lines = log.all().filter((event) => event.type === 'line.cleared');
    expect(lines).toHaveLength(1);
  });

  it('resets the board each time a drop misses, however many times it misses', () => {
    const { tutorial } = toStep('line');
    for (let attempt = 0; attempt < 12; attempt++) {
      slide(tutorial, RIGHT, 4);
      dropPair(tutorial);
      const pf = seat(tutorial);
      expect(tutorial.step.id).toBe('line');
      expect(tutorial.match.status).toBe('playing');
      expect(gridToAscii(pf.grid)).toBe(gridToAscii(parseGrid(LINE_BOARD)));
      expect(pf.phase).toBe('falling');
    }
  });

  it('resets the board when the playfield tops out', () => {
    const { tutorial } = toStep('line');
    const pf = seat(tutorial);
    const tower = Array.from({ length: 14 }, (_, i) => (i % 2 === 0 ? '...yp...' : '...py...'));
    pf.grid = parseGrid(`${tower.join('\n')}\n...yp...`);
    dropPair(tutorial);
    expect(tutorial.match.status).toBe('playing');
    expect(tutorial.step.id).toBe('line');
    expect(gridToAscii(seat(tutorial).grid)).toBe(gridToAscii(parseGrid(LINE_BOARD)));
  });
});

describe('the chain step', () => {
  it('starts on its own board with the scripted pair in play', () => {
    const { tutorial } = toStep('chain');
    const pf = seat(tutorial);
    expect(tutorial.step.prompt.length).toBeGreaterThan(0);
    expect(pf.trianglesLeft).toBe(5);
    expect(pf.active?.colours).toEqual({ a: 'p', b: 'p' });
  });

  it('ends once a drop sets off a two-step chain', () => {
    const { tutorial, log } = toStep('chain');
    slide(tutorial, RIGHT, 3);
    dropPair(tutorial);
    expect(tutorial.step.id).toBe('done');
    expect(tutorial.step.prompt).toBe('');
    expect(log.all().some((event) => event.type === 'chain.step' && event.chain === 2)).toBe(true);
  });

  it('starts with the streak at 0, so clearing triangles in two steps plays no streak blip', () => {
    const { tutorial, log } = toStep('chain');
    expect(seat(tutorial).streak).toEqual({ streak: 0, expiresAt: 0 });
    slide(tutorial, RIGHT, 3);
    dropPair(tutorial);
    expect(tutorial.step.id).toBe('done');
    expect(log.all().filter((event) => event.type === 'streak.changed')).toEqual([]);
  });

  it('does not end on a drop that clears nothing, and puts the board back', () => {
    const { tutorial } = toStep('chain');
    slide(tutorial, LEFT, 3);
    dropPair(tutorial);
    expect(tutorial.step.id).toBe('chain');
    expect(seat(tutorial).trianglesLeft).toBe(5);
    expect(seat(tutorial).phase).toBe('falling');
  });
});

describe('the finished tutorial', () => {
  it('stays done and ignores further input', () => {
    const { tutorial } = toStep('chain');
    slide(tutorial, RIGHT, 3);
    dropPair(tutorial);
    const hashBefore = hashPlayfield(seat(tutorial));
    const tickBefore = tutorial.match.tick;
    run(tutorial, [LEFT, TURN, DOWN, DOWN]);
    expect(tutorial.step.id).toBe('done');
    expect(hashPlayfield(seat(tutorial))).toBe(hashBefore);
    expect(tutorial.match.tick).toBe(tickBefore);
  });
});

describe('determinism', () => {
  it('gives the same hash after the same intents', () => {
    const script = [LEFT, NO_INTENT, TURN, LEFT, NO_INTENT, LEFT, DOWN, DOWN, DOWN, DOWN, DOWN, DOWN, DOWN, DOWN];
    const hashes = [newTutorial(), newTutorial()].map(({ tutorial }) => {
      run(tutorial, script);
      return hashPlayfield(seat(tutorial));
    });
    expect(hashes[0]).toBe(hashes[1]);
  });

  it('gives a different hash after different intents', () => {
    const first = newTutorial().tutorial;
    const second = newTutorial().tutorial;
    run(first, [LEFT, TURN, LEFT, NO_INTENT, LEFT, NO_INTENT]);
    slide(second, RIGHT, 3);
    run(second, [TURN]);
    run(second, Array(60).fill(DOWN));
    expect(hashPlayfield(seat(first))).not.toBe(hashPlayfield(seat(second)));
  });
});
