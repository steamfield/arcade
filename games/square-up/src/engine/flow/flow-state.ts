/**
 * The solo flow's state: the panel, the match, the run or tutorial in progress and the save as
 * the game knows it. Flow functions change it and queue `FlowEffect`s for what only the runtime
 * can do (write the save, talk to the audio, switch scenes), so the flow itself does no I/O.
 */
import type { EventSink } from '@arcade/core';
import type { GameEvent } from '../../logic/events.ts';
import type { Match } from '../../logic/match.ts';
import { NEW_GAME, type SaveData, type Settings } from '../../logic/save.ts';
import type { Tutorial, TutorialStepId } from '../../logic/tutorial.ts';
import type { Panel } from '../panels.ts';
import { type SeatInfo, SOLO_SEATS } from '../seats.ts';
import type { BoardSetup } from './board-setups.ts';
import type { SoloRun } from './solo-run.ts';

/** Something the flow asks the runtime to do. */
export type FlowEffect =
  | { type: 'save'; data: SaveData }
  | { type: 'track'; track: 'a' | 'b' | null }
  | { type: 'mute'; muted: boolean }
  /** Show `scene`; `restart` rebuilds it even when it is already showing. */
  | { type: 'show'; scene: 'menu' | 'play'; restart: boolean }
  /** Restart whichever scene is showing, so its views are rebuilt. */
  | { type: 'rebuild' }
  | { type: 'restyle'; settings: Settings };

/** Everything the flow reads and changes. */
export interface FlowState {
  /** Where matches emit their events. */
  readonly events: EventSink<GameEvent>;
  /** The launch seed, mixed with `runs` for each run's match seed. */
  readonly seed: number;
  /** The `?setup=` board for new runs, or null. */
  readonly setup: BoardSetup | null;
  /** The save as the game knows it; null until there is anything to write. */
  save: SaveData | null;
  panel: Panel | null;
  match: Match | null;
  /** Who sits at each of `match`'s boards. */
  seats: readonly SeatInfo[];
  run: SoloRun | null;
  tutorial: Tutorial | null;
  /** The tutorial step the panel shows. */
  tutorialShown: TutorialStepId | null;
  /** Runs started this session, so a retry gets a new board. */
  runs: number;
  /** Effects queued since the runtime last took them. */
  effects: FlowEffect[];
}

/** A flow with nothing on screen yet. */
export function createFlowState(
  events: EventSink<GameEvent>,
  seed: number,
  setup: BoardSetup | null,
  save: SaveData | null,
): FlowState {
  return {
    events,
    seed,
    setup,
    save,
    panel: null,
    match: null,
    seats: SOLO_SEATS,
    run: null,
    tutorial: null,
    tutorialShown: null,
    runs: 0,
    effects: [],
  };
}

/** The save, or a first-time player's before anything is saved. */
export function saveDataOf(state: FlowState): SaveData {
  return state.save ?? NEW_GAME;
}

/** The player's settings. */
export function settingsOf(state: FlowState): Settings {
  return saveDataOf(state).settings;
}

/** Makes `data` the save at once and queues its write. */
export function writeSave(state: FlowState, data: SaveData): void {
  state.save = data;
  state.effects.push({ type: 'save', data });
}

/** Makes `settings` the saved settings at once and queues the write. */
export function writeSettings(state: FlowState, settings: Settings): void {
  writeSave(state, { ...saveDataOf(state), settings });
}

/** Drops the match and whatever run or tutorial was using it. */
export function clearPlay(state: FlowState): void {
  state.match = null;
  state.seats = SOLO_SEATS;
  state.run = null;
  state.tutorial = null;
  state.tutorialShown = null;
}
