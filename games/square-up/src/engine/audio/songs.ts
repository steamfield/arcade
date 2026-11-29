/**
 * The game's two music tracks, looked up by the name the settings and the runtime use.
 */
import type { Song } from './song-types.ts';
import { TRACK_A } from './track-a.ts';
import { TRACK_B } from './track-b.ts';

/** The playable tracks. */
export const SONGS: Record<'a' | 'b', Song> = { a: TRACK_A, b: TRACK_B };
