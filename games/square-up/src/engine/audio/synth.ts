/**
 * The WebAudio voices: kick, snare, hat, bass, chord stab, lead, pad, blip and zap, each one
 * short-lived oscillator or noise source behind its own envelope, scheduled on the audio clock.
 * It knows nothing of songs or game events. At most `MAX_VOICES` sound at once; the oldest is cut.
 */
import { createRng } from '@arcade/core';
import type { Voice } from './sound-types.ts';
import { createVoicePool } from './voice-pool.ts';

/** One note for the synth. Times are context seconds, pitches MIDI numbers. */
export interface VoiceNote {
  voice: Voice;
  at: number;
  duration: number;
  /** Peak gain, 0 to 1. */
  gain: number;
  /** Pitches sounded together; ignored by the noise voices. */
  pitches: readonly number[];
}

/** Which bus a note goes through. */
export type Bus = 'music' | 'sfx';

/** The synthesizer on one AudioContext. */
export interface Synth {
  /** The context's clock, in seconds. */
  now(): number;
  /** Schedules `note` on `bus`. @throws {Error} When WebAudio refuses to create or schedule a node. */
  play(note: VoiceNote, bus: Bus): void;
  /** Dips the music at `at` and brings it back `seconds` later. */
  duckMusic(at: number, seconds: number): void;
  setMuted(muted: boolean): void;
}

interface ToneDef {
  kind: 'tone';
  wave: OscillatorType;
  /** Low-pass cutoff in Hz, or 0 for none. */
  cutoff: number;
  attack: number;
  /** The note starts this many times above its pitch and glides down to it. */
  glideFrom: number;
  /** Seconds the glide takes. */
  glideTime: number;
}

interface NoiseDef {
  kind: 'noise';
  filter: BiquadFilterType;
  frequency: number;
}

const VOICES: Record<Voice, ToneDef | NoiseDef> = {
  kick: { kind: 'tone', wave: 'sine', cutoff: 0, attack: 0.002, glideFrom: 4, glideTime: 0.04 },
  snare: { kind: 'noise', filter: 'bandpass', frequency: 1900 },
  hat: { kind: 'noise', filter: 'highpass', frequency: 7000 },
  bass: { kind: 'tone', wave: 'sawtooth', cutoff: 600, attack: 0.005, glideFrom: 1, glideTime: 0 },
  stab: { kind: 'tone', wave: 'sawtooth', cutoff: 2400, attack: 0.004, glideFrom: 1, glideTime: 0 },
  lead: { kind: 'tone', wave: 'square', cutoff: 3200, attack: 0.008, glideFrom: 1, glideTime: 0 },
  pad: { kind: 'tone', wave: 'triangle', cutoff: 1200, attack: 0.4, glideFrom: 1, glideTime: 0 },
  blip: { kind: 'tone', wave: 'square', cutoff: 4000, attack: 0.002, glideFrom: 1, glideTime: 0 },
  zap: { kind: 'tone', wave: 'sawtooth', cutoff: 5000, attack: 0.002, glideFrom: 6, glideTime: 0.15 },
};

const MAX_VOICES = 8;
const MASTER_LEVEL = 0.6;
const MUSIC_LEVEL = 0.5;
const SFX_LEVEL = 0.9;
const DUCK_LEVEL = 0.25;
const DUCK_DOWN_SECONDS = 0.01;
const DUCK_UP_SECONDS = 0.06;
const MUTE_FADE_SECONDS = 0.02;
const RELEASE_SECONDS = 0.03;
const SILENT_GAIN = 0.0001;
const CUT_FADE_SECONDS = 0.01;
const NOISE_SEED = 0x6e6f6973;
const A4_MIDI = 69;
const A4_HZ = 440;
const SEMITONES_PER_OCTAVE = 12;

/** Converts a MIDI note number to Hz. */
export function midiToHz(note: number): number {
  return A4_HZ * 2 ** ((note - A4_MIDI) / SEMITONES_PER_OCTAVE);
}

/**
 * Builds the synth on `context`: master, music and effects buses and a looping noise buffer.
 *
 * @throws {Error} When WebAudio refuses to create the buses or the buffer.
 */
