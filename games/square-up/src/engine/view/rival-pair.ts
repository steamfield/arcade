import { createRng } from '@arcade/core';
import { drawPair } from '../../logic/active.ts';
import { cellAt, inBounds } from '../../logic/grid.ts';
import { type PairCell, pairOffsets } from '../../logic/pair.ts';
import type { Playfield } from '../../logic/playfield.ts';
import type { PairColours } from '../../logic/types.ts';
import type { PairPose } from '../../net/pose.ts';

const halfA: PairCell = { col: 0, row: 0, colour: 'p', link: 'right' };
const halfB: PairCell = { col: 0, row: 0, colour: 'p', link: 'left' };
const visibleHalves: [PairCell | null, PairCell | null] = [null, null];
const chipCache = new WeakMap<Playfield, { sequenceState: number; colours: PairColours }>();

/** Visible halves in sequence order. Consume the scratch tuple before the next call. */
export function rivalPairCells(pf: Playfield, pose: PairPose): [PairCell | null, PairCell | null] {
  // Piece 0 is already spawned. Between locks, the replica has the next pair's colours ready.
  const colours = pf.active?.colours ?? pf.next;
  const { a, b } = pairOffsets(pose.orientation);
  halfA.col = pose.col + a.dCol;
  halfA.row = pose.row + a.dRow;
  halfA.colour = colours.a;
  halfA.link = a.link;
  halfB.col = pose.col + b.dCol;
  halfB.row = pose.row + b.dRow;
  halfB.colour = colours.b;
  halfB.link = b.link;
  visibleHalves[0] = visible(pf, halfA) ? halfA : null;
  visibleHalves[1] = visible(pf, halfB) ? halfB : null;
  return visibleHalves;
}

function visible(pf: Playfield, cell: PairCell): boolean {
  return inBounds(cell.col, cell.row) && cellAt(pf.grid, cell.col, cell.row) === null;
}

/** Colours for the next chip, one draw ahead when the queued pair is visible on the rival board. */
export function nextChipColours(pf: Playfield, rivalPair: PairPose | null): PairColours {
  if (!pf.config.replica || pf.active || !rivalPair) return pf.next;
  const halves = rivalPairCells(pf, rivalPair);
  if (!halves[0] && !halves[1]) return pf.next;
  const sequenceState = pf.sequence.state();
  const cached = chipCache.get(pf);
  if (cached?.sequenceState === sequenceState) return cached.colours;
  const colours = drawPair(createRng(sequenceState));
  chipCache.set(pf, { sequenceState, colours });
  return colours;
}
