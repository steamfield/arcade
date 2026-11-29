/**
 * Plays a song on the synth. Each call to `update` schedules the notes that fall in the next
 * short lookahead window against the audio clock, so timing does not depend on the frame rate.
 * Layers are chosen per bar by a `LayerPlan`.
 */
import { createLayerPlan, type LayerPlan } from './layers.ts';
import { notesBetween } from './sequencer.ts';
import type { Song } from './song-types.ts';
import type { Synth } from './synth.ts';

/** Seconds ahead of the clock that notes are scheduled. */
export const LOOKAHEAD_SECONDS = 0.1;
/** Seconds between pressing play and the first beat, so the first notes are not late. */
const START_DELAY_SECONDS = 0.05;
const SECONDS_PER_MINUTE = 60;

/** Plays one song at a time. */
export interface MusicPlayer {
  /** Starts `song` from its first beat, or stops the music with null. */
  play(song: Song | null): void;
  /** Passes the match's chain and danger to the layer plan. */
  setIntensity(chain: number, danger: number): void;
  /** Schedules whatever falls inside the lookahead window; call it every few tens of milliseconds. */
  update(): void;
}

/** A music player that plays nothing until `play` gives it a song. */
export function createMusicPlayer(synth: Synth): MusicPlayer {
  let current: { song: Song; startTime: number; scheduledBeat: number; plan: LayerPlan } | null = null;

  const beatAt = (time: number, song: Song, startTime: number) => ((time - startTime) * song.bpm) / SECONDS_PER_MINUTE;

  return {
    play(song) {
      current = song
        ? {
            song,
            startTime: synth.now() + START_DELAY_SECONDS,
            scheduledBeat: 0,
            plan: createLayerPlan(song.beatsPerBar),
          }
        : null;
    },
    setIntensity(chain, danger) {
      if (!current) return;
      current.plan.observe(beatAt(synth.now(), current.song, current.startTime), chain, danger);
    },
    update() {
      if (!current) return;
      const { song, startTime, plan } = current;
      // After a stall, skip what has already passed instead of playing it all at once.
      const from = Math.max(current.scheduledBeat, beatAt(synth.now(), song, startTime));
      const to = beatAt(synth.now() + LOOKAHEAD_SECONDS, song, startTime);
      if (to <= from) return;
      for (const [segmentFrom, segmentTo] of splitAtBarLines(from, to, song.beatsPerBar)) {
        const bar = Math.floor(segmentFrom / song.beatsPerBar);
        const layers = plan.layersForBar(bar, bar * song.beatsPerBar);
        for (const note of notesBetween(song, segmentFrom, segmentTo, layers)) {
          const secondsPerBeat = SECONDS_PER_MINUTE / song.bpm;
          synth.play(
            {
              voice: note.voice,
              at: startTime + note.beat * secondsPerBeat,
              duration: note.length * secondsPerBeat,
              gain: note.gain,
              pitches: note.pitches,
            },
            'music',
          );
        }
      }
      current.scheduledBeat = to;
    },
  };
}

/** The window `[from, to)` cut into pieces that each sit inside one bar. */
function splitAtBarLines(from: number, to: number, beatsPerBar: number): [number, number][] {
  const pieces: [number, number][] = [];
  let start = from;
  while (start < to) {
    const barEnd = (Math.floor(start / beatsPerBar) + 1) * beatsPerBar;
    const end = Math.min(barEnd, to);
    pieces.push([start, end]);
    start = end;
  }
  return pieces;
}
