/**
 * The friends screen as plain state, with no Phaser in it: a short menu (Create room, Join, Back)
 * and, under Join, four cells that spell a room code with the d-pad or the keyboard. The online
 * flow feeds it presses and typing; `scenes/friends.ts` draws it.
 */
import { ROOM_CODE_ALPHABET, ROOM_CODE_LENGTH } from '@arcade/api/protocol';
import {
  type CodeEdit,
  type CodeEntry,
  createCodeEntry,
  editCodeEntry,
  enteredCode,
  moveCodeCursor,
  stepCodeCharacter,
} from '@arcade/online';

/** The menu's options, top to bottom. */
export const FRIENDS_OPTIONS = ['Create room', 'Join', 'Back'] as const;

/** A button press the menu screens understand. */
export type ScreenPress = 'up' | 'down' | 'left' | 'right' | 'fire' | 'dash';

/** The friends screen. */
export interface FriendsScreen extends CodeEntry {
  /** `menu` shows the options; `code` shows the four cells. */
  mode: 'menu' | 'code';
  /** Index into `FRIENDS_OPTIONS`. */
  selected: number;
}

/** What a press asks the online flow to do. */
export type FriendsAction = { kind: 'create' } | { kind: 'join'; code: string } | { kind: 'back' };

/** `index + step` wrapped into `0..length - 1`. */
export function wrapIndex(index: number, step: number, length: number): number {
  return (((index + step) % length) + length) % length;
}

/** The screen as it opens: the menu, with Create room selected and every cell on the alphabet's first character. */
export function createFriendsScreen(): FriendsScreen {
  return {
    mode: 'menu',
    selected: 0,
    ...createCodeEntry(ROOM_CODE_ALPHABET.charAt(0)),
  };
}

/**
 * Applies `press` to `screen` and returns what it asks for, or null when it only moved the cursor.
 * Menu: up and down move and wrap; fire picks (Join opens the cells); dash is Back. Cells: up and
 * down step the cell's character through the alphabet, wrapping; right and fire move to the next
 * cell, and from the last cell join with the code; left and dash move back a cell, and from the
 * first cell return to the menu.
 */
export function pressFriends(screen: FriendsScreen, press: ScreenPress): FriendsAction | null {
  return screen.mode === 'menu' ? pressMenu(screen, press) : pressCells(screen, press);
}

function pressMenu(screen: FriendsScreen, press: ScreenPress): FriendsAction | null {
  switch (press) {
    case 'up':
    case 'down':
      screen.selected = wrapIndex(screen.selected, press === 'up' ? -1 : 1, FRIENDS_OPTIONS.length);
      return null;
    case 'dash':
      return { kind: 'back' };
    case 'fire':
      return pickOption(screen);
    default:
      return null;
  }
}

function pickOption(screen: FriendsScreen): FriendsAction | null {
  const option = FRIENDS_OPTIONS[screen.selected];
  if (option === 'Create room') return { kind: 'create' };
  if (option === 'Back') return { kind: 'back' };
  // Join opens the cells on the first one, keeping whatever was spelled before.
  screen.mode = 'code';
  screen.cell = 0;
  return null;
}

function pressCells(screen: FriendsScreen, press: ScreenPress): FriendsAction | null {
  switch (press) {
    case 'up':
    case 'down':
      stepCodeCharacter(screen, press === 'up' ? 1 : -1);
      return null;
    case 'right':
    case 'fire':
      if (screen.cell >= ROOM_CODE_LENGTH - 1) {
        const code = enteredCode(screen);
        return code === null ? null : { kind: 'join', code };
      }
      moveCodeCursor(screen, 1);
      return null;
    default:
      if (screen.cell === 0) screen.mode = 'menu';
      else moveCodeCursor(screen, -1);
      return null;
  }
}

/** Applies a typed edit while the code cells are open. */
export function typeFriends(screen: FriendsScreen, edit: CodeEdit): void {
  if (screen.mode === 'code') editCodeEntry(screen, edit);
}
