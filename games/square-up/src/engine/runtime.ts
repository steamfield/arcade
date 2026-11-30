/**
 * The state the scenes share and the only place logic ticks. `Runtime` owns the event log, the
 * fixed step, the current scene and panel, the match and the save. Each tick it reads input,
 * moves the flow along (title, difficulty, tutorial, solo or versus play, pause, results) and
 * hands the tick's events to the run's stats and the audio. It never imports Phaser: it asks for
 * scene switches through `startScene`, and scenes call `entered` once they are built, so the flow
 * runs in Vitest. The pieces of the flow are plain functions in `flow/`.
 */
import { createLogger, EventLog, FixedStep, type Logger } from '@arcade/core';
import type { SaveStore } from '@arcade/save';
import type { GameContext } from '@arcade/shell';
import type { Match } from '../logic/match.ts';
import type { SaveData, Settings } from '../logic/save.ts';
import type { AudioPort } from './audio/index.ts';
import { type StageName, stagedMatch, stagedPanel, stagedSeats, stageFor } from './capture-stages.ts';
import { boardSetupFor } from './flow/board-setups.ts';
import { clearPlay, createFlowState, type FlowEffect, type FlowState, settingsOf } from './flow/flow-state.ts';
import { followRoute } from './flow/follow.ts';
import { createKeyRepeat, stepKeyRepeat } from './flow/key-repeat.ts';
import { playLaunchFor, startPlay } from './flow/launch.ts';
import { type MenuMoves, navigate, openMenu, tapItem } from './flow/menus.ts';
import { joinFromLink, leaveOnline } from './flow/online-flow.ts';
import type { OnlineState } from './flow/online-state.ts';
import { setOnlineAway, stepOnline } from './flow/online-step.ts';
import { holdingInput } from './flow/panel-hold.ts';
import { tickPlay } from './flow/play-tick.ts';
import { readMenuKeys, readSeatIntent } from './flow/read-input.ts';
import { pauseRun } from './flow/run-flow.ts';
import { countEvents } from './flow/run-stats.ts';
import { gameEvents, type RuntimeEvent, type SceneKey } from './flow/runtime-events.ts';
import { SaveQueue } from './flow/save-queue.ts';
import { heardEvents, mutedFor, stackDanger, trackFor } from './flow/sound-policy.ts';
import { input } from './input.ts';
import { OFFLINE_PORTS, type OnlinePorts } from './online/ports.ts';
import type { Panel } from './panels.ts';
import type { SeatInfo } from './seats.ts';

export { type EngineEvent, gameEvents, type RuntimeEvent, type SceneKey } from './flow/runtime-events.ts';
export { SAVE_SLOT } from './flow/save-queue.ts';

/** What the runtime needs from the outside: the shell context, saves, sound and a scene switcher. */
export interface RuntimeOptions {
  ctx: GameContext;
  saves: SaveStore<SaveData>;
  /** The loaded save, or null when there is none or it could not be read. */
  save: SaveData | null;
  audio: AudioPort;
  /** Stops the running scenes and starts `scene`. Phaser does the switch; the runtime only asks for it. */
  startScene(scene: SceneKey): void;
  /** The page's query string (`location.search`) with `?stage=`, `?setup=` and `?mode=`; empty when there is none. */
  search?: string;
  /** True when the device shows touch controls, so the title leaves out versus on one keyboard. */
  touch?: boolean;
  /** Restyles anything outside the scenes (the touch controls) after the palette or motion setting changed. */
  restyle?(settings: Settings): void;
  /** The room service, clipboard and seeds for versus online; without them every room request fails. */
  online?: OnlinePorts;
}

/** Room in the event log for the busiest stretch between two drains: a long chain on two boards. */
const EVENT_CAPACITY = 4000;

/** Shared engine state. Logic and flow change only inside the FixedStep callback. */
export class Runtime {
  readonly events = new EventLog<RuntimeEvent>(EVENT_CAPACITY);
  readonly step = new FixedStep(() => this.tick());
  scene: SceneKey = 'boot';
  /** True between asking for a scene and that scene's create(); ticks wait while it is set. */
  loading = true;
  /** The stage the current screen was built from, or null. A staged screen is frozen and ignores input. */
  stage: StageName | null = null;
  readonly ctx: GameContext;

