/**
 * Keeps track of which voices are sounding so the synth never plays more than a fixed number at
 * once. It is bookkeeping only: the synth gives it a way to cut a voice off.
 */

/** A voice the pool tracks. */
export interface PoolVoice {
  /** Context time, in seconds, when the voice has finished on its own. */
  endTime: number;
  /** Cuts the voice off at once. */
  cut(): void;
}

/** The pool of sounding voices. */
export interface VoicePool {
  /** Adds `voice` at context time `now`, cutting the oldest sounding voices if the pool is full. */
  add(voice: PoolVoice, now: number): void;
}

/** A pool that allows `maxVoices` voices to sound together. */
export function createVoicePool(maxVoices: number): VoicePool {
  let voices: PoolVoice[] = [];
  return {
    add(voice, now) {
      voices = voices.filter((existing) => existing.endTime > now);
      while (voices.length >= maxVoices) voices.shift()?.cut();
      voices.push(voice);
    },
  };
}
