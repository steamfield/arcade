import { describe, expect, it } from 'vitest';
import { buildSong, type SectionSpec } from './song-builder.ts';
import { SONGS } from './songs.ts';

const SEMITONES = 12;
const MIN_BARS = 16;

describe.each(Object.entries(SONGS))('track %s', (_, song) => {
  it('runs at least 16 bars with an A and a B section', () => {
    expect(song.bars).toBeGreaterThanOrEqual(MIN_BARS);
    expect(song.bars % 2).toBe(0);
  });

  it('has sound in every bar from drums, bass and stabs', () => {
    for (let bar = 0; bar < song.bars; bar++) {
      const inBar = song.notes.filter((n) => Math.floor(n.beat / song.beatsPerBar) === bar);
      for (const layer of ['drums', 'bass', 'stabs', 'lead'] as const) {
        expect(
          inBar.some((n) => n.layer === layer),
          `bar ${bar} ${layer}`,
        ).toBe(true);
      }
    }
  });

  it('keeps bass and lead in one key', () => {
    const scale = new Set(song.scale);
    const outside = song.notes
      .filter((n) => n.layer === 'bass' || n.layer === 'lead')
      .flatMap((n) => n.pitches)
      .filter((pitch) => !scale.has(pitch % SEMITONES));
    expect(outside).toEqual([]);
  });

  it('keeps every note inside the loop', () => {
    const loopBeats = song.bars * song.beatsPerBar;
    expect(song.notes.every((n) => n.beat >= 0 && n.beat < loopBeats)).toBe(true);
  });
});

describe('the two tracks', () => {
  it('differ in tempo: a swung groove near 104 and a house groove near 122', () => {
    expect(SONGS.a.bpm).toBe(104);
    expect(SONGS.b.bpm).toBe(122);
  });

  it('track b kicks on every beat', () => {
    const kicks = SONGS.b.notes.filter((n) => n.voice === 'kick').map((n) => n.beat);
    const firstBar = kicks.filter((beat) => beat < SONGS.b.beatsPerBar);
    expect(firstBar).toEqual([0, 1, 2, 3]);
  });
});

describe('buildSong', () => {
  it('rejects a step pattern that is not 16 steps long', () => {
    const section: SectionSpec = {
      kick: 'x..',
      snare: '',
      fill: '',
      hat: '',
      stabs: '',
      bass: '',
      chords: [{ root: 40, tones: [60] }],
      lead: [[]],
    };
    expect(() =>
      buildSong({ name: 'bad', bpm: 100, swing: 0, scale: [0], sections: [section], padRise: [60] }),
    ).toThrow(/expected 16/);
  });
});
