import { createRng } from '@arcade/core';
import { drawPair } from '../../logic/active.ts';
import { cellAt, inBounds } from '../../logic/grid.ts';
import { type PairCell, pairCells } from '../../logic/pair.ts';
import type { Playfield } from '../../logic/playfield.ts';
import type { PairColours } from '../../logic/types.ts';
import type { PairPose } from '../../net/pose.ts';

/** The visible halves of the replica's expected piece, in the order of its sequence colours. */
export function rivalPairCells(pf: Playfield, pose: PairPose): [PairCell | null, PairCell | null] {
  // Piece 0 is already spawned. Between locks, the replica has the next pair's colours ready.
  const [a, b] = pairCells(pf.active?.colours ?? pf.next, pose);
  const visible = ({ col, row }: PairCell) => inBounds(col, row) && cellAt(pf.grid, col, row) === null;
  return [visible(a) ? a : null, visible(b) ? b : null];
}

/** Colours for the next chip, one draw ahead when the queued pair is visible on the rival board. */
export function nextChipColours(pf: Playfield, rivalPair: PairPose | null): PairColours {
  if (!pf.config.replica || pf.active || !rivalPair) return pf.next;
  const [a, b] = rivalPairCells(pf, rivalPair);
  if (!a && !b) return pf.next;
  return drawPair(createRng(pf.sequence.state()));
}
