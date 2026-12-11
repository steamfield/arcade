import { isRoomCode, ROOM_CODE_ALPHABET, ROOM_CODE_LENGTH } from '@arcade/api/protocol';
import { pastedRoomCode } from './room-link.ts';

/** One character per cell, or an empty string for a cell the player has yet to fill. */
export interface CodeEntry {
  cells: string[];
  cell: number;
}

/** A typed character or paste, or a Backspace. */
export type CodeEdit = { text: string } | { backspace: true };

export function createCodeEntry(fill = ''): CodeEntry {
  return { cells: Array.from({ length: ROOM_CODE_LENGTH }, () => fill), cell: 0 };
}

/** Steps the current cell through the alphabet. Empty cells start at the end in the direction of the step. */
export function stepCodeCharacter(entry: CodeEntry, step: -1 | 1): void {
  const length = ROOM_CODE_ALPHABET.length;
  const value = entry.cells[entry.cell];
  const current = value ? ROOM_CODE_ALPHABET.indexOf(value) : -1;
  const next = current < 0 ? (step === 1 ? 0 : length - 1) : (current + step + length) % length;
  entry.cells[entry.cell] = ROOM_CODE_ALPHABET.charAt(next);
}

/** Moves one cell, stopping at either end. */
export function moveCodeCursor(entry: CodeEntry, step: -1 | 1): void {
  entry.cell = Math.max(0, Math.min(entry.cell + step, ROOM_CODE_LENGTH - 1));
}

/** Fills cells from a link or typed letters, or clears the current or previous cell with Backspace. */
export function editCodeEntry(entry: CodeEntry, edit: CodeEdit): void {
  if ('backspace' in edit) {
    if (entry.cells[entry.cell] === '') moveCodeCursor(entry, -1);
    entry.cells[entry.cell] = '';
    return;
  }
  const linked = pastedRoomCode(edit.text);
  if (linked) {
    entry.cells = [...linked];
    entry.cell = ROOM_CODE_LENGTH - 1;
    return;
  }
  for (const char of edit.text.toUpperCase()) {
    if (!ROOM_CODE_ALPHABET.includes(char)) continue;
    entry.cells[entry.cell] = char;
    moveCodeCursor(entry, 1);
  }
}

/** Returns the code once every cell contains one valid letter. */
export function enteredCode(entry: CodeEntry): string | null {
  if (entry.cells.length !== ROOM_CODE_LENGTH || entry.cells.some((cell) => cell.length !== 1)) return null;
  const code = entry.cells.join('');
  return isRoomCode(code) ? code : null;
}
