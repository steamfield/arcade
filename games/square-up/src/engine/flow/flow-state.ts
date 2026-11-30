/**
 * The flow's state: the panel, the match, the solo run, versus run or tutorial in progress, the
 * session's versus picks and the save as the game knows it. Flow functions change it and queue
 * `FlowEffect`s for what only the runtime can do (write the save, talk to the audio, switch
 * scenes), so the flow itself does no I/O.
 */
import type { EventSink } from '@arcade/core';
import type { GameEvent } from '../../logic/events.ts';
import type { Match } from '../../logic/match.ts';
import { NEW_GAME, type SaveData, type Settings } from '../../logic/save.ts';
import type { Tutorial, TutorialStepId } from '../../logic/tutorial.ts';
import type { OnlinePorts } from '../online/ports.ts';
import type { Panel } from '../panels.ts';
import { type SeatInfo, SOLO_SEATS } from '../seats.ts';
import type { BoardSetup } from './board-setups.ts';
import type { OnlineState } from './online-state.ts';
import type { SoloRun } from './solo-run.ts';
import { trackFor } from './sound-policy.ts';
import type { VersusRun } from './versus-run.ts';
import type { VersusPicks } from './versus-setup.ts';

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
  /** True on a touch device, where versus on one keyboard is left off the title. */
  readonly touch: boolean;
  /** The page's room service, clipboard and seeds. */
  readonly ports: OnlinePorts;
  /** Reports a problem worth a warning, such as a message the online client dropped. */
  readonly warn: (message: string) => void;
  /** Versus online from its first panel to leaving the room; null outside it. */
  online: OnlineState | null;
  /** The save as the game knows it; null until there is anything to write. */
  save: SaveData | null;
  panel: Panel | null;
  /** Ticks left before a just-opened results panel takes input; 0 when it takes input now. */
  panelHold: number;
  match: Match | null;
  /** Who sits at each of `match`'s boards. */
  seats: readonly SeatInfo[];
  run: SoloRun | null;
  versus: VersusRun | null;
  /** The versus setup as last picked this session; null until a setup panel first opens. */
  picks: VersusPicks | null;
  tutorial: Tutorial | null;
  /** The tutorial step the panel shows. */
  tutorialShown: TutorialStepId | null;
  /** Runs started this session, so a retry gets a new board. */
  runs: number;
  /** Effects queued since the runtime last took them. */
  effects: FlowEffect[];
}

/** What a flow starts from. */
export interface FlowOptions {
  events: EventSink<GameEvent>;
  seed: number;
  setup: BoardSetup | null;
  save: SaveData | null;
  touch: boolean;
  ports: OnlinePorts;
  warn(message: string): void;
}

/** A flow with nothing on screen yet. */
export function createFlowState({ events, seed, setup, save, touch, ports, warn }: FlowOptions): FlowState {
  return {
    events,
    seed,
    setup,
    touch,
    ports,
    warn,
    online: null,
    save,
    panel: null,
    panelHold: 0,
    match: null,
    seats: SOLO_SEATS,
    run: null,
    versus: null,
    picks: null,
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

/** Drops the match and whatever run, versus or tutorial was using it. */
export function clearPlay(state: FlowState): void {
  state.match = null;
  state.seats = SOLO_SEATS;
  state.panelHold = 0;
  state.run = null;
  state.versus = null;
  state.tutorial = null;
  state.tutorialShown = null;
}

/**
 * Drops any match and queues the menu scene with the music stopped. The caller sets the panel.
 * `restart` rebuilds the scene even when it already shows, as a capture stage's fresh build needs.
 */
export function showMenuScene(state: FlowState, restart = false): void {
  clearPlay(state);
  state.effects.push({ type: 'track', track: null }, { type: 'show', scene: 'menu', restart });
}

/**
 * Drops any match and queues the play scene, rebuilt from the start, with the player's track. The
 * caller then puts the new match (and its run, versus or tutorial) in place.
 */
export function showPlayScene(state: FlowState): void {
  clearPlay(state);
  state.effects.push(
    { type: 'track', track: trackFor(settingsOf(state)) },
    { type: 'show', scene: 'play', restart: true },
  );
}
