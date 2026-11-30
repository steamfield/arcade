/**
 * Launch boards for scenarios: `?setup=<name>` (with `?debug=1` or in test mode) swaps a fresh
 * solo run's first board and first pair for a small hand-written one, and in versus seat 0's board
 * in every game, so a scenario can reach a level clear, a top-out or a game's end in a few moves.
 * Unlike a capture stage the run is real: it ticks, scores, saves bests and goes on to generated
 * levels.
 */
import type { Logger } from '@arcade/core';
import { parseGrid } from '../../logic/grid.ts';
import type { Match } from '../../logic/match.ts';
import type { PairColours } from '../../logic/types.ts';
import type { StageGate } from '../capture-stages.ts';

/** Every setup name. */
export const BOARD_SETUPS = ['oneTriangle', 'nearFull'] as const;

/** A name from `BOARD_SETUPS`. */
export type BoardSetup = (typeof BOARD_SETUPS)[number];

interface SetupBoard {
  ascii: string;
  /** The first pair, which spawns at columns 3 and 4. */
  pair: PairColours;
}

/** Repeats a column pattern down rows 1 to 15 of columns 3 and 4, alternating colours so nothing lines up. */
const NEAR_FULL_ROWS = ['...PY...', '...YV...', '...VP...'];

const BOARDS: Record<BoardSetup, SetupBoard> = {
  // A pink pair dropped straight down makes five pinks in the bottom row, the triangle among them.
  oneTriangle: { ascii: 'Ppp.....', pair: { a: 'p', b: 'p' } },
  // Columns 3 and 4 are full below the spawn row, so a pair dropped straight down locks there and
  // the next has no room. Moved two columns left first, the pink pair lines up with the two pink
  // triangles in the bottom row, so a run can score before it tops out.
  nearFull: {
    ascii: [...Array.from({ length: 14 }, (_, row) => NEAR_FULL_ROWS[row % 3]), 'P..PY...'].join('\n'),
    pair: { a: 'p', b: 'p' },
  },
};

/**
 * The setup `search` asks for, or null when it names none, names an unknown one (warned with the
 * valid names), or the page is in neither debug nor test mode.
 */
export function boardSetupFor(gate: StageGate, search: string, log: Logger): BoardSetup | null {
  if (!gate.debug && !gate.testMode) return null;
  const name = new URLSearchParams(search).get('setup');
  const setup = BOARD_SETUPS.find((candidate) => candidate === name);
  if (name !== null && !setup) log.warn(`unknown ?setup=${name}; valid setups: ${BOARD_SETUPS.join(', ')}`);
  return setup ?? null;
}

/**
 * Puts the setup's board and first pair on seat 0 of a match that has just been created.
 *
 * @throws {Error} When the seat has no pair in play, which a just-created match always has.
 */
export function applyBoardSetup(match: Match, setup: BoardSetup): void {
  const seat = match.seats[0];
  if (!seat?.active) throw new Error(`applyBoardSetup: seat 0 has no pair in play for ?setup=${setup}`);
  const board = BOARDS[setup];
  seat.grid = parseGrid(board.ascii);
  seat.trianglesLeft = seat.grid.filter((cell) => cell?.kind === 'triangle').length;
  seat.active.colours = { ...board.pair };
}
