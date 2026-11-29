import { describe, expect, it } from 'vitest';
import { sfxFor } from './sfx.ts';
import { notesForSound } from './sfx-notes.ts';

describe('notesForSound', () => {
  it('sounds a line-clear stab as one chord at the start time', () => {
    const spec = sfxFor({ type: 'line.cleared', seat: 0, colour: 'p', cells: [], chain: 1 });
    const notes = notesForSound(spec!, 2);
    expect(notes).toHaveLength(1);
    expect(notes[0]).toMatchObject({ voice: 'stab', at: 2, pitches: [60, 64, 67] });
  });

  it('spreads a chain arpeggio across its duration, rising', () => {
    const spec = sfxFor({ type: 'chain.step', seat: 0, chain: 2 });
    const notes = notesForSound(spec!, 1);
    const starts = notes.map((n) => n.at);
    const pitches = notes.map((n) => n.pitches[0] ?? 0);
    expect(starts).toEqual([...starts].sort((a, b) => a - b));
    expect(pitches).toEqual([...pitches].sort((a, b) => a - b));
    expect(starts[0]).toBe(1);
    expect(starts.at(-1)).toBeLessThan(1 + (spec?.duration ?? 0));
  });

  it('plays a single-pitch effect as one note', () => {
    const spec = sfxFor({ type: 'piece.moved', seat: 0, dx: 1 });
    expect(notesForSound(spec!, 0)).toHaveLength(1);
  });
});
