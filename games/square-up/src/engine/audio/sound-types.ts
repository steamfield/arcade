/**
 * The vocabulary the pure audio data and the WebAudio synth share: the names of the synth's voices.
 * It holds no logic, so the song and effect tables can be read and tested without WebAudio.
 */

/** Every voice the synth can play. Drums are noise or a pitched drop; the rest are oscillators. */
export type Voice = 'kick' | 'snare' | 'hat' | 'bass' | 'stab' | 'lead' | 'pad' | 'blip' | 'zap';