export function createSynth(context: AudioContext, muted: boolean): Synth {
  const master = context.createGain();
  master.gain.value = muted ? 0 : MASTER_LEVEL;
  master.connect(context.destination);
  const buses = { music: busInto(context, master, MUSIC_LEVEL), sfx: busInto(context, master, SFX_LEVEL) };
  const noiseBuffer = whiteNoise(context);
  const pool = createVoicePool(MAX_VOICES);

  return {
    now: () => context.currentTime,
    play(note, bus) {
      const def = VOICES[note.voice];
      const envelope = context.createGain();
      envelope.connect(buses[bus]);
      const sources =
        def.kind === 'noise'
          ? [noiseSource(context, noiseBuffer, def, envelope, note)]
          : tonePitches(note).map((pitch) => toneSource(context, def, envelope, note, pitch));
      const endTime = shapeEnvelope(envelope.gain, def.kind === 'tone' ? def.attack : 0.001, note);
      for (const source of sources) {
        source.start(note.at);
        source.stop(endTime);
      }
      sources[0]?.addEventListener('ended', () => envelope.disconnect());
      pool.add({ endTime, cut: () => cutVoice(context, envelope, sources) }, context.currentTime);
    },
    duckMusic(at, seconds) {
      const gain = buses.music.gain;
      gain.cancelScheduledValues(at);
      gain.setTargetAtTime(MUSIC_LEVEL * DUCK_LEVEL, at, DUCK_DOWN_SECONDS);
      gain.setTargetAtTime(MUSIC_LEVEL, at + seconds, DUCK_UP_SECONDS);
    },
    setMuted(isMuted) {
      const now = context.currentTime;
      master.gain.cancelScheduledValues(now);
      master.gain.setValueAtTime(master.gain.value, now);
      master.gain.linearRampToValueAtTime(isMuted ? 0 : MASTER_LEVEL, now + MUTE_FADE_SECONDS);
    },
  };
}

/** The pitches a tone note sounds; a tone note with none (a hat, say) sounds nothing odd: it uses A4. */
function tonePitches(note: VoiceNote): readonly number[] {
  return note.pitches.length > 0 ? note.pitches : [A4_MIDI];
}

/** A gain stage at `level` feeding `destination`. */
function busInto(context: AudioContext, destination: AudioNode, level: number): GainNode {
  const bus = context.createGain();
  bus.gain.value = level;
  bus.connect(destination);
  return bus;
}

/** One oscillator at `pitch`, through the voice's filter, into `envelope`. */
function toneSource(
  context: AudioContext,
  def: ToneDef,
  envelope: GainNode,
  note: VoiceNote,
  pitch: number,
): OscillatorNode {
  const osc = context.createOscillator();
  osc.type = def.wave;
  const hz = midiToHz(pitch);
  osc.frequency.setValueAtTime(hz * def.glideFrom, note.at);
  if (def.glideFrom !== 1) osc.frequency.exponentialRampToValueAtTime(hz, note.at + def.glideTime);
  if (def.cutoff === 0) {
    osc.connect(envelope);
    return osc;
  }
  const filter = context.createBiquadFilter();
  filter.type = 'lowpass';
  filter.frequency.value = def.cutoff;
  osc.connect(filter).connect(envelope);
  return osc;
}

/** A looping noise source through the voice's filter, into `envelope`. */
function noiseSource(
  context: AudioContext,
  buffer: AudioBuffer,
  def: NoiseDef,
  envelope: GainNode,
  note: VoiceNote,
): AudioBufferSourceNode {
  const source = context.createBufferSource();
  source.buffer = buffer;
  source.loop = true;
  const filter = context.createBiquadFilter();
  filter.type = def.filter;
  filter.frequency.setValueAtTime(def.frequency, note.at);
  source.connect(filter).connect(envelope);
  return source;
}

/** Attack to the note's gain, then an exponential decay across its length. Returns the stop time. */
function shapeEnvelope(param: AudioParam, attack: number, note: VoiceNote): number {
  const peakAt = note.at + Math.min(attack, note.duration);
  const end = note.at + note.duration + RELEASE_SECONDS;
  param.setValueAtTime(0, note.at);
  param.linearRampToValueAtTime(note.gain, peakAt);
  param.exponentialRampToValueAtTime(SILENT_GAIN, end);
  return end;
}

/** Fades a voice out and stops its sources, for a voice that lost its place to a newer one. */
function cutVoice(context: AudioContext, envelope: GainNode, sources: readonly AudioScheduledSourceNode[]): void {
  const now = context.currentTime;
  envelope.gain.cancelScheduledValues(now);
  envelope.gain.setTargetAtTime(0, now, CUT_FADE_SECONDS / 3);
  for (const source of sources) source.stop(now + CUT_FADE_SECONDS);
}

/** One second of white noise from a fixed seed, so the hiss is the same every run. */
function whiteNoise(context: AudioContext): AudioBuffer {
  const buffer = context.createBuffer(1, context.sampleRate, context.sampleRate);
  const samples = buffer.getChannelData(0);
  const rng = createRng(NOISE_SEED);
  for (let i = 0; i < samples.length; i++) samples[i] = rng.next() * 2 - 1;
  return buffer;
}
