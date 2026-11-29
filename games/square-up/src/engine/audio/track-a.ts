/**
 * Track A: a new jack swing groove at 104 bpm in F minor, 16th notes swung. Eight bars of verse
 * (A section) and eight of a higher, busier chorus (B section).
 */
import { buildSong, type ChordSpec, type SectionSpec } from './song-builder.ts';

const F_MINOR = [5, 7, 8, 10, 0, 1, 3];

const FM7: ChordSpec = { root: 41, tones: [65, 68, 72, 75] };
const DB: ChordSpec = { root: 37, tones: [65, 68, 72, 73] };
const EB: ChordSpec = { root: 39, tones: [67, 70, 75, 77] };
const CM7: ChordSpec = { root: 36, tones: [63, 67, 70, 72] };
const BBM7: ChordSpec = { root: 34, tones: [65, 68, 70, 73] };
const AB: ChordSpec = { root: 32, tones: [63, 67, 68, 72] };

const verse: SectionSpec = {
  kick: 'X..x....x.x.....',
  snare: '....X.......X...',
  fill: '....X.....X.XXXX',
  hat: 'X.xxX.xxX.xxX.xx',
  stabs: '..x....x..x.x...',
  bass: '0..0..o.0.7.0...',
  chords: [FM7, DB, EB, CM7, FM7, DB, BBM7, CM7],
  lead: [
    [
      [0, 77, 2],
      [3, 80, 1],
      [4, 84, 3],
      [8, 82, 2],
      [11, 80, 1],
    ],
    [
      [0, 80, 2],
      [3, 77, 1],
      [4, 73, 4],
      [10, 75, 2],
    ],
    [
      [0, 79, 2],
      [3, 82, 1],
      [4, 79, 2],
      [8, 75, 3],
      [12, 77, 2],
    ],
    [
      [0, 72, 3],
      [4, 75, 2],
      [7, 79, 1],
      [8, 77, 6],
    ],
    [
      [0, 77, 2],
      [3, 80, 1],
      [4, 84, 3],
      [8, 87, 2],
      [11, 84, 1],
    ],
    [
      [0, 82, 2],
      [3, 80, 1],
      [4, 77, 4],
      [10, 80, 2],
    ],
    [
      [0, 82, 2],
      [3, 80, 1],
      [4, 77, 2],
      [8, 73, 3],
      [12, 75, 2],
    ],
    [
      [0, 72, 4],
      [6, 75, 2],
      [8, 77, 8],
    ],
  ],
};

const chorus: SectionSpec = {
  kick: 'X..x..x.X..x.x..',
  snare: '....X.......X..X',
  fill: '....X.....X.XXXX',
  hat: 'X.xxX.xxX.xxX.xx',
  stabs: 'x..x..x...x.x..x',
  bass: '0.0.o.7.0.0.o.7.',
  chords: [BBM7, AB, DB, EB, BBM7, AB, CM7, CM7],
  lead: [
    [
      [0, 84, 3],
      [4, 82, 2],
      [6, 80, 2],
      [8, 82, 4],
    ],
    [
      [0, 80, 3],
      [4, 77, 2],
      [6, 80, 2],
      [8, 84, 4],
    ],
    [
      [0, 82, 3],
      [4, 80, 2],
      [6, 77, 2],
      [8, 75, 4],
    ],
    [
      [0, 79, 2],
      [2, 77, 2],
      [4, 75, 2],
      [6, 73, 2],
      [8, 72, 6],
    ],
    [
      [0, 84, 3],
      [4, 87, 2],
      [6, 84, 2],
      [8, 82, 4],
    ],
    [
      [0, 80, 3],
      [4, 84, 2],
      [6, 80, 2],
      [8, 77, 4],
    ],
    [
      [0, 75, 3],
      [4, 79, 2],
      [6, 77, 2],
      [8, 75, 4],
    ],
    [
      [0, 72, 2],
      [3, 75, 2],
      [6, 79, 2],
      [8, 77, 8],
    ],
  ],
};

/** Track A as a looping song: 16 bars, verse then chorus. */
export const TRACK_A = buildSong({
  name: 'a',
  bpm: 104,
  swing: 0.33,
  scale: F_MINOR,
  sections: [verse, chorus],
  padRise: [65, 67, 68, 72],
});
