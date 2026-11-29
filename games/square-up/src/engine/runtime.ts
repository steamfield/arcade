/**
 * The state the scenes share and the only place logic ticks. `Runtime` owns the event log, the
 * fixed step, the current scene, the match and the save, turns input into a seat's intent, and
 * hands each tick's events to the audio. It never imports Phaser: it asks for scene switches
 * through `startScene`, and scenes call `entered` once they are built, so the flow runs in Vitest.
 *
 * Flow today: boot, then straight into a solo match at the saved difficulty. Confirm starts the
 * next level after a clear and a new run after a top-out.
 */
import { createLogger, EventLog, FixedStep, type Logger } from '@arcade/core';
import type { SaveStore } from '@arcade/save';
import type { GameContext } from '@arcade/shell';
import { difficulty } from '../logic/difficulty.ts';
import type { GameEvent } from '../logic/events.ts';
import { cellAt } from '../logic/grid.ts';
import { createMatch, type Match, nextGame, stepMatch } from '../logic/match.ts';
import { NEW_GAME, type SaveData, type Settings } from '../logic/save.ts';
import { mixSeed } from '../logic/seeds.ts';
import { COLS, type Grid, type Intent, ROWS } from '../logic/types.ts';
import type { AudioPort } from './audio/index.ts';
import { type StageName, stagedMatch, stagedPanel, stageFor } from './capture-stages.ts';
import { input } from './input.ts';
import type { Panel } from './panels.ts';

/** Phaser scene keys, one per screen. */
export type SceneKey = 'boot' | 'menu' | 'play';

/** Events the engine adds on top of the logic's. */
export type EngineEvent =
  | { type: 'scene.started'; scene: SceneKey }
  | { type: 'save.written' }
  | { type: 'save.failed'; reason: string };

/** Everything that can appear in the runtime's event log. */
export type RuntimeEvent = GameEvent | EngineEvent;

/** What the runtime needs from the outside: the shell context, saves, sound and a scene switcher. */
export interface RuntimeOptions {
  ctx: GameContext;
  saves: SaveStore<SaveData>;
  /** The loaded save, or null when there is none or it could not be read. */
  save: SaveData | null;
  audio: AudioPort;
  /** Stops the running scenes and starts `scene`. Phaser does the switch; the runtime only asks for it. */
  startScene(scene: SceneKey): void;
  /** The page's query string (`location.search`), read for `?stage=`. Empty when there is none. */
  search?: string;
}

/** The one save slot the game uses. */
export const SAVE_SLOT = 'main';

/** Room in the event log for the busiest stretch between two drains: a long chain on two boards. */
const EVENT_CAPACITY = 4000;

/** The stack height, as a share of the board, at which the music's tension starts to rise. */
const DANGER_FROM = 0.5;

/** Shared engine state. Logic changes only inside the FixedStep callback. */
export class Runtime {
  readonly events = new EventLog<RuntimeEvent>(EVENT_CAPACITY);
  readonly step = new FixedStep(() => this.tick());
  scene: SceneKey = 'boot';
  /** True between asking for a scene and that scene's create(); ticks wait while it is set. */
  loading = true;
  match: Match | null = null;
  save: SaveData | null;
  /** The stage the current match was built from, or null for a real match. A staged match is frozen. */
  stage: StageName | null = null;
  /** The menu on the menu scene, or the overlay on the play scene; null when there is none. */
  panel: Panel | null = null;
  readonly ctx: GameContext;

  private readonly saves: SaveStore<SaveData>;
  private readonly audio: AudioPort;
  private readonly startScene: (scene: SceneKey) => void;
  private readonly search: string;
  private readonly log: Logger;
  /** Solo runs started this session, mixed into the seed so a retry gets a new board. */
  private runs = 0;
  /** Where the audio has read the event log up to. */
  private audioCursor = 0;
  /** Save writes asked for and not yet settled. */
  private writesPending = 0;
  /** Where the write queue ends: each write starts once the one before it has settled. */
  private writeQueue: Promise<void> = Promise.resolve();

  constructor(options: RuntimeOptions) {
    this.ctx = options.ctx;
    this.saves = options.saves;
    this.save = options.save;
    this.audio = options.audio;
    this.startScene = options.startScene;
    this.search = options.search ?? '';
    this.log = createLogger(options.ctx.manifest.id);
  }

  /** The player's settings: the save's, or the defaults before anything is saved. */
  get settings(): Settings {
    return (this.save ?? NEW_GAME).settings;
  }

  /** True while any save write is queued or running. The test harness waits on it through idle(). */
  get saving(): boolean {
    return this.writesPending > 0;
  }

  /** Leaves boot for a solo match. */
  start(): void {
    this.startSolo();
  }

  /** Feeds one game step's wall time to the fixed step. Does nothing in test mode, where the shell calls advance(). */
  frame(deltaMs: number): void {
    if (!this.ctx.params.testMode) this.step.frame(deltaMs / 1000);
  }

  /** Switches scenes. Ticks pause until the new scene calls `entered`. */
  goTo(scene: SceneKey): void {
    this.loading = true;
    this.startScene(scene);
  }

