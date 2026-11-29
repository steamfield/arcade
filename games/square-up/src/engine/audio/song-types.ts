/**
 * The shape of a song: a looping list of notes, each tagged with the layer that plays it. Positions
 * are in beats from the start of the loop, so a song is independent of tempo and of the audio clock.
 */
import type { Voice } from './sound-types.ts';

/** The groups of notes that can be switched on and off while a song plays. */
export type Layer = 'drums' | 'bass' | 'stabs' | 'lead' | 'tension';

/** Layers that play all the time. */
export const BASE_LAYERS: readonly Layer[] = ['drums', 'bass', 'stabs'];

/** One note of a song. */
export interface Note {
  /** Start, in beats from the start of the loop (or of the window it was returned for). */
  beat: number;
  /** Length in beats. */
  length: number;
  layer: Layer;
  voice: Voice;
  /** MIDI pitches played together; drums other than the kick leave it empty. */
  pitches: readonly number[];
  /** Peak gain, 0 to 1. */
  gain: number;
}

/** A looping song. */
export interface Song {
  name: string;
  bpm: number;
  beatsPerBar: number;
  bars: number;
  /** The pitch classes (0 to 11) the bass and lead stay inside. */
  scale: readonly number[];
  /** Every note of one pass through the loop, ordered by `beat`. */
  notes: readonly Note[];
}
