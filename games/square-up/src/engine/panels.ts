/**
 * The data for every menu and overlay: a title, some stats, a list of items and a cursor. Panels
 * are plain objects built fresh each time; the runtime decides what an item does and a scene draws
 * it. Nothing here touches Phaser or the runtime.
 */
import type { RunResult } from '../logic/best.ts';
import { DIFFICULTIES, type DifficultyId } from '../logic/difficulty.ts';
import type { Best, SaveData, Settings } from '../logic/save.ts';
import type { TutorialStep } from '../logic/tutorial.ts';
import type { VersusKind } from './flow/versus-setup.ts';

/** Which panel this is; a scene picks its layout from it. */
export type PanelId =
  | 'title'
  | 'difficulty'
  | 'settings'
  | 'pause'
  | 'levelClear'
  | 'gameOver'
  | 'tutorial'
  | 'versusSetup'
  | 'gameResult'
  | 'matchOver'
  | 'online'
  | 'join'
  | 'room';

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
  /** Index of the selected item, or -1 when the code tiles have focus. */
  cursor: number;
  /** Room-code letters, with empty cells for unfilled tiles and null selection for read-only codes. */
  codeTiles?: { cells: readonly string[]; selected: number | null };
  /** A short stamp on the sticker's corner, such as "new best". */
  note?: string;
  /** A plain sentence over the items, such as why online play ended or that a link was copied. */
  message?: string;
  /** Content changes (a ping, a ready mark) redraw in place, without the drop-in a new panel gets. */
  steady?: boolean;
}

/** What activating an item asks the runtime to do. */
export type PanelAction =
  | { type: 'open'; panel: 'title' | 'difficulty' | 'settings' }
  | { type: 'play'; difficulty: DifficultyId }
  | { type: 'tutorial' }
  /** Ends the tutorial early, from its strip's skip. */
  | { type: 'skipTutorial' }
  | { type: 'settings'; settings: Settings }
  | { type: 'resume' }
  | { type: 'next' }
  | { type: 'retry' }
  | { type: 'quit' }
  /** Opens the versus setup panel for that kind of versus. */
  | { type: 'versus'; kind: VersusKind }
  | { type: 'startVersus' }
  | { type: 'nextGame' }
  | { type: 'rematch' }
  /** Back to the setup panel of the versus that just ended. */
  | { type: 'changeSetup' }
  | { type: 'online' }
  | { type: 'none' };

const TICKS_PER_SECOND = 60;
const SECONDS_PER_MINUTE = 60;

const NUMBER_FORMAT = new Intl.NumberFormat('en-US');

const TRACK_CYCLE: readonly Settings['track'][] = ['a', 'b', 'off'];
const PACE_CYCLE: readonly Settings['pace'][] = ['classic', 'modern'];

type ToggleKey = 'ghost' | 'sound' | 'reducedMotion' | 'highContrast';
const TOGGLE_KEYS: readonly string[] = ['ghost', 'sound', 'reducedMotion', 'highContrast'] satisfies ToggleKey[];

/** A score with thousands separators. */
function formatScore(score: number): string {
  return NUMBER_FORMAT.format(score);
}

/** Game ticks as m:ss. */
function formatTime(ticks: number): string {
  const totalSeconds = Math.floor(ticks / TICKS_PER_SECOND);
  const seconds = totalSeconds % SECONDS_PER_MINUTE;
  return `${Math.floor(totalSeconds / SECONDS_PER_MINUTE)}:${String(seconds).padStart(2, '0')}`;
}

function onOff(value: boolean): string {
  return value ? 'on' : 'off';
}

function trackLabel(track: Settings['track']): string {
  return track === 'off' ? 'off' : `track ${track}`;
}

function runStats(result: RunResult): PanelStat[] {
  return [
    { label: 'triangles', value: String(result.triangles) },
    { label: 'best chain', value: `x${result.bestChain}` },
    { label: 'time', value: formatTime(result.ticks) },
  ];
}

/** The title menu: solo, versus cpu, versus online, versus, settings. Versus is left out on a touch device. */
export function titlePanel(touch: boolean): Panel {
  const items: PanelItem[] = [
    { id: 'solo', label: 'solo' },
    { id: 'versusCpu', label: 'versus cpu' },
    { id: 'versusOnline', label: 'versus online' },
  ];
  if (!touch) items.push({ id: 'versusLocal', label: 'versus' });
  items.push({ id: 'settings', label: 'settings' });
  return { id: 'title', title: 'square up', stats: [], items, cursor: 0 };
}

/** Six difficulties, each with its level and speed and the saved best; the cursor starts on the saved pick. */
export function difficultyPanel(save: SaveData): Panel {
  const items = DIFFICULTIES.map((rung): PanelItem => {
    const best = save.solo.best[rung.id];
    const item: PanelItem = { id: rung.id, label: rung.id, value: `level ${rung.level}, ${rung.speed}` };
    if (best) item.hint = `best ${formatScore(best.score)}`;
    return item;
  });
  const cursor = Math.max(
    0,
    items.findIndex((item) => item.id === save.settings.difficulty),
  );
  return { id: 'difficulty', title: 'pick a level', stats: [], items, cursor };
}

