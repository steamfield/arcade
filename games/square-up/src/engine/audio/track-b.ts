/**
 * Track B: a house groove at 122 bpm in D minor, four on the floor with off-beat hats. Eight bars
 * of verse (A section) and eight of a higher chorus (B section).
 */
import { buildSong, type ChordSpec, type SectionSpec } from './song-builder.ts';

const D_MINOR = [2, 4, 5, 7, 9, 10, 0];

const DM7: ChordSpec = { root: 38, tones: [65, 69, 72, 74] };
const DM: ChordSpec = { root: 38, tones: [65, 69, 74] };
const BB: ChordSpec = { root: 34, tones: [65, 70, 74] };
const C: ChordSpec = { root: 36, tones: [64, 67, 72] };
const GM: ChordSpec = { root: 43, tones: [67, 70, 74] };
const AM: ChordSpec = { root: 33, tones: [64, 69, 72] };

const verse: SectionSpec = {
  kick: 'X...X...X...X...',
  snare: '....X.......X...',
  fill: '....X.......XXXX',
  hat: 'x.X.x.X.x.X.x.X.',
  stabs: '..x.....x..x....',
  bass: '.0..0..o.0..0.7.',
  chords: [DM7, BB, C, AM, DM7, BB, GM, AM],
  lead: [
    [
      [0, 81, 3],
      [4, 79, 2],
      [6, 77, 2],
      [8, 81, 4],
    ],
    [
      [0, 82, 3],
      [4, 81, 2],
      [6, 79, 2],
      [8, 77, 4],
    ],
    [
      [0, 79, 3],
      [4, 81, 2],
      [6, 84, 2],
      [8, 81, 4],
    ],
    [
      [0, 76, 2],
      [3, 79, 2],
      [6, 81, 2],
      [8, 81, 6],
    ],
    [
      [0, 81, 3],
      [4, 86, 2],
      [6, 84, 2],
      [8, 81, 4],
    ],
    [
      [0, 82, 3],
      [4, 84, 2],
      [6, 82, 2],
      [8, 81, 4],
    ],
    [
      [0, 79, 2],
      [3, 82, 2],
      [6, 79, 2],
      [8, 77, 4],
    ],
    [
      [0, 76, 2],
      [3, 77, 2],
      [6, 76, 2],
      [8, 74, 8],
    ],
  ],
};

const chorus: SectionSpec = {
  kick: 'X...X...X...X...',
  snare: '....X.......X..x',
  fill: '....X.......XXXX',
  hat: 'x.X.x.X.x.X.x.X.',
  stabs: 'x..x..x...x.x..x',
  bass: '0.0.o.0.7.0.o.7.',
  chords: [GM, DM, BB, C, GM, DM, C, AM],
  lead: [
    [
      [0, 86, 2],
      [2, 84, 2],
      [4, 82, 4],
      [8, 79, 4],
    ],
    [
      [0, 81, 2],
      [2, 82, 2],
      [4, 81, 4],
      [8, 77, 4],
    ],
    [
      [0, 82, 2],
      [2, 84, 2],
      [4, 86, 4],
      [8, 82, 4],
    ],
    [
      [0, 84, 3],
      [4, 79, 2],
      [6, 81, 2],
      [8, 84, 4],
    ],
    [
      [0, 86, 2],
      [2, 84, 2],
      [4, 82, 4],
      [8, 79, 4],
    ],
    [
      [0, 81, 2],
      [2, 77, 2],
      [4, 81, 4],
      [8, 84, 4],
    ],
    [
      [0, 84, 3],
      [4, 81, 2],
      [6, 79, 2],
      [8, 76, 4],
    ],
    [
      [0, 81, 4],
      [6, 79, 2],
      [8, 81, 8],
    ],
  ],
};

/** Track B as a looping song: 16 bars, verse then chorus. */
export const TRACK_B = buildSong({
  name: 'b',
  bpm: 122,
  swing: 0,
  scale: D_MINOR,
  sections: [verse, chorus],
  padRise: [62, 65, 67, 69],
});
