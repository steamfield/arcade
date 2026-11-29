/**
 * The first-board tutorial: three short steps on fixed boards with scripted pairs. It is a solo
 * match whose grid and next pair the tutorial sets at the start of each step, so it plays by the
 * real rules.
 */
import type { EventSink } from '@arcade/core';
import type { GameEvent } from './events.ts';
import type { Match } from './match.ts';
import type { Intent } from './types.ts';

export type TutorialStepId = 'move' | 'line' | 'chain' | 'done';

/** One step and the line shown to the player. */
export interface TutorialStep {
  id: TutorialStepId;
  /** Lower case, one short sentence. Empty for `done`. */
  prompt: string;
}

/** A tutorial in progress. */
export interface Tutorial {
  match: Match;
  step: TutorialStep;
}

/** A tutorial at its first step. */
export function createTutorial(_events: EventSink<GameEvent>): Tutorial {
  throw new Error('createTutorial: not implemented');
}

/** Steps the match one tick and moves to the next step once the current one's goal is met. */
export function stepTutorial(_tutorial: Tutorial, _intent: Intent): void {
  throw new Error('stepTutorial: not implemented');
}
