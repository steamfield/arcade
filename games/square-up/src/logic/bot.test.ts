import { EventLog } from '@arcade/core';
import { describe, expect, it } from 'vitest';
import { BOT_SKILLS, type BotSkill, bestPlacement, botIntent, createBot } from './bot.ts';
import type { GameEvent } from './events.ts';
import { parseGrid } from './grid.ts';
import { hashPlayfield } from './hash.ts';
import { canRest, fits, pairCells } from './pair.ts';
import { createPlayfield, type Playfield, type PlayfieldConfig, stepPlayfield } from './playfield.ts';
import { findLines } from './resolve.ts';
import { type Grid, NO_INTENT, type PairColours, type Placement, type Speed } from './types.ts';

const BASE_CONFIG: PlayfieldConfig = {
  seat: 0,
  level: 1,
  speed: 'low',
  pace: 'classic',
  boardSeed: 1,
  sequenceSeed: 2,
  junkSeed: 3,
};
const CAREFUL: BotSkill = { reactionTicks: 0, mistakeRate: 0, lookahead: 0 };

function newPlayfield(overrides: Partial<PlayfieldConfig> = {}): Playfield {
  return createPlayfield({ ...BASE_CONFIG, ...overrides }, new EventLog<GameEvent>());
}

/** A playfield on a hand-drawn board with the given pair in play. */
function playfieldOn(ascii: string, colours: PairColours, next: PairColours = colours): Playfield {
  const pf = newPlayfield();
  pf.grid = parseGrid(ascii);
  pf.trianglesLeft = pf.grid.filter((cell) => cell?.kind === 'triangle').length;
  if (!pf.active) throw new Error('playfieldOn: no pair in play');
  pf.active.colours = colours;
  pf.next = next;
  return pf;
}

function activePlacement(pf: Playfield): Placement {
  if (!pf.active) throw new Error('activePlacement: no pair in play');
  return pf.active.placement;
}

/** The lines the board would hold if the pair stayed where `placement` puts it. */
function linesWithPairAt(grid: Grid, colours: PairColours, placement: Placement) {
  const copy = grid.map((cell) => (cell ? { ...cell } : null));
  for (const half of pairCells(colours, placement)) {
    copy[half.row * 8 + half.col] = { kind: 'square', colour: half.colour, link: 'none' };
  }
  return findLines(copy);
}

describe('BOT_SKILLS', () => {
  it('has five skills, from slow and error-prone to quick and careful', () => {
    expect(BOT_SKILLS).toHaveLength(5);
    const [weakest, strongest] = [BOT_SKILLS[0] as BotSkill, BOT_SKILLS[4] as BotSkill];
    expect(weakest.reactionTicks).toBeGreaterThan(strongest.reactionTicks);
    expect(weakest.mistakeRate).toBeGreaterThan(strongest.mistakeRate);
    expect(strongest.lookahead).toBe(1);
  });
});

describe('bestPlacement', () => {
  it('completes an open line of four when one is available', () => {
    const pf = playfieldOn('.PPP....', { a: 'p', b: 'y' });
    const best = bestPlacement(pf, 0);
    const lines = linesWithPairAt(pf.grid, { a: 'p', b: 'y' }, best);
    expect(lines).toHaveLength(1);
    expect(lines[0]?.colour).toBe('p');
  });

  it('takes the move that clears a row and a column at once over one that clears a single line', () => {
    const board = `
      ........
      .PPP....
      PVVV....
      P.......
    `;
    const pf = playfieldOn(board, { a: 'p', b: 'p' });
    const best = bestPlacement(pf, 0);
    expect(linesWithPairAt(pf.grid, { a: 'p', b: 'p' }, best)).toHaveLength(2);
  });

  it('prefers the line that clears a triangle over one of loose squares only', () => {
    const board = `
      ........
      yyy.PPP.
      yyy.PPP.
    `;
    const pf = playfieldOn(board, { a: 'p', b: 'p' });
    const best = bestPlacement(pf, 0);
    const halves = pairCells({ a: 'p', b: 'p' }, best);
    expect(halves.some((half) => half.col === 3)).toBe(true);
  });

  it('looks at the next pair when lookahead is on', () => {
    const board = `
      ........
      .P.....P
    `;
    const pf = playfieldOn(board, { a: 'y', b: 'y' }, { a: 'p', b: 'p' });
    const placement = bestPlacement(pf, 1);
    expect(fits(pf.grid, placement)).toBe(true);
    expect(canRest(pf.grid, placement)).toBe(true);
  });

  it('only returns placements that fit and can rest, on the boards levels 2 to 24 start with', () => {
    for (let seed = 1; seed <= 12; seed++) {
      const level = seed * 2;
      const pf = newPlayfield({ level, boardSeed: seed, sequenceSeed: seed * 7 });
      // From level 7 the board starts with loose squares among the triangles.
      expect(pf.grid.some((cell) => cell?.kind === 'square')).toBe(level >= 7);
      for (const lookahead of [0, 1] as const) {
        const placement = bestPlacement(pf, lookahead);
        expect(fits(pf.grid, placement)).toBe(true);
        expect(canRest(pf.grid, placement)).toBe(true);
      }
    }
  });

  it('does not change the playfield or advance its rng', () => {
    const pf = newPlayfield();
    const before = JSON.stringify({ grid: pf.grid, active: pf.active, next: pf.next });
    const sequenceState = pf.sequence.state();
    bestPlacement(pf, 1);
    expect(JSON.stringify({ grid: pf.grid, active: pf.active, next: pf.next })).toBe(before);
    expect(pf.sequence.state()).toBe(sequenceState);
  });
});