/** Pace, ghost, music, sound, reduced motion, high contrast, show tutorial, back. */
export function settingsPanel(settings: Settings): Panel {
  return {
    id: 'settings',
    title: 'settings',
    stats: [],
    items: [
      { id: 'pace', label: 'pace', value: settings.pace },
      { id: 'ghost', label: 'ghost', value: onOff(settings.ghost) },
      { id: 'track', label: 'music', value: trackLabel(settings.track) },
      { id: 'sound', label: 'sound', value: onOff(settings.sound) },
      { id: 'reducedMotion', label: 'reduced motion', value: onOff(settings.reducedMotion) },
      { id: 'highContrast', label: 'high contrast', value: onOff(settings.highContrast) },
      { id: 'tutorial', label: 'show tutorial' },
      { id: 'back', label: 'back' },
    ],
    cursor: 0,
  };
}

/** Resume, retry, quit. */
export function pausePanel(): Panel {
  return {
    id: 'pause',
    title: 'paused',
    stats: [],
    items: [
      { id: 'resume', label: 'resume' },
      { id: 'retry', label: 'retry' },
      { id: 'quit', label: 'quit' },
    ],
    cursor: 0,
  };
}

/** The level's stats, then next level. */
export function levelClearPanel(result: RunResult): Panel {
  return {
    id: 'levelClear',
    title: `level ${result.level} clear`,
    stats: runStats(result),
    items: [{ id: 'next', label: 'next level' }],
    cursor: 0,
  };
}

/**
 * The run's stats, then retry, change difficulty, title. A run that is not a new best also shows
 * the saved best score, so the player sees what they were chasing.
 */
export function gameOverPanel(result: RunResult, best: Best | null, isBest: boolean): Panel {
  const stats: PanelStat[] = [
    { label: 'score', value: formatScore(result.score) },
    { label: 'level', value: String(result.level) },
    { label: 'best chain', value: `x${result.bestChain}` },
    { label: 'time', value: formatTime(result.ticks) },
  ];
  if (best && !isBest) stats.push({ label: 'best', value: formatScore(best.score) });
  const panel: Panel = {
    id: 'gameOver',
    title: 'game over',
    stats,
    items: [
      { id: 'retry', label: 'retry' },
      { id: 'difficulty', label: 'change difficulty' },
      { id: 'title', label: 'title' },
    ],
    cursor: 0,
  };
  if (isBest) panel.note = 'new best';
  return panel;
}

/** The tutorial step's prompt as the title, with one item: skip. */
export function tutorialPanel(step: TutorialStep): Panel {
  return { id: 'tutorial', title: step.prompt, stats: [], items: [{ id: 'skip', label: 'skip' }], cursor: 0 };
}

/** The panel with its cursor moved one item, wrapping at either end. */
export function moveCursor(panel: Panel, delta: -1 | 1): Panel {
  const count = panel.items.length;
  return { ...panel, cursor: (panel.cursor + delta + count) % count };
}

/** The next value in a cycle, one step in `direction`, wrapping. */
function stepThrough<T>(cycle: readonly T[], current: T, direction: -1 | 1): T {
  const index = cycle.indexOf(current);
  return cycle[(index + direction + cycle.length) % cycle.length] as T;
}

/** The settings with the row `id` advanced, or null when that row has no value to change. */
function advanceSetting(settings: Settings, id: string, direction: -1 | 1): Settings | null {
  if (id === 'pace') return { ...settings, pace: stepThrough(PACE_CYCLE, settings.pace, direction) };
  if (id === 'track') return { ...settings, track: stepThrough(TRACK_CYCLE, settings.track, direction) };
  if (TOGGLE_KEYS.includes(id)) {
    const key = id as ToggleKey;
    return { ...settings, [key]: !settings[key] };
  }
  return null;
}

/** What confirming a row does, for rows that are not settings values. */
function confirmAction(itemId: string): PanelAction {
  switch (itemId) {
    case 'solo':
    case 'difficulty':
      return { type: 'open', panel: 'difficulty' };
    case 'settings':
      return { type: 'open', panel: 'settings' };
    case 'back':
    case 'title':
      return { type: 'open', panel: 'title' };
    case 'tutorial':
    case 'resume':
    case 'retry':
    case 'quit':
    case 'next':
    case 'nextGame':
    case 'rematch':
      return { type: itemId };
    case 'versusCpu':
      return { type: 'versus', kind: 'cpu' };
    case 'versusLocal':
      return { type: 'versus', kind: 'local' };
    case 'versusOnline':
      return { type: 'online' };
    case 'start':
      return { type: 'startVersus' };
    case 'setup':
      return { type: 'changeSetup' };
    case 'skip':
      return { type: 'skipTutorial' };
    default: {
      const rung = DIFFICULTIES.find((candidate) => candidate.id === itemId);
      return rung ? { type: 'play', difficulty: rung.id } : { type: 'none' };
    }
  }
}

/**
 * What the selected item does. `direction` 0 is confirm; -1 and 1 cycle a settings value and do
 * nothing on other items.
 */
export function activate(panel: Panel, settings: Settings, direction: -1 | 0 | 1): PanelAction {
  const item = panel.items[panel.cursor];
  if (!item) return { type: 'none' };
  if (panel.id === 'settings' && item.value !== undefined) {
    const changed = advanceSetting(settings, item.id, direction === 0 ? 1 : direction);
    return changed ? { type: 'settings', settings: changed } : { type: 'none' };
  }
  if (direction !== 0) return { type: 'none' };
  return confirmAction(item.id);
}
