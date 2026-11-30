/**
 * Which sound each game event makes, as plain data. The synth turns a `SoundSpec` into WebAudio
 * nodes; nothing here touches WebAudio, so the table can be tested directly.
 */
import type { GameEvent } from '../../logic/events.ts';
import type { Colour } from '../../logic/types.ts';
import type { Voice } from './sound-types.ts';

/** One sound effect. Pitches are MIDI note numbers (60 = middle C); times are seconds. */
export interface SoundSpec {
  voice: Voice;
  /** The base pitch. Intervals are semitones above it. */
  pitch: number;
  duration: number;
  /** Peak gain, 0 to 1. */
  gain: number;
  /** Extra notes as semitone offsets from `pitch`. A `stab` plays them together, other voices in order. */
  intervals: readonly number[];
  /** Seconds the music dips for when this sound plays. */
  duckMusic?: number;
}

const MAJOR_TRIAD = [0, 4, 7];
const MAJOR_SCALE_STEPS = [0, 2, 4, 5, 7, 9, 11];
const SEMITONES_PER_OCTAVE = 12;

/** Line-clear stabs sit a third apart: pink low, yellow in the middle, violet high. */
const COLOUR_PITCH: Record<Colour, number> = { p: 60, y: 64, v: 67 };
const CHAIN_ARPEGGIO_BASE = 72;
const MOVE_PITCH = 76;
const ROTATE_PITCH = 83;
const SOFT_LOCK_PITCH = 52;
const HARD_LOCK_PITCH = 40;
const STREAK_BASE = 79;

/** Semitones above the root of a major scale after `steps` scale steps, continuing past the octave. */
export function scaleStepsUp(steps: number): number {
  const octaves = Math.floor(steps / MAJOR_SCALE_STEPS.length);
  return octaves * SEMITONES_PER_OCTAVE + (MAJOR_SCALE_STEPS[steps % MAJOR_SCALE_STEPS.length] ?? 0);
}

/**
 * The sound a game event makes, or null when the event is silent (spawns, settles, level and game
 * ends, which the music and the other events already cover).
 */
export function sfxFor(event: GameEvent): SoundSpec | null {
  switch (event.type) {
    case 'piece.moved':
      return { voice: 'blip', pitch: MOVE_PITCH, duration: 0.04, gain: 0.25, intervals: [] };
    case 'piece.rotated':
      return { voice: 'blip', pitch: ROTATE_PITCH, duration: 0.05, gain: 0.25, intervals: [] };
    case 'piece.locked':
      return event.hard
        ? { voice: 'kick', pitch: HARD_LOCK_PITCH, duration: 0.18, gain: 0.6, intervals: [] }
        : { voice: 'kick', pitch: SOFT_LOCK_PITCH, duration: 0.08, gain: 0.4, intervals: [] };
    case 'line.cleared':
      return {
        voice: 'stab',
        pitch: COLOUR_PITCH[event.colour] + scaleStepsUp(Math.max(event.chain, 1) - 1),
        duration: 0.28,
        gain: 0.4,
        intervals: MAJOR_TRIAD,
      };
    case 'chain.step':
      return {
        voice: 'lead',
        pitch: CHAIN_ARPEGGIO_BASE + scaleStepsUp(Math.max(event.chain, 1) - 1),
        duration: 0.3,
        gain: 0.3,
        intervals: [0, 4, 7, 12, 16],
      };
    case 'streak.changed':
      // A quick two-note rise that starts a scale step higher for each streak step; a reset is silent.
      if (event.streak < 1) return null;
      return {
        voice: 'blip',
        pitch: STREAK_BASE + scaleStepsUp(event.streak - 1),
        duration: 0.12,
        gain: 0.28,
        intervals: [0, 7],
      };
    case 'junk.sent':
      return { voice: 'zap', pitch: 60, duration: 0.18, gain: 0.3, intervals: [] };
    case 'junk.queued':
      return { voice: 'kick', pitch: 34, duration: 0.25, gain: 0.6, intervals: [], duckMusic: 0.3 };
    case 'junk.dropped':
      return { voice: 'kick', pitch: 43, duration: 0.15, gain: 0.3, intervals: [] };
    case 'playfield.cleared':
      return { voice: 'lead', pitch: 72, duration: 0.6, gain: 0.35, intervals: [0, 4, 7, 12, 7, 12, 16] };
    case 'playfield.toppedOut':
      return { voice: 'lead', pitch: 64, duration: 0.7, gain: 0.35, intervals: [0, -2, -5, -9, -14] };
    case 'match.ended':
      return { voice: 'lead', pitch: 60, duration: 1.2, gain: 0.35, intervals: [0, 7, 4, 12, 7, 16, 12, 19, 24] };
    default:
      return null;
  }
}
