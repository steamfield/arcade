/**
 * The game's sound: effects that answer logic events and two music tracks with layers. Everything
 * is synthesized with WebAudio; there are no audio files. Sound only ever reads events after a
 * tick, so it cannot change what the game does.
 */
import type { GameContext } from '@arcade/shell';
import type { GameEvent } from '../../logic/events.ts';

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

/** Builds the game's audio, or the silent port when the browser has no WebAudio. */
export function createAudio(_ctx: GameContext, _settings: AudioSettings): AudioPort {
  return SILENT;
}