  private readonly flow: FlowState;
  private readonly saves: SaveQueue;
  private readonly audio: AudioPort;
  private readonly startScene: (scene: SceneKey) => void;
  private readonly restyle: (settings: Settings) => void;
  private readonly search: string;
  private readonly log: Logger;
  /** Where the stats and audio have read the event log up to. */
  private eventCursor = 0;
  private readonly cursorRepeat = createKeyRepeat();
  private readonly valueRepeat = createKeyRepeat();
  /** A pointer tap on an item, as its index, waiting for the next tick. */
  private queuedPress: number | null = null;
  /** A tap on the pause button waiting for the next tick. */
  private queuedPause = false;

  constructor(options: RuntimeOptions) {
    this.ctx = options.ctx;
    this.audio = options.audio;
    this.startScene = options.startScene;
    this.restyle = options.restyle ?? (() => {});
    this.search = options.search ?? '';
    this.log = createLogger(options.ctx.manifest.id);
    const { ctx, save, touch = false } = options;
    const setup = boardSetupFor(ctx.params, this.search, this.log);
    const { events } = this;
    const ports = options.online ?? OFFLINE_PORTS;
    const warn = (message: string) => this.log.warn(message);
    this.flow = createFlowState({ events, seed: ctx.params.seed, setup, save, touch, ports, warn });
    this.saves = new SaveQueue(
      options.saves,
      {
        written: () => this.events.emit({ type: 'save.written' }),
        failed: (reason) => this.events.emit({ type: 'save.failed', reason }),
      },
      this.log,
    );
  }

  /** The match on the play scene (a run's, the tutorial's or a stage's), or null on the menus. */
  get match(): Match | null {
    return this.flow.match;
  }

  /** Who sits at each of the match's boards, by seat. */
  get seats(): readonly SeatInfo[] {
    return this.flow.seats;
  }

  /** The menu on the menu scene, or the overlay on the play scene; null when there is none. */
  get panel(): Panel | null {
    return this.flow.panel;
  }

  /** The save as the game knows it. It changes at once and is written behind; null until a first write. */
  get save(): SaveData | null {
    return this.flow.save;
  }

  /** The player's settings: the save's, or the defaults before anything is saved. */
  get settings(): Settings {
    return settingsOf(this.flow);
  }

  /** True while any save write is queued or running. The test harness waits on it through idle(). */
  get saving(): boolean {
    return this.saves.saving;
  }

  /** Versus online's state (its client, room code and requests to the page), or null outside it. */
  get online(): OnlineState | null {
    return this.flow.online;
  }

  /** Leaves boot for the `?stage=` screen, a solo run or versus match for `?scene=play`, a `?room=` link's room, or the title. */
  start(): void {
    if (this.flow.online) leaveOnline(this.flow, null);
    this.stage = stageFor(this.ctx.params, this.search, this.log);
    this.audio.setMuted(mutedFor(this.settings));
    if (this.stage) this.showStage(this.stage);
    else if (this.ctx.params.scene === 'play')
      startPlay(this.flow, playLaunchFor(this.search, this.log, this.flow.touch));
    else if (!joinFromLink(this.flow, this.search)) openMenu(this.flow, 'title');
    this.applyEffects();
  }

  /** Feeds one game step's wall time to the fixed step. Does nothing in test mode, where the shell calls advance(). */
  frame(deltaMs: number): void {
    if (!this.ctx.params.testMode) this.step.frame(deltaMs / 1000);
  }

  /** Switches scenes, or restarts the current one. Ticks pause until the new scene calls `entered`. */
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

  /**
   * A pointer tap on the panel's item at `index`: on the next tick the cursor moves there and the
   * item is confirmed. Ignored on a staged screen or with no panel up.
   *
   * @throws {Error} When `index` is not an item of the current panel.
   */
  press(index: number): void {
    const { panel } = this;
    if (this.stage || !panel) return;
    if (!Number.isInteger(index) || index < 0 || index >= panel.items.length) {
      throw new Error(`Runtime.press: no item ${index} on the ${panel.id} panel, which has ${panel.items.length}`);
    }
    this.queuedPress = index;
  }

