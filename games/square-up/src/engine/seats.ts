/** Who sits at each board of the match on screen. Views read this for names; the flow sets it. */

/** One seat of the match on screen. */
export interface SeatInfo {
  /** The short name shown above the board: "you", "cpu", "player 1". Lower case, like every label. */
  name: string;
  /** `cpu` seats are steered by the bot; `remote` seats (phase 4) are replicas of another browser's board. */
  kind: 'human' | 'cpu' | 'remote';
}

/** Solo's one seat. */
export const SOLO_SEATS: readonly SeatInfo[] = [{ name: 'you', kind: 'human' }];
