/**
 * The wait between a level or game ending and its results panel, so the board's burst or grey-out
 * plays first. Solo, versus and versus online all count it here. Pure.
 */

/** Whatever keeps the wait: ticks left before the panel, or null while the board is played. */
export interface EndingWait {
  wait: number | null;
}

/**
 * Counts the wait one tick: starts it at `delay` on the first ended tick, and is true only on the
 * tick it runs out. False while playing and once the wait is spent, so a match that changes status
 * after its panel opened (the rival leaving between games) never opens a second one here; the
 * caller swaps that panel itself. Setting `wait` back to null starts over for the next board.
 */
export function advanceEnding(holder: EndingWait, ended: boolean, delay: number): boolean {
  if (!ended) return false;
  if (holder.wait === null) {
    holder.wait = delay;
    return false;
  }
  if (holder.wait === 0) return false;
  holder.wait -= 1;
  return holder.wait === 0;
}
