/**
 * The data for every menu and overlay: a title, some stats, a list of items and a cursor. Panels
 * are plain objects built fresh each time; the runtime decides what an item does and a scene draws
 * it. Nothing here touches Phaser or the runtime.
 */
import type { RunResult } from '../logic/best.ts';
import type { DifficultyId } from '../logic/difficulty.ts';
import type { Best, SaveData, Settings } from '../logic/save.ts';
import type { TutorialStep } from '../logic/tutorial.ts';

/** Which panel this is; a scene picks its layout from it. */
export type PanelId = 'title' | 'difficulty' | 'settings' | 'pause' | 'levelClear' | 'gameOver' | 'tutorial';

/** One selectable row. */
export interface PanelItem {
  id: string;
  /** Lower-case label. */
  label: string;
  /** The current value of a setting, or a difficulty's level and speed. */
  value?: string;
  /** A second, quieter line, such as a saved best. */
  hint?: string;
}

/** A number with its label, as on the HUD. */
export interface PanelStat {
  label: string;
  value: string;
}

/** A menu or an overlay. */
export interface Panel {
  id: PanelId;
  title: string;
  stats: PanelStat[];
  items: PanelItem[];
  /** Index of the selected item. */
  cursor: number;
  /** A short line under the title, such as "new best". */
  note?: string;
}

/** What activating an item asks the runtime to do. */
export type PanelAction =
  | { type: 'open'; panel: 'title' | 'difficulty' | 'settings' }
  | { type: 'play'; difficulty: DifficultyId }
  | { type: 'tutorial' }
  | { type: 'settings'; settings: Settings }
  | { type: 'resume' }
  | { type: 'next' }
  | { type: 'retry' }
  | { type: 'quit' }
  | { type: 'none' };

/** The title menu: solo, settings. */
export function titlePanel(): Panel {
  throw new Error('titlePanel: not implemented');
}

/** Six difficulties, each with its level and speed and the saved best; the cursor starts on the saved pick. */
export function difficultyPanel(_save: SaveData): Panel {
  throw new Error('difficultyPanel: not implemented');
}

/** Pace, ghost, music, sound, reduced motion, high contrast, show tutorial, back. */
export function settingsPanel(_settings: Settings): Panel {
  throw new Error('settingsPanel: not implemented');
}

/** Resume, retry, quit. */
export function pausePanel(): Panel {
  throw new Error('pausePanel: not implemented');
}

/** The level's stats, then next level. */
export function levelClearPanel(_result: RunResult): Panel {
  throw new Error('levelClearPanel: not implemented');
}

/** The run's stats and the saved best, then retry, change difficulty, title. */
export function gameOverPanel(_result: RunResult, _best: Best | null, _isBest: boolean): Panel {
  throw new Error('gameOverPanel: not implemented');
}

/** The tutorial step's prompt as the title, with one item: skip. */
export function tutorialPanel(_step: TutorialStep): Panel {
  throw new Error('tutorialPanel: not implemented');
}

/** The panel with its cursor moved one item, wrapping at either end. */
export function moveCursor(_panel: Panel, _delta: -1 | 1): Panel {
  throw new Error('moveCursor: not implemented');
}

/**
 * What the selected item does. `direction` 0 is confirm; -1 and 1 cycle a settings value and do
 * nothing on other items.
 */
export function activate(_panel: Panel, _settings: Settings, _direction: -1 | 0 | 1): PanelAction {
  throw new Error('activate: not implemented');
}
