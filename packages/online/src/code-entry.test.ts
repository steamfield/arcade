import { describe, expect, it } from 'vitest';
import { createCodeEntry, editCodeEntry, enteredCode, moveCodeCursor, stepCodeCharacter } from './index.ts';

describe('room code entry', () => {
  it('opens with empty cells by default and can open with all cells filled', () => {
    expect(createCodeEntry()).toEqual({ cells: ['', '', '', ''], cell: 0 });
    expect(createCodeEntry('B')).toEqual({ cells: ['B', 'B', 'B', 'B'], cell: 0 });
    expect(enteredCode(createCodeEntry('B'))).toBe('BBBB');
  });

  it('steps up to the first letter from empty and wraps in both directions', () => {
    const entry = createCodeEntry();
    stepCodeCharacter(entry, 1);
    expect(entry).toEqual({ cells: ['A', '', '', ''], cell: 0 });
    stepCodeCharacter(entry, -1);
    expect(entry).toEqual({ cells: ['Z', '', '', ''], cell: 0 });
    stepCodeCharacter(entry, 1);
    expect(entry).toEqual({ cells: ['A', '', '', ''], cell: 0 });
  });

  it('steps down to the last letter from empty', () => {
    const entry = createCodeEntry();
    stepCodeCharacter(entry, -1);
    expect(entry).toEqual({ cells: ['Z', '', '', ''], cell: 0 });
  });

  it('moves the cursor and stops at both ends', () => {
    const entry = createCodeEntry('A');
    moveCodeCursor(entry, -1);
    expect(entry).toEqual({ cells: ['A', 'A', 'A', 'A'], cell: 0 });
    for (let i = 0; i < 4; i++) moveCodeCursor(entry, 1);
    expect(entry).toEqual({ cells: ['A', 'A', 'A', 'A'], cell: 3 });
    moveCodeCursor(entry, -1);
    expect(entry).toEqual({ cells: ['A', 'A', 'A', 'A'], cell: 2 });
  });

  it('uppercases typed letters, skipping I, O, digits and spaces', () => {
    const entry = createCodeEntry();
    editCodeEntry(entry, { text: ' aI2bO c' });
    expect(entry).toEqual({ cells: ['A', 'B', 'C', ''], cell: 3 });
    editCodeEntry(entry, { text: 'de' });
    expect(entry).toEqual({ cells: ['A', 'B', 'C', 'E'], cell: 3 });
    expect(enteredCode(entry)).toBe('ABCE');
  });

  it('treats a URL without a valid room code as typed letters', () => {
    const entry = createCodeEntry();
    editCodeEntry(entry, { text: 'https://x.example/?room=AIOD' });
    expect(entry).toEqual({ cells: ['H', 'T', 'T', 'D'], cell: 3 });
  });

  it('replaces every cell from a valid pasted link', () => {
    const entry = createCodeEntry('A');
    moveCodeCursor(entry, 1);
    editCodeEntry(entry, { text: ' https://example.com/?seed=9&room=wxyz ' });
    expect(entry).toEqual({ cells: ['W', 'X', 'Y', 'Z'], cell: 3 });
    expect(enteredCode(entry)).toBe('WXYZ');
  });

  it('clears the last letter in place so typing corrects a full code', () => {
    const entry = createCodeEntry();
    editCodeEntry(entry, { text: 'ABCD' });
    editCodeEntry(entry, { backspace: true });
    expect(entry).toEqual({ cells: ['A', 'B', 'C', ''], cell: 3 });
    expect(enteredCode(entry)).toBeNull();
    editCodeEntry(entry, { text: 'E' });
    expect(enteredCode(entry)).toBe('ABCE');
  });

  it('moves back and clears from an empty cell, stopping at the first empty cell', () => {
    const entry = createCodeEntry();
    editCodeEntry(entry, { text: 'AB' });
    editCodeEntry(entry, { backspace: true });
    expect(entry).toEqual({ cells: ['A', '', '', ''], cell: 1 });
    editCodeEntry(entry, { backspace: true });
    expect(entry).toEqual({ cells: ['', '', '', ''], cell: 0 });
    editCodeEntry(entry, { backspace: true });
    expect(entry).toEqual({ cells: ['', '', '', ''], cell: 0 });
  });

  it('returns null if any cell is empty or invalid', () => {
    const entry = createCodeEntry();
    editCodeEntry(entry, { text: 'ABC' });
    expect(enteredCode(entry)).toBeNull();
    expect(enteredCode(createCodeEntry('I'))).toBeNull();
  });
});
