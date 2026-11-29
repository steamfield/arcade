/**
 * Turns a compact song description (step strings and chord lists per section) into the flat note
 * list of a `Song`. Both tracks are written as `SongSpec`s and share this one expansion.
 */
import type { Note, Song } from './song-types.ts';

/** One lead note: the 16th-note step it starts on, its MIDI pitch and its length in steps. */
export type LeadNote = readonly [step: number, pitch: number, steps: number];

/** One bar's chord: the bass root and the pitches the stab plays together. */
export interface ChordSpec {
  root: number;
  tones: readonly number[];
}

/** A run of bars that share drum and rhythm patterns. Step strings are 16 characters, one per 16th. */
export interface SectionSpec {
  /** Kick pattern: `x` a hit, `X` an accented hit, `.` a rest. */
  kick: string;
  snare: string;
  hat: string;
  /** Replaces `snare` in the section's last bar. */
  fill: string;
  /** Stab hits, same characters as `kick`. */
  stabs: string;
  /** Bass hits: `0` root, `7` fifth, `o` octave, `.` rest. */
  bass: string;
  /** One chord per bar; its length is the section's bar count. */
  chords: readonly ChordSpec[];
  /** One list of lead notes per bar. */
  lead: readonly (readonly LeadNote[])[];
}

/** Everything that describes a song before its notes are laid out. */
export interface SongSpec {
  name: string;
  bpm: number;
  /** How far each odd 16th is pushed late, as a fraction of a 16th: 0 straight, 0.33 swung. */
  swing: number;
  scale: readonly number[];
  sections: readonly SectionSpec[];
  /** The tension pad's pitch for each bar of a short rise that repeats. */
  padRise: readonly number[];
}

type DrumVoice = 'kick' | 'snare' | 'hat';
type NoteMaker = (char: string, beat: number) => Note | null;

const BEATS_PER_BAR = 4;
const STEPS_PER_BAR = 16;
const BEATS_PER_STEP = BEATS_PER_BAR / STEPS_PER_BAR;
const KICK_PITCH = 36;
const BASS_INTERVALS: Record<string, number> = { '0': 0, '7': 7, o: 12 };
const BASS_DROP = 12;
const BASS_LENGTH = 0.4;
const STAB_LENGTH = 0.3;
const HAT_LENGTH = 0.1;
const DRUM_LENGTH = 0.2;
const GAINS = { kick: 0.9, snare: 0.6, hat: 0.3, bass: 0.7, stab: 0.35, lead: 0.4, pad: 0.25, tensionHat: 0.2 };
const ACCENT_BOOST = 1.4;

/**
 * The song `spec` describes, with every section's bars laid end to end.
 *
 * @throws {Error} When a step string is not 16 characters or a bar lacks a chord or lead line.
 */
export function buildSong(spec: SongSpec): Song {
  const notes: Note[] = [];
  let bar = 0;
  for (const section of spec.sections) {
    for (let barInSection = 0; barInSection < section.chords.length; barInSection++) {
      notes.push(...barNotes(spec, section, barInSection, bar));
      bar++;
    }
  }
  notes.sort((a, b) => a.beat - b.beat);
  return { name: spec.name, bpm: spec.bpm, beatsPerBar: BEATS_PER_BAR, bars: bar, scale: spec.scale, notes };
}

/** Every note of one bar, across all layers. */
function barNotes(spec: SongSpec, section: SectionSpec, barInSection: number, bar: number): Note[] {
  const chord = section.chords[barInSection];
  const lead = section.lead[barInSection];
  if (!chord || !lead) throw new Error(`${spec.name}: bar ${bar} needs both a chord and lead notes`);
  const isLastBar = barInSection === section.chords.length - 1;
  const stepBeat = (step: number) => bar * BEATS_PER_BAR + step * BEATS_PER_STEP + swingOffset(step, spec.swing);
  const hits = (pattern: string, make: NoteMaker) =>
    patternHits(spec.name, pattern).flatMap(({ char, step }) => make(char, stepBeat(step)) ?? []);
  const drum =
    (voice: DrumVoice, pitches: readonly number[]): NoteMaker =>
    (char, beat) =>
      drumNote(voice, char, beat, pitches);

  return [
    ...hits(section.kick, drum('kick', [KICK_PITCH])),
    ...hits(isLastBar ? section.fill : section.snare, drum('snare', [])),
    ...hits(section.hat, drum('hat', [])),
    ...hits(section.bass, (char, beat) => bassNote(char, beat, chord.root - BASS_DROP)),
    ...hits(section.stabs, (_, beat) => stabNote(beat, chord)),
    ...lead.map(([step, pitch, steps]) => leadNote(stepBeat(step), pitch, steps)),
    ...tensionNotes(spec, bar),
  ];
}

/** The 16ths a pattern string hits on, with the character that hit. */
function patternHits(songName: string, pattern: string): { char: string; step: number }[] {
  if (pattern.length !== STEPS_PER_BAR) {
    throw new Error(`${songName}: step pattern "${pattern}" has ${pattern.length} steps, expected ${STEPS_PER_BAR}`);
  }
  return [...pattern].flatMap((char, step) => (char === '.' ? [] : [{ char, step }]));
}

/** How late, in beats, a swung 16th lands. Only odd steps move. */
function swingOffset(step: number, swing: number): number {
  return step % 2 === 1 ? swing * BEATS_PER_STEP : 0;
}

/** One drum hit; accents are louder. */
function drumNote(voice: DrumVoice, char: string, beat: number, pitches: readonly number[]): Note {
  const accent = char === 'X' ? ACCENT_BOOST : 1;
  const length = voice === 'hat' ? HAT_LENGTH : DRUM_LENGTH;
  return { beat, length, layer: 'drums', voice, pitches, gain: Math.min(GAINS[voice] * accent, 1) };
}

/** One bass hit an octave under the chord root plus the character's interval, or null for a rest. */
function bassNote(char: string, beat: number, floor: number): Note | null {
  const interval = BASS_INTERVALS[char];
  if (interval === undefined) return null;
  return { beat, length: BASS_LENGTH, layer: 'bass', voice: 'bass', pitches: [floor + interval], gain: GAINS.bass };
}

/** One chord stab. */
function stabNote(beat: number, chord: ChordSpec): Note {
  return { beat, length: STAB_LENGTH, layer: 'stabs', voice: 'stab', pitches: chord.tones, gain: GAINS.stab };
}

/** One lead note, with its length converted from steps to beats. */
function leadNote(beat: number, pitch: number, steps: number): Note {
  return {
    beat,
    length: steps * BEATS_PER_STEP,
    layer: 'lead',
    voice: 'lead',
    pitches: [pitch],
    gain: GAINS.lead,
  };
}

/** The tension layer for a bar: a hat on every 16th and one pad note that rises over the rise list. */
function tensionNotes(spec: SongSpec, bar: number): Note[] {
  const start = bar * BEATS_PER_BAR;
  const hats = Array.from(
    { length: STEPS_PER_BAR },
    (_, step): Note => ({
      beat: start + step * BEATS_PER_STEP + swingOffset(step, spec.swing),
      length: HAT_LENGTH,
      layer: 'tension',
      voice: 'hat',
      pitches: [],
      gain: GAINS.tensionHat,
    }),
  );
  const pad = spec.padRise[bar % spec.padRise.length];
  if (pad === undefined) return hats;
  const padNote: Note = {
    beat: start,
    length: BEATS_PER_BAR,
    layer: 'tension',
    voice: 'pad',
    pitches: [pad],
    gain: GAINS.pad,
  };
  return [...hats, padNote];
}
