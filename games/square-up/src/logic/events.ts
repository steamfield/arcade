/**
 * Everything observable that happens in a match. Tests, `arcade see`, the views and the audio all
 * read these. Every event names the seat it happened to, so one log serves any number of boards.
 */
import type { CellPos, Colour, FinishRecord, MoveRecord, PairColours } from './types.ts';

/** A cleared cell as the view needs it: where it was and what it looked like. */
export interface ClearedCell extends CellPos {
  colour: Colour;
  kind: 'triangle' | 'square';
}

/** Events a playfield emits about itself. */
export type PlayfieldEvent =
  | { type: 'piece.spawned'; seat: number; index: number; colours: PairColours }
  | { type: 'piece.moved'; seat: number; dx: -1 | 1 }
  | { type: 'piece.rotated'; seat: number; dir: 'cw' | 'ccw' }
  | { type: 'piece.locked'; seat: number; index: number; hard: boolean }
  | { type: 'line.cleared'; seat: number; colour: Colour; cells: ClearedCell[]; chain: number }
  | { type: 'chain.step'; seat: number; chain: number }
  | {
      type: 'move.settled';
      seat: number;
      record: MoveRecord;
      lines: number;
      triangles: number;
      /** Combo points the move scored for clearing two or more lines, 0 for fewer. */
      combo: number;
    }
  /**
   * A triangle-clearing move changed the streak's value; the next one must lock before `expiresAt`
   * to raise it. A move that restarts the window without changing the value (0 to 0, 5 to 5) emits
   * nothing; `Playfield.streak` always holds the current window.
   */
  | { type: 'streak.changed'; seat: number; streak: number; expiresAt: number }
  | { type: 'junk.sent'; seat: number; colours: Colour[] }
  | { type: 'junk.dropped'; seat: number; columns: number[]; colours: Colour[] }
  | { type: 'playfield.cleared'; seat: number; finish: FinishRecord }
  | { type: 'playfield.toppedOut'; seat: number; finish: FinishRecord };

/** Events the match layer adds. `seat` is the seat the event is about. */
export type MatchEvent =
  | { type: 'junk.queued'; seat: number; colours: Colour[] }
  | { type: 'level.started'; seat: number; level: number }
  | { type: 'game.ended'; seat: number; winner: number | null }
  | { type: 'match.ended'; seat: number; winner: number | null };

/** Every logic event. */
export type GameEvent = PlayfieldEvent | MatchEvent;
