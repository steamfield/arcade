/**
 * Headless bot-against-bot play on the real match rules, used to measure how the five CPU skills
 * compare. Nothing is mocked: it steps `createMatch`/`stepMatch` with the intents `botIntent`
 * returns, one intent per seat per tick, exactly as the flow does.
 */
import { EventLog } from '@arcade/core';
import { BOT_SKILLS, type Bot, botIntent, createBot } from '../bot.ts';
import type { Handicap } from '../difficulty.ts';
import type { GameEvent } from '../events.ts';
import { createMatch, type Match, type MatchStatus, nextGame, stepMatch } from '../match.ts';
import { mixSeed } from '../seeds.ts';
import type { Pace } from '../types.ts';

/** Offset keeping bot seeds apart from the junk streams (100 + seat) in `streamSeeds`. */
const BOT_STREAM = 200;

/** A game between two bots. */
export interface GameConfig {
  seed: number;
  pace: Pace;
  seats: [Handicap, Handicap];
  /** Each seat's CPU skill, 1 to 5. */
  skills: [number, number];
  /** The game stops here if neither seat has finished. */
  maxTicks: number;
}

/** How a simulated game ended. `winner` is null for a draw or when `maxTicks` ran out. */
export interface SimGameResult {
  winner: 0 | 1 | null;
  ticks: number;
}

/** A first-to-N match between two bots. */
export interface MatchSimConfig extends Omit<GameConfig, 'maxTicks'> {
  winsNeeded: number;
  evenItOut: boolean;
  /** The cap for each game of the match. */
  maxTicksPerGame: number;
  /** Games after which the match is called a stalemate, so draws cannot loop forever. */
  maxGames: number;
}

/** How a simulated match ended. `winner` is null for a stalemate. */
export interface MatchResult {
  winner: 0 | 1 | null;
  /** Games won per seat. */
  wins: [number, number];
  gamesPlayed: number;
  /** Ticks stepped over every game. */
  ticks: number;
}

/** How a solo run on one board ended. */
export interface SoloResult {
  outcome: 'cleared' | 'toppedOut' | 'unfinished';
  ticks: number;
}

/**
 * The bot for a skill number.
 *
 * @throws {Error} When the skill is not an integer from 1 to the number of skills.
 */
function botFor(skill: number, seed: number): Bot {
  const entry = BOT_SKILLS[skill - 1];
  if (!entry) throw new Error(`simulate: skill ${skill} is not one of 1 to ${BOT_SKILLS.length}`);
  return createBot(entry, seed);
}

/** Fresh bots for the match's current game, seeded from the match seed and game index. */
function botsForGame(match: Match, skills: readonly number[]): Bot[] {
  return skills.map((skill, seat) => botFor(skill, mixSeed(match.config.seed, match.game, BOT_STREAM + seat)));
}

/** Steps `match` with its bots until the game finishes or `maxTicks` ticks pass. Returns the ticks used. */
function playCurrentGame(match: Match, skills: readonly number[], maxTicks: number): number {
  const bots = botsForGame(match, skills);
  const start = match.tick;
  while (match.status === 'playing' && match.tick - start < maxTicks) {
    stepMatch(
      match,
      match.seats.map((seat, index) => botIntent(bots[index] as Bot, seat)),
    );
  }
  return match.tick - start;
}

function statusOf(match: Match): MatchStatus {
  return match.status;
}

function versusMatch(config: Pick<GameConfig, 'seed' | 'pace' | 'seats'>, winsNeeded: number, evenItOut: boolean) {
  return createMatch(
    { mode: 'versus', seed: config.seed, pace: config.pace, seats: config.seats, winsNeeded, evenItOut },
    new EventLog<GameEvent>(),
  );
}

/** Plays one game between two bots. A draw, or a game still going at `maxTicks`, has no winner. */
export function simulateGame(config: GameConfig): SimGameResult {
  const match = versusMatch(config, 1, false);
  const ticks = playCurrentGame(match, config.skills, config.maxTicks);
  const winner = match.status === 'playing' ? null : match.lastWinner;
  return { winner: winner as 0 | 1 | null, ticks };
}

/**
 * Plays first-to-`winsNeeded` between two bots. A drawn or timed-out game adds no win and the
 * next game starts, as in the flow; after `maxGames` games without a winner the match is a stalemate.
 */
export function simulateMatch(config: MatchSimConfig): MatchResult {
  const match = versusMatch(config, config.winsNeeded, config.evenItOut);
  let gamesPlayed = 0;
  let ticks = 0;
  while (match.status !== 'over' && gamesPlayed < config.maxGames) {
    ticks += playCurrentGame(match, config.skills, config.maxTicksPerGame);
    gamesPlayed += 1;
    // Read through a function: TypeScript cannot see that `playCurrentGame` changed the status.
    const status = statusOf(match);
    if (status === 'over') break;
    if (status === 'playing') {
      // The game hit its cap. The flow never lets that happen, so call it a draw.
      match.status = 'between';
      match.lastWinner = null;
    }
    nextGame(match);
  }
  return {
    winner: match.status === 'over' ? (match.winner as 0 | 1) : null,
    wins: [match.wins[0] as number, match.wins[1] as number],
    gamesPlayed,
    ticks,
  };
}

/** One bot alone on one board at `handicap`: until it clears, tops out or `maxTicks` pass. */
export function soloClear(skill: number, handicap: Handicap, seed: number, maxTicks: number): SoloResult {
  const match = createMatch(
    { mode: 'solo', seed, pace: 'classic', seats: [handicap], winsNeeded: 1, evenItOut: false },
    new EventLog<GameEvent>(),
  );
  const ticks = playCurrentGame(match, [skill], maxTicks);
  const phase = (match.seats[0] as Match['seats'][number]).phase;
  return { outcome: phase === 'cleared' || phase === 'toppedOut' ? phase : 'unfinished', ticks };
}