  /** The pause button: on the next tick it does what the pause key does on the play scene. */
  togglePause(): void {
    if (!this.stage) this.queuedPause = true;
  }

  /** The tab was hidden: a run in play opens its pause panel at once, and online the rival is told. */
  suspend(): void {
    if (this.flow.online) setOnlineAway(this.flow, true);
    else if (!this.stage && this.scene === 'play') pauseRun(this.flow);
  }

  /** The tab shows again; online the rival is told. */
  wake(): void {
    setOnlineAway(this.flow, false);
  }

  /** Makes `data` the current save and starts again from it, as when a save fixture is loaded. */
  loadSave(data: SaveData): void {
    this.flow.save = data;
    this.flow.picks = null;
    this.start();
  }

  private tick(): void {
    if (this.loading) return;
    this.events.tick = this.step.tick;
    input.update();
    const moves = this.readMoves();
    if (!this.stage) this.advanceFlow(moves);
    this.applyEffects();
    this.feedEvents();
  }

  /** This tick's menu input. The pause button counts as the pause key only on the play scene. */
  private readMoves(): MenuMoves {
    const keys = readMenuKeys();
    const pauseTapped = this.queuedPause && this.scene === 'play';
    this.queuedPause = false;
    return {
      cursor: stepKeyRepeat(this.cursorRepeat, keys.vertical),
      cycle: stepKeyRepeat(this.valueRepeat, keys.horizontal),
      confirm: keys.confirm,
      turn: keys.turn,
      back: keys.back || pauseTapped,
    };
  }

  private advanceFlow(moves: MenuMoves): void {
    const { flow } = this;
    const tapped = this.queuedPress;
    this.queuedPress = null;
    if (flow.online) stepOnline(flow, moves, tapped, readSeatIntent);
    else if (holdingInput(flow)) return;
    else if (tapped !== null) followRoute(flow, tapItem(flow, tapped));
    else if (this.scene === 'menu') followRoute(flow, navigate(flow, moves));
    else if (this.scene === 'play') tickPlay(flow, moves);
  }

  /** Carries out what the flow asked for since the last call, in order. */
  private applyEffects(): void {
    for (const effect of this.flow.effects.splice(0)) this.applyEffect(effect);
  }

  private applyEffect(effect: FlowEffect): void {
    switch (effect.type) {
      case 'save':
        void this.saves.write(effect.data);
        break;
      case 'track':
        this.audio.setTrack(effect.track);
        break;
      case 'mute':
        this.audio.setMuted(effect.muted);
        break;
      case 'show':
        if (effect.restart || this.scene !== effect.scene) this.goTo(effect.scene);
        break;
      case 'rebuild':
        this.goTo(this.scene);
        break;
      case 'restyle':
        this.restyle(effect.settings);
        break;
    }
  }

  /** Shows a stage's frozen match and panel on its scene. */
  private showStage(stage: StageName): void {
    clearPlay(this.flow);
    this.flow.match = stagedMatch(stage, this.events);
    this.flow.seats = stagedSeats(stage);
    const staged = stagedPanel(stage);
    this.flow.panel = staged.panel;
    this.audio.setTrack(staged.scene === 'play' ? trackFor(this.settings) : null);
    this.goTo(staged.scene);
  }

  /** Passes the tick's logic events to the run's stats and, with sound on, the audio. */
  private feedEvents(): void {
    const drained = this.events.drain(this.eventCursor);
    this.eventCursor = drained.cursor;
    const logicEvents = gameEvents(drained.events);
    if (this.flow.run) countEvents(this.flow.run.stats, logicEvents);
    const heard = heardEvents(logicEvents, this.seats);
    if (heard.length > 0 && this.settings.sound) this.audio.onEvents(heard);
    const seat = this.match?.seats[this.seats.findIndex((info) => info.kind === 'human')];
    if (seat) this.audio.setIntensity(seat.chain, stackDanger(seat.grid));
  }
}
