/**
 * Wiring between the shell and Phaser: loads the save and fonts, builds the audio, the `Runtime`
 * and the Phaser game with its scenes, keeps the canvas the size of the container at the device's
 * pixel ratio, reports WebGL context loss, and returns the `GameHandle` the shell and tests drive.
 * Game flow and logic ticks live in `runtime.ts`; drawing lives in the scenes and views.
 */
import type { SaveStore } from '@arcade/save';
import { type GameContext, type GameHandle, renderPixelRatio } from '@arcade/shell';
import Phaser from 'phaser';
import type { SaveData } from '../logic/save.ts';
import { type AudioSettings, createAudio } from './audio/index.ts';
import { debugState, debugSummary } from './debug.ts';
import { onlineBusy } from './flow/online-state.ts';
import type { Viewport } from './layout.ts';
import { pagePorts } from './online/page-ports.ts';
import { Runtime, SAVE_SLOT, type SceneKey } from './runtime.ts';
import { MenuScene } from './scenes/menu.ts';
import { PlayScene } from './scenes/play.ts';
import { PALETTE, paletteFor } from './view/palette.ts';
import { loadFonts } from './view/pop-text.ts';
import { applyTouchSkin } from './view/touch-skin.ts';

/** Hands over to the runtime to pick the first screen. */
class BootScene extends Phaser.Scene {
  private readonly rt: Runtime;
  constructor(rt: Runtime) {
    super('boot');
    this.rt = rt;
  }
  create() {
    this.rt.start();
  }
}

/** What the audio port is built with: its effect gate open, since the runtime gates events by the saved setting. */
const ALWAYS_SOUND: AudioSettings = { track: 'a', sound: true };

/** Starts the game inside `ctx.container` and returns the handle the shell drives. */
export async function startPhaser(ctx: GameContext, saves: SaveStore<SaveData>): Promise<GameHandle> {
  const [save] = await Promise.all([loadSave(ctx, saves), loadFonts()]);
  applyTouchSkin(paletteFor(save?.settings.highContrast ?? false));
  let game: Phaser.Game | null = null;
  const viewport = (): Viewport => measure(ctx.container);
  const rt = new Runtime({
    ctx,
    saves,
    save,
    audio: createAudio(ctx, ALWAYS_SOUND),
    search: window.location.search,
    touch: hasTouchControls(ctx.container),
    online: pagePorts(ctx),
    restyle: (settings) => applyTouchSkin(paletteFor(settings.highContrast)),
    startScene: (scene) => {
      if (game) switchScene(game, scene);
    },
  });
  game = createPhaserGame(ctx, rt, viewport);
  watchGame(ctx, game, rt, viewport);
  return createHandle(rt, game, saves);
}

/** The container's size in device pixels, and whether the touch controls are showing in it. */
function measure(container: HTMLElement): Viewport {
  const pixelRatio = renderPixelRatio();
  const { width, height } = container.getBoundingClientRect();
  return {
    width: Math.max(1, Math.round(width * pixelRatio)),
    height: Math.max(1, Math.round(height * pixelRatio)),
    pixelRatio,
    touch: hasTouchControls(container),
  };
}

/** Whether the shell mounted the on-screen touch controls, which it does on a touch device or with `?touch=1`. */
function hasTouchControls(container: HTMLElement): boolean {
  return container.querySelector('.arcade-touch') !== null;
}

/** The saved game, or null when there is none or it can't be read (the player is told, and it is never overwritten). */
async function loadSave(ctx: GameContext, saves: SaveStore<SaveData>): Promise<SaveData | null> {
  const loaded = await saves.load(SAVE_SLOT);
  if (loaded.kind === 'unreadable' || loaded.kind === 'newer-than-code') {
    ctx.notice('Your saved progress could not be loaded, so it will not be overwritten.');
  } else if (saves.status === 'memory-only') {
    ctx.notice('Progress will not be saved in this browser mode.');
  }
  return loaded.kind === 'ok' ? loaded.data : null;
}

function createPhaserGame(ctx: GameContext, rt: Runtime, viewport: () => Viewport): Phaser.Game {
  const { width, height } = viewport();
  return new Phaser.Game({
    type: Phaser.AUTO,
    parent: ctx.container,
    width,
    height,
    backgroundColor: PALETTE.sky,
    banner: false,
    scale: { mode: Phaser.Scale.NONE },
    scene: [new BootScene(rt), new MenuScene(rt, viewport), new PlayScene(rt, viewport)],
  });
}

function switchScene(game: Phaser.Game, scene: SceneKey): void {
  // stop() is queued but start() of a running scene restarts it at once; stopping the
  // target too would let the queued stop land after the restart and leave it blank.
  for (const running of game.scene.getScenes(true)) {
    if (running.scene.key !== scene) running.scene.stop();
  }
  game.scene.start(scene);
}

/**
 * Feeds the logic clock once per game step (not per scene, so a scene switch mid-step can't tick
 * twice), keeps the canvas the container's size in device pixels, and reports WebGL context loss.
 */
function watchGame(ctx: GameContext, game: Phaser.Game, rt: Runtime, viewport: () => Viewport): void {
  game.events.on(Phaser.Core.Events.STEP, (_time: number, deltaMs: number) => rt.frame(deltaMs));
  const fitToContainer = () => {
    const { width, height, pixelRatio } = viewport();
    game.scale.resize(width, height);
    game.scale.setZoom(1 / pixelRatio);
  };
  new ResizeObserver(fitToContainer).observe(ctx.container);
  game.events.once(Phaser.Core.Events.READY, () => {
    fitToContainer();
    game.canvas.addEventListener('webglcontextlost', () => ctx.reportError('webgl', 'WebGL context lost'));
  });
}

function createHandle(rt: Runtime, game: Phaser.Game, saves: SaveStore<SaveData>): GameHandle {
  const idle = () => game.isBooted && !rt.loading && !rt.saving && !onlineBusy(rt.online);
  return {
    events: rt.events,
    idle,
    advance(ticks) {
      let ran = 0;
      while (ran < ticks && idle()) {
        rt.step.advance(1);
        ran++;
      }
      return ran;
    },
    renderer: () => (game.renderer?.type === Phaser.WEBGL ? 'webgl' : game.renderer ? 'canvas' : 'none'),
    debugSummary: () => debugSummary(rt, saves.status),
    debugState: () => debugState(rt),
    async loadState(fixture) {
      const imported = await saves.importJson(SAVE_SLOT, JSON.stringify(fixture));
      if (imported.kind !== 'ok') {
        throw new Error(`Save fixture rejected by the save store: ${JSON.stringify(imported)}`);
      }
      rt.loadSave(imported.data);
    },
    // The shell pauses when the tab is hidden; a run in play comes back to the pause panel, and online the rival is told.
    pause: () => {
      rt.suspend();
      game.loop.sleep();
    },
    resume: () => {
      rt.wake();
      game.loop.wake();
    },
  };
}
