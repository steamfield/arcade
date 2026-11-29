import { describe, expect, it } from 'vitest';
import { notesBetween } from './sequencer.ts';
import { BASE_LAYERS, type Layer, type Note, type Song } from './song-types.ts';
import { SONGS } from './songs.ts';

const ALL_LAYERS: Layer[] = [...BASE_LAYERS, 'lead', 'tension'];

const note = (beat: number, layer: Layer): Note => ({
  beat,
  length: 0.5,
  layer,
  voice: 'blip',
  pitches: [60],
  gain: 0.5,
});

/** Two bars of 4 beats: a drum on every beat, a lead note on beat 1.5 and a tension note on 6. */
const tinySong: Song = {
  name: 'tiny',
  bpm: 120,
  beatsPerBar: 4,
  bars: 2,
  scale: [0],
  notes: [0, 1, 2, 3, 4, 5, 6, 7].map((beat) => note(beat, 'drums')).concat([note(1.5, 'lead'), note(6, 'tension')]),
};

describe('notesBetween', () => {
  it('returns notes starting in a half-open window, in the layers asked for', () => {
    const beats = notesBetween(tinySong, 1, 3, ['drums']).map((n) => n.beat);
    expect(beats).toEqual([1, 2]);
  });

  it('wraps across the loop end with absolute beats', () => {
    const beats = notesBetween(tinySong, 7, 10, ['drums']).map((n) => n.beat);
    expect(beats).toEqual([7, 8, 9]);
  });

  it('wraps again on later loops', () => {
    const beats = notesBetween(tinySong, 23, 25, ['drums']).map((n) => n.beat);
    expect(beats).toEqual([23, 24]);
  });

  it('returns the same notes however a window is split', () => {
    for (const song of Object.values(SONGS)) {
      const whole = notesBetween(song, 60, 140.3, ALL_LAYERS);
      const split = [60, 61.7, 64, 100.123, 128, 140.3]
        .slice(1)
        .flatMap((end, i) => notesBetween(song, [60, 61.7, 64, 100.123, 128][i] ?? 0, end, ALL_LAYERS));
      expect(split).toEqual(whole);
      expect(whole.length).toBeGreaterThan(0);
    }
  });

  it('adding lead or tension adds notes and leaves the base layers untouched', () => {
    for (const song of Object.values(SONGS)) {
      const loopBeats = song.bars * song.beatsPerBar;
      const base = notesBetween(song, 0, loopBeats, BASE_LAYERS);
      for (const extra of ['lead', 'tension'] as const) {
        const withExtra = notesBetween(song, 0, loopBeats, [...BASE_LAYERS, extra]);
        expect(withExtra.length).toBeGreaterThan(base.length);
        expect(withExtra.filter((n) => n.layer !== extra)).toEqual(base);
        expect(withExtra.filter((n) => n.layer === extra).length).toBe(withExtra.length - base.length);
      }
    }
  });
});
