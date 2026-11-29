/**
 * The CPU player. It reads a playfield and returns the intent a person would press, so it plays
 * by the same rules and timing and works on any board. It searches on copies and never writes to
 * the playfield it is given.
 */
import type { Rng } from '@arcade/core';
import type { Playfield } from './playfield.ts';
import type { Intent, Placement } from './types.ts';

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
export const BOT_SKILLS: readonly BotSkill[] = [];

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
export function createBot(_skill: BotSkill, _seed: number): Bot {
  throw new Error('createBot: not implemented');
}

/** The buttons the bot holds or presses this tick for `pf`'s falling pair. */
export function botIntent(_bot: Bot, _pf: Playfield): Intent {
  throw new Error('botIntent: not implemented');
}

/** The resting placement that scores best for the falling pair, searched on copies of the grid. */
export function bestPlacement(_pf: Playfield, _lookahead: 0 | 1): Placement {
  throw new Error('bestPlacement: not implemented');
}
