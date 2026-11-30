/**
 * What the runtime tells the audio port given the player's settings and the board: which track
 * plays, whether everything is muted, which events a person at this screen hears, and how close
 * the stack is to the top. Pure.
 */
import type { GameEvent } from '../../logic/events.ts';
import { cellAt } from '../../logic/grid.ts';
import type { Settings } from '../../logic/save.ts';
import { COLS, type Grid, ROWS } from '../../logic/types.ts';
import type { SeatInfo } from '../seats.ts';

/** The stack height, as a share of the board, at which the music's tension starts to rise. */
const DANGER_FROM = 0.5;

/** The track to play in a run, or null when music is off. */
export function trackFor(settings: Settings): 'a' | 'b' | null {
  return settings.track === 'off' ? null : settings.track;
}

/** True when the synth should be muted outright: music off and sound off. */
export function mutedFor(settings: Settings): boolean {
  return settings.track === 'off' && !settings.sound;
}

/** 0 while the stack is in the lower half of the board, rising to 1 as it reaches the top row. */
export function stackDanger(grid: Grid): number {
  let top = ROWS;
  for (let row = 0; row < ROWS && top === ROWS; row++) {
    for (let col = 0; col < COLS; col++) {
      if (cellAt(grid, col, row)?.kind === 'square') {
        top = row;
        break;
      }
    }
  }
  const height = (ROWS - top) / ROWS;
  return Math.max(0, Math.min(1, (height - DANGER_FROM) / (1 - DANGER_FROM)));
}

/** Events heard whoever's seat they carry: the game and the match ending. */
const ENDINGS: ReadonlySet<GameEvent['type']> = new Set(['game.ended', 'match.ended']);

/**
 * The events the audio plays: those on a human seat's board (junk queued for or dropped on it
 * included) and the endings. The cpu's moves, locks and top-out stay silent, so they neither
 * sound like yours nor use up the effect gate your own moves need.
 */
export function heardEvents(events: readonly GameEvent[], seats: readonly SeatInfo[]): GameEvent[] {
  return events.filter((event) => ENDINGS.has(event.type) || seats[event.seat]?.kind === 'human');
}
