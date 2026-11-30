/**
 * The shared vocabulary of the rules: board size, colours, cells, pair placements and the
 * per-tick intent a seat feeds its playfield.
 */

/** Board width in cells. */
export const COLS = 8;
/** Board height in cells. Row 0 is the top row. */
export const ROWS = 16;

/** The three game colours: pink, yellow and violet. */
export type Colour = 'p' | 'y' | 'v';

/** Every colour, in the order generation and tie-breaks walk them. */
export const COLOURS: readonly Colour[] = ['p', 'y', 'v'];

/** Which neighbour holds the other half of a square's pair, or `none` for a loose square. */
export type Link = 'none' | 'left' | 'right' | 'up' | 'down';

/** One occupied board cell. Triangles never fall and are never linked. */
export interface Cell {
  kind: 'triangle' | 'square';
  colour: Colour;
  link: Link;
}

/** The board, row-major: index `row * COLS + col`, row 0 at the top. */
export type Grid = (Cell | null)[];

/** A board position. */
export interface CellPos {
  col: number;
  row: number;
}

/** The four ways a pair can sit. See `pairCells` for where each half goes. */
export type Orientation = 0 | 1 | 2 | 3;

/** Where a pair is: the position of its lower-left cell plus its orientation. */
export interface Placement {
  col: number;
  row: number;
  orientation: Orientation;
}

/** The colours of a pair's two halves. */
export interface PairColours {
  a: Colour;
  b: Colour;
}

/** Base gravity, chosen per seat. */
export type Speed = 'low' | 'medium' | 'high';

/** Classic keeps the base rules; Modern adds hard drop and a capped lock delay. */
export type Pace = 'classic' | 'modern';

/**
 * What a seat asks for on one tick. `left`, `right` and `down` are held states (auto-repeat is the
 * playfield's job); the rotates and `hardDrop` are true only on the tick the button went down.
 */
export interface Intent {
  left: boolean;
  right: boolean;
  down: boolean;
  rotateCw: boolean;
  rotateCcw: boolean;
  hardDrop: boolean;
}

/** An intent with nothing held or pressed. */
export const NO_INTENT: Intent = {
  left: false,
  right: false,
  down: false,
  rotateCw: false,
  rotateCcw: false,
  hardDrop: false,
};

/** Loose squares sent to an opponent by one move, one colour per square, two to four of them. */
export interface JunkBatch {
  colours: Colour[];
}

/**
 * Everything another browser needs to repeat one move: which piece, where it locked, how many junk
 * batches had landed before it spawned, and the hash of the board once it settled. This is the
 * payload of the online `lock` message.
 */
export interface MoveRecord {
  /** The piece's index in the sequence, from 0. */
  index: number;
  col: number;
  row: number;
  orientation: Orientation;
  /**
   * The exact playfield tick the piece locked on. A replica rebuilds the streak from it (the
   * window and the multiplier the move scores with), so it must match the live board's lock tick.
   */
  tick: number;
  /** Junk batches the playfield had applied, in total, before this piece spawned. */
  junkApplied: number;
  hash: number;
}

/**
 * How a playfield ended: cleared or topped out. It rides on the final event whether a lock or
 * landing junk caused the end, so a replica can reach the same end when no move record carries it.
 * This is the payload of the online `finish` frame.
 */
export interface FinishRecord {
  outcome: 'cleared' | 'toppedOut';
  /** How many pairs had spawned when the playfield ended. */
  index: number;
  /** The playfield tick it ended on. */
  tick: number;
  /** Junk batches the playfield had applied in total when it ended. */
  junkApplied: number;
  hash: number;
}