  /** Called from a scene's create() once it is ready to show. */
  entered(scene: SceneKey): void {
    this.scene = scene;
    this.loading = false;
    this.events.emit({ type: 'scene.started', scene });
  }

  /** Builds a solo match at the saved difficulty and pace (or the `?stage=` one) and starts the play scene. */
  startSolo(): void {
    this.stage = stageFor(this.ctx.params, this.search, this.log);
    this.match = this.stage
      ? stagedMatch(this.stage, this.events)
      : createMatch(
          {
            mode: 'solo',
            seed: mixSeed(this.ctx.params.seed, this.runs++),
            pace: this.settings.pace,
            seats: [difficulty(this.settings.difficulty)],
            winsNeeded: 1,
            evenItOut: false,
          },
          this.events,
        );
    this.audio.setTrack(this.settings.track === 'off' ? null : this.settings.track);
    const staged = this.stage ? stagedPanel(this.stage) : { scene: 'play' as const, panel: null };
    this.panel = staged.panel;
    this.goTo(staged.scene);
  }

  /** A pointer tap on the panel's item at `index`: moves the cursor there and confirms. */
  press(_index: number): void {}

  /** Opens the pause panel during play, or closes it. */
  togglePause(): void {}

  /** Makes `data` the current save and starts a solo match from it, as when a save fixture is loaded. */
  loadSave(data: SaveData): void {
    this.save = data;
    this.startSolo();
  }

  /**
   * Queues a write of `data`, emitting `save.written` or `save.failed`. Writes run one at a time in
   * the order asked for, so a slow older write can't land after a newer one. A write that fails,
   * whether the store reports it or throws, is warned about and becomes `save.failed`; play carries
   * on either way, so the promise never rejects.
   */
  persist(data: SaveData): Promise<void> {
    this.writesPending++;
    this.writeQueue = this.writeQueue.then(() => this.write(data));
    return this.writeQueue;
  }

  private async write(data: SaveData): Promise<void> {
    try {
      const outcome = await this.saves.save(SAVE_SLOT, data);
      if (outcome.ok) {
        this.save = data;
        this.events.emit({ type: 'save.written' });
      } else {
        this.failWrite(outcome.reason);
      }
    } catch (error) {
      this.failWrite(error instanceof Error ? error.message : String(error));
    } finally {
      this.writesPending--;
    }
  }

  private failWrite(reason: string): void {
    this.log.warn(`progress not saved: ${reason}`);
    this.events.emit({ type: 'save.failed', reason });
  }

  private tick(): void {
    if (this.loading) return;
    this.events.tick = this.step.tick;
    input.update();
    if (this.scene === 'play') this.tickPlay();
    this.feedAudio();
  }

  private tickPlay(): void {
    const { match } = this;
    if (!match || this.stage) return;
    if (match.status === 'playing') {
      stepMatch(match, [readIntent()]);
      return;
    }
    if (!confirmPressed()) return;
    if (match.status === 'between') nextGame(match);
    else this.startSolo();
  }

  private feedAudio(): void {
    const drained = this.events.drain(this.audioCursor);
    this.audioCursor = drained.cursor;
    const logicEvents = gameEvents(drained.events);
    if (logicEvents.length > 0) this.audio.onEvents(logicEvents);
    const seat = this.match?.seats[0];
    if (seat) this.audio.setIntensity(seat.chain, stackDanger(seat.grid));
  }
}

/** Engine event types, which the audio and views skip. */
const ENGINE_EVENT_TYPES: ReadonlySet<string> = new Set(['scene.started', 'save.written', 'save.failed']);

function isEngineEvent(event: RuntimeEvent): event is EngineEvent {
  return ENGINE_EVENT_TYPES.has(event.type);
}

/** The events the logic emitted, in order, leaving out the ones the engine added. */
export function gameEvents(events: readonly RuntimeEvent[]): GameEvent[] {
  const logic: GameEvent[] = [];
  for (const event of events) {
    if (!isEngineEvent(event)) logic.push(event);
  }
  return logic;
}

/** Seat 1's intent from the input actions: directions held, rotates and hard drop on the press. */
function readIntent(): Intent {
  return {
    left: input.isDown('left'),
    right: input.isDown('right'),
    down: input.isDown('down'),
    rotateCw: input.justPressed('rotateCw'),
    rotateCcw: input.justPressed('rotateCcw'),
    hardDrop: input.justPressed('up'),
  };
}

/** Confirm, or a rotate button, which is what a touch player has under their thumb. */
function confirmPressed(): boolean {
  return input.justPressed('confirm') || input.justPressed('rotateCw') || input.justPressed('rotateCcw');
}

/** 0 while the stack is in the lower half of the board, rising to 1 as it reaches the top row. */
export function stackDanger(grid: Grid): number {
  let top = ROWS;
  for (let row = 0; row < ROWS && top === ROWS; row++) {
    for (let col = 0; col < COLS; col++) {
      if (cellAt(grid, col, row)?.kind === 'square') {
        top = row;
        break;
      }
    }
  }
  const height = (ROWS - top) / ROWS;
  return Math.max(0, Math.min(1, (height - DANGER_FROM) / (1 - DANGER_FROM)));
}