describe('botIntent', () => {
  it('returns no input when no pair is falling', () => {
    const pf = newPlayfield();
    const bot = createBot(CAREFUL, 1);
    while (pf.phase === 'falling') stepPlayfield(pf, { ...NO_INTENT, down: true });
    expect(pf.active).toBeNull();
    expect(botIntent(bot, pf)).toEqual(NO_INTENT);
  });

  it('waits its reaction time after a pair appears before pressing anything', () => {
    const pf = newPlayfield();
    const bot = createBot({ ...CAREFUL, reactionTicks: 5 }, 1);
    for (let tick = 0; tick < 5; tick++) {
      expect(botIntent(bot, pf)).toEqual(NO_INTENT);
    }
    const acted = Array.from({ length: 12 }, () => botIntent(bot, pf));
    expect(
      acted.some((intent) => intent.down || intent.left || intent.right || intent.rotateCw || intent.rotateCcw),
    ).toBe(true);
  });

  it.each(['low', 'medium', 'high'] as const satisfies readonly Speed[])(
    'steers every pair to its target before it has fallen two rows at %s speed',
    (speed) => {
      for (const pace of ['classic', 'modern'] as const) {
        for (let seed = 1; seed <= 8; seed++) {
          assertSteersToTarget(newPlayfield({ speed, pace, sequenceSeed: seed * 13, boardSeed: seed }), seed);
        }
      }
    },
  );

  it('leaves the playfield as it found it, tick after tick', () => {
    const pf = newPlayfield();
    const bot = createBot(BOT_SKILLS[2] as BotSkill, 5);
    const snapshot = () =>
      JSON.stringify({
        grid: pf.grid,
        active: pf.active,
        next: pf.next,
        hash: hashPlayfield(pf),
        junk: pf.junk.state(),
      });
    for (let tick = 0; tick < 400; tick++) {
      const before = snapshot();
      const intent = botIntent(bot, pf);
      expect(snapshot()).toBe(before);
      stepPlayfield(pf, intent);
    }
  });

  it('plays the same game for the same seed and a different one for another', () => {
    const skill = BOT_SKILLS[0] as BotSkill;
    const hashesFor = (seed: number): number[] => {
      const pf = newPlayfield();
      const bot = createBot(skill, seed);
      const hashes: number[] = [];
      for (let tick = 0; tick < 700; tick++) {
        stepPlayfield(pf, botIntent(bot, pf));
        hashes.push(hashPlayfield(pf));
      }
      return hashes;
    };
    expect(hashesFor(4)).toEqual(hashesFor(4));
    expect(hashesFor(4)).not.toEqual(hashesFor(5));
  });
});

/** Drops one pair under `botIntent` and checks it reached the bot's own best placement. */
function assertSteersToTarget(pf: Playfield, seed: number): void {
  const bot = createBot(CAREFUL, seed);
  const target = bestPlacement(pf, 0);
  let reachedAtRow: number | null = null;
  let lastPlacement = activePlacement(pf);
  while (pf.active) {
    lastPlacement = pf.active.placement;
    if (reachedAtRow === null && lastPlacement.col === target.col && lastPlacement.orientation === target.orientation) {
      reachedAtRow = lastPlacement.row;
    }
    stepPlayfield(pf, botIntent(bot, pf));
  }
  expect(reachedAtRow).not.toBeNull();
  expect(reachedAtRow as number).toBeLessThanOrEqual(2);
  expect(lastPlacement.col).toBe(target.col);
  expect(lastPlacement.orientation).toBe(target.orientation);
}

describe('skill', () => {
  it('gets steadily quicker, more careful and farsighted from skill 1 to 5', () => {
    BOT_SKILLS.slice(1).forEach((skill, index) => {
      const weaker = BOT_SKILLS[index] as BotSkill;
      expect(skill.reactionTicks).toBeLessThan(weaker.reactionTicks);
      expect(skill.mistakeRate).toBeLessThan(weaker.mistakeRate);
      expect(skill.lookahead).toBeGreaterThanOrEqual(weaker.lookahead);
    });
  });

  it('plays a slip as one of the best spots: a bot that slips among only the best one plays like one that never slips', () => {
    const hashesFor = (skill: BotSkill): number[] => {
      const pf = newPlayfield();
      const bot = createBot(skill, 9);
      const hashes: number[] = [];
      for (let tick = 0; tick < 600; tick++) {
        stepPlayfield(pf, botIntent(bot, pf));
        hashes.push(hashPlayfield(pf));
      }
      return hashes;
    };
    const slippingToTheBest: BotSkill = { ...CAREFUL, mistakeRate: 1, slipDepth: 1 };
    expect(hashesFor(slippingToTheBest)).toEqual(hashesFor(CAREFUL));
  });
});
