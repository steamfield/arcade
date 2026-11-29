/**
 * The game's sound: effects that answer logic events and two music tracks with layers. Everything
 * is synthesized with WebAudio; there are no audio files. Sound only ever reads events after a
 * tick, so it cannot change what the game does.
 */
import type { GameContext } from '@arcade/shell';
import type { GameEvent } from '../../logic/events.ts';
import { createMusicPlayer } from './music-player.ts';
import { sfxFor } from './sfx.ts';
import { createSfxGate } from './sfx-gate.ts';
import { notesForSound } from './sfx-notes.ts';
import { SONGS } from './songs.ts';
import { createSynth, type Synth } from './synth.ts';

/** The player's sound choices. */
export interface AudioSettings {
  /** The music track, or `off`. */
  track: 'a' | 'b' | 'off';
  /** Sound effects on. */
  sound: boolean;
}

/** What the runtime asks of the audio. */
export interface AudioPort {
  /** Plays the sounds for the events drained since the last tick. */
  onEvents(events: readonly GameEvent[]): void;
  /** Starts a track from its beginning, or stops music with null. */
  setTrack(track: 'a' | 'b' | null): void;
  /** `chain` is the current chain step (0 when none); `danger` is 0 to 1 as the stack nears the top. */
  setIntensity(chain: number, danger: number): void;
  setMuted(muted: boolean): void;
  /** Stops everything and closes the audio context. */
  dispose(): void;
}

/** An audio port that makes no sound. */
export const SILENT: AudioPort = {
  onEvents() {},
  setTrack() {},
  setIntensity() {},
  setMuted() {},
  dispose() {},
};

/** Milliseconds between music scheduling passes; the lookahead is longer than this. */
const SCHEDULER_INTERVAL_MS = 25;

/**
 * Builds the game's audio on its own AudioContext, registered with the shell so it is resumed
 * after a gesture or an interruption. Music starts only when `setTrack` is called, and
 * `settings.sound` is read on every event. When WebAudio is missing or the context cannot be
 * built, the failure goes to `ctx.reportError` once (not fatal) and the silent port comes back.
 */
export function createAudio(ctx: GameContext, settings: AudioSettings): AudioPort {
  const reportError = (error: unknown) => ctx.reportError('audio', error, { fatal: false });
  const opened = openSynth();
  if (!opened.ok) {
    reportError(opened.error);
    return SILENT;
  }
  const { context, synth } = opened;
  ctx.registerAudioContext(context);
  const stopUnlocking = unlockOnGesture(context, reportError);
  const music = createMusicPlayer(synth);
  const gate = createSfxGate();
  const scheduler = window.setInterval(() => music.update(), SCHEDULER_INTERVAL_MS);

  return {
    onEvents(events) {
      if (!settings.sound) return;
      for (const event of events) playEffect(synth, gate.allow(event.type, synth.now()), event);
    },
    setTrack(track) {
      music.play(track ? SONGS[track] : null);
    },
    setIntensity: (chain, danger) => music.setIntensity(chain, danger),
    setMuted: (muted) => synth.setMuted(muted),
    dispose() {
      window.clearInterval(scheduler);
      stopUnlocking();
      context.close().catch(reportError);
    },
  };
}

/** Plays the sound for `event` when the repeat gate let it through. */
function playEffect(synth: Synth, allowed: boolean, event: GameEvent): void {
  if (!allowed) return;
  const spec = sfxFor(event);
  if (!spec) return;
  const at = synth.now();
  for (const note of notesForSound(spec, at)) synth.play(note, 'sfx');
  if (spec.duckMusic) synth.duckMusic(at, spec.duckMusic);
}

type OpenedSynth = { ok: true; context: AudioContext; synth: Synth } | { ok: false; error: Error };

/** A new context with its synth, or the reason there is none. */
function openSynth(): OpenedSynth {
  if (typeof AudioContext === 'undefined') return { ok: false, error: new Error('Audio is off: no WebAudio here') };
  let context: AudioContext | null = null;
  try {
    context = new AudioContext();
    return { ok: true, context, synth: createSynth(context, false) };
  } catch (cause) {
    context?.close().catch(() => {});
    return { ok: false, error: new Error('Audio is off: the AudioContext could not be set up', { cause }) };
  }
}

/**
 * Resumes `context` on the next key press or pointer press until it is running, then stops
 * listening. Returns the function that removes the listeners.
 */
function unlockOnGesture(context: AudioContext, reportError: (error: unknown) => void): () => void {
  const stop = () => {
    window.removeEventListener('keydown', unlock);
    window.removeEventListener('pointerdown', unlock);
  };
  function unlock() {
    if (context.state === 'running') {
      stop();
      return;
    }
    context.resume().then(() => {
      if (context.state === 'running') stop();
    }, reportError);
  }
  if (context.state === 'running') return stop;
  window.addEventListener('keydown', unlock);
  window.addEventListener('pointerdown', unlock);
  return stop;
}
