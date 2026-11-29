/**
 * Reads a looping song: which notes start inside a window of beats. It works in beats, never in
 * seconds, so the same window gives the same notes whatever the tempo or frame rate.
 */
import type { Layer, Note, Song } from './song-types.ts';

/**
 * The notes of `song` that start in the half-open window `[fromBeat, toBeat)`, counted from the
 * first loop's start, restricted to `layers`. The song repeats forever. Returned notes carry their
 * absolute beat, so adjacent windows never return a note twice or skip one.
 */
export function notesBetween(song: Song, fromBeat: number, toBeat: number, layers: readonly Layer[]): Note[] {
  const loopBeats = song.bars * song.beatsPerBar;
  const found: Note[] = [];
  for (let loop = Math.floor(fromBeat / loopBeats); loop * loopBeats < toBeat; loop++) {
    const offset = loop * loopBeats;
    for (const note of song.notes) {
      const beat = offset + note.beat;
      if (beat >= fromBeat && beat < toBeat && layers.includes(note.layer)) found.push({ ...note, beat });
    }
  }
  return found;
}
