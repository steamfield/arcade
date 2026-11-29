/**
 * Lays a `SoundSpec` out as the timed notes the synth plays: a stab sounds its intervals together,
 * a figure (arpeggio, fanfare, fall) sounds them one after another across its duration.
 */
import type { SoundSpec } from './sfx.ts';
import type { VoiceNote } from './synth.ts';

/** Each figure note rings a little past its slot so the run sounds joined up. */
const FIGURE_OVERLAP = 1.5;

/** The notes that make `spec` sound when it starts at context time `at`. */
export function notesForSound(spec: SoundSpec, at: number): VoiceNote[] {
  const pitches = spec.intervals.length > 0 ? spec.intervals.map((interval) => spec.pitch + interval) : [spec.pitch];
  if (spec.voice === 'stab' || pitches.length === 1) {
    return [{ voice: spec.voice, at, duration: spec.duration, gain: spec.gain, pitches }];
  }
  const slot = spec.duration / pitches.length;
  return pitches.map((pitch, index) => ({
    voice: spec.voice,
    at: at + index * slot,
    duration: slot * FIGURE_OVERLAP,
    gain: spec.gain,
    pitches: [pitch],
  }));
}
