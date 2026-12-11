/**
 * The solo flow without a browser: a real `Runtime` over a real save store (fake IndexedDB) and the
 * real rules, driven tick by tick through injected input. Scenes come up as soon as they are asked
 * for. The audio is a recording port, since it is a device boundary.
 */
import 'fake-indexeddb/auto';
import { configureLogging, type LogEntry } from '@arcade/core';
import { createSaveStore, type SaveStore } from '@arcade/save';
import type { GameContext } from '@arcade/shell';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { GameEvent } from '../logic/events.ts';
import { hashPlayfield } from '../logic/hash.ts';
import { migrations, NEW_GAME, SAVE_VERSION, type SaveData, SaveSchema, type Settings } from '../logic/save.ts';
import type { AudioPort } from './audio/index.ts';
import { type Action, input } from './input.ts';
import { Runtime, SAVE_SLOT, type SceneKey } from './runtime.ts';

/** The hash `tests/smoke.spec.ts` pins for the same scripted run; change both together. */
const SCRIPTED_RUN_HASH = 408687790;

let storeCount = 0;
const realStore = () =>
  createSaveStore<SaveData>({
    gameId: `runtime-${storeCount++}`,
    version: SAVE_VERSION,
    schema: SaveSchema,
    migrate: migrations,
  });

/** What the runtime asked of the audio. */
interface AudioCalls {
  tracks: ('a' | 'b' | null)[];
  muted: boolean[];
  events: GameEvent[];
}

function recordingAudio(): { port: AudioPort; calls: AudioCalls } {
  const calls: AudioCalls = { tracks: [], muted: [], events: [] };
  const port: AudioPort = {
    onEvents: (events) => calls.events.push(...events),
    setTrack: (track) => calls.tracks.push(track),
    setIntensity: () => {},
    setMuted: (muted) => calls.muted.push(muted),
    dispose: () => {},
  };
  return { port, calls };
}

interface HarnessOptions {
  save?: SaveData | null;
  /** The query string, for `?stage=` and `?setup=`. */
  search?: string;
  /** `?scene=play` starts a run at the saved difficulty. */
  scene?: string | null;
  /** The device shows touch controls. */
  touch?: boolean;
}

interface Harness {
  rt: Runtime;
  audio: AudioCalls;
  gameErrors: string[];
  restyled: Settings[];
}

function boot(
  saves: SaveStore<SaveData>,
  { save = null, search = '', scene = null, touch = false }: HarnessOptions = {},
): Harness {
  const gameErrors: string[] = [];
  const restyled: Settings[] = [];
  const ctx = {
    manifest: { id: 'square-up-test', title: 'Square Up', orientation: 'portrait' },
    params: { seed: 1, scene, debug: false, testMode: true },
    reportError: (source: string) => gameErrors.push(source),
    notice: () => {},
  } as unknown as GameContext;
  const { port, calls } = recordingAudio();
  const startScene = (next: SceneKey) => rt.entered(next);
  const rt: Runtime = new Runtime({
    ctx,
    saves,
    save,
    audio: port,
    search,
    touch,
    startScene,
    restyle: (s) => restyled.push(s),
  });
  rt.start();
  return { rt, audio: calls, gameErrors, restyled };
}

/** Presses `action` for one tick, then lets a tick pass with it released. */
function tap(rt: Runtime, action: Action): void {
  input.inject(action, true);
  rt.step.advance(1);
  input.inject(action, false);
  rt.step.advance(1);
}

/** Holds `action` for `ticks` ticks, then releases it. */
function hold(rt: Runtime, action: Action, ticks: number): void {
  input.inject(action, true);
  rt.step.advance(ticks);
  input.inject(action, false);
}

async function settled(rt: Runtime): Promise<void> {
  await vi.waitFor(() => expect(rt.saving).toBe(false));
}

/** Ticks a results panel ignores input after it opens, so a stray turn press can't dismiss it. */
const PANEL_HOLD = 30;

/**
 * Taps `action` on the tick after a results panel opened, which it ignores, then taps it again so
 * the press lands `PANEL_HOLD` ticks after the panel opened, which it takes.
 */
function tapThroughHold(rt: Runtime, action: Action, during: () => void): void {
  tap(rt, action);
  during();
  rt.step.advance(PANEL_HOLD - 3);
  tap(rt, action);
}

const selected = (rt: Runtime) => rt.panel?.items[rt.panel.cursor]?.id;
const eventsOf = (rt: Runtime, type: string) => rt.events.all().filter((e) => e.type === type);

/** A returning player who has seen the tutorial, on Chill at Classic pace. */
const SEEN: SaveData = { ...NEW_GAME, settings: { ...NEW_GAME.settings, tutorialSeen: true } };

let logged: LogEntry[] = [];
beforeEach(() => {
  logged = [];
  configureLogging((entry) => logged.push(entry));
});
afterEach(() => {
  configureLogging(() => {});
  for (const action of input.actions) input.inject(action, false);
});

describe('the title', () => {
  it('is where a first visit lands, with no match and no music', async () => {
    const { rt, audio } = boot(await realStore());
    expect(rt.scene).toBe('menu');
    expect(rt.panel?.id).toBe('title');
    expect(selected(rt)).toBe('solo');
    expect(rt.match).toBeNull();
    expect(audio.tracks).toEqual([null]);
  });

  it('lists solo, versus cpu, versus online, versus and settings, and leaves out versus on a touch device', async () => {
    const { rt } = boot(await realStore());
    expect(rt.panel?.items.map((item) => item.label)).toEqual([
      'solo',
      'versus cpu',
      'versus online',
      'versus',
      'settings',
    ]);
    const phone = boot(await realStore(), { touch: true }).rt;
    expect(phone.panel?.items.map((item) => item.label)).toEqual(['solo', 'versus cpu', 'versus online', 'settings']);
  });

  it('sends Solo to the tutorial until it has been seen', async () => {
    const { rt, audio } = boot(await realStore());
    tap(rt, 'confirm');
    expect(rt.scene).toBe('play');
    expect(rt.panel).toMatchObject({ id: 'tutorial', title: 'slide the pair left and right, and turn it' });
    expect(rt.match?.status).toBe('playing');
    expect(audio.tracks).toEqual([null, 'a']);
  });

  it('sends Solo to the difficulty pick, on the saved difficulty, once the tutorial is seen', async () => {
    const save = { ...SEEN, settings: { ...SEEN.settings, difficulty: 'rad' as const } };
    const { rt } = boot(await realStore(), { save });
    tap(rt, 'confirm');
    expect(rt.scene).toBe('menu');
    expect(rt.panel?.id).toBe('difficulty');
    expect(selected(rt)).toBe('rad');
  });

  it('opens an item on a tap, on the next tick, and drops a tap on an index the panel no longer has', async () => {
    const { rt } = boot(await realStore());
    rt.press(4, 'title');
    expect(rt.panel?.id).toBe('title');
    rt.step.advance(1);
    expect(rt.panel?.id).toBe('settings');
    // The view can be a frame behind the panel, so a tap on a row that is gone does nothing.
    rt.press(8, 'settings');
    rt.step.advance(1);
    expect(rt.panel).toMatchObject({ id: 'settings', cursor: 0 });
    expect(() => rt.press(-1, 'settings')).toThrow('Runtime.press: -1 is not an item index');
  });
});

describe('the difficulty pick', () => {
  it('starts a match at the picked level and speed and saves the pick', async () => {
    const saves = await realStore();
    const { rt } = boot(saves, { save: SEEN });
    tap(rt, 'confirm');
    tap(rt, 'down');
    tap(rt, 'down');
    expect(selected(rt)).toBe('fly');
    tap(rt, 'rotateCw');
    await settled(rt);

    expect(rt.scene).toBe('play');
    expect(rt.panel).toBeNull();
    expect(rt.match?.handicaps).toEqual([{ level: 7, speed: 'medium' }]);
    expect(rt.match?.seats[0]?.phase).toBe('falling');
    expect(await saves.load(SAVE_SLOT)).toMatchObject({ kind: 'ok', data: { settings: { difficulty: 'fly' } } });
  });

  it('writes no save when the pick is the difficulty already saved', async () => {
    const { rt } = boot(await realStore(), { save: SEEN });
    tap(rt, 'confirm');
    tap(rt, 'confirm');
    await settled(rt);
    expect(rt.scene).toBe('play');
    expect(rt.match?.handicaps).toEqual([{ level: 1, speed: 'low' }]);
    expect(eventsOf(rt, 'save.written')).toHaveLength(0);
  });

  it('moves the cursor on the press, again after 16 ticks held, then every 6', async () => {
    const { rt } = boot(await realStore(), { save: SEEN });
    tap(rt, 'confirm');
    const cursors: number[] = [];
    input.inject('down', true);
    for (let tick = 0; tick < 29; tick++) {
      rt.step.advance(1);
      cursors.push(rt.panel?.cursor ?? -1);
    }
    // Starts on chill (0): one step at once, the second 16 ticks later, then every 6 (wrapping at 6 items).
    expect(cursors.indexOf(1)).toBe(0);
    expect(cursors.indexOf(2)).toBe(16);
    expect(cursors.indexOf(3)).toBe(22);
    expect(cursors.indexOf(4)).toBe(28);
  });

  it('goes back to the title with the pause key', async () => {
    const { rt } = boot(await realStore(), { save: SEEN });
    tap(rt, 'confirm');
    tap(rt, 'pause');
    expect(rt.panel?.id).toBe('title');
  });
});

describe('pausing a run', () => {
  it('freezes the match, its sounds and its clock, and resume carries on', async () => {
    const { rt, audio } = boot(await realStore(), { save: SEEN, scene: 'play' });
    hold(rt, 'down', 10);
    expect(rt.match?.tick).toBe(10);

    tap(rt, 'pause');
    expect(rt.panel?.id).toBe('pause');
    const heard = audio.events.length;
    hold(rt, 'down', 60);
    expect(rt.match?.tick).toBe(10);
    expect(audio.events.length).toBe(heard);

    tap(rt, 'pause');
    expect(rt.panel).toBeNull();
    expect(rt.match?.tick).toBe(11);
  });

  it('waits for a direction held into the pause panel to be released before it moves the cursor', async () => {
    const { rt } = boot(await realStore(), { save: SEEN, scene: 'play' });
    input.inject('down', true);
    rt.step.advance(5);
    input.inject('pause', true);
    rt.step.advance(1);
    input.inject('pause', false);
    rt.step.advance(40);
    expect(rt.panel).toMatchObject({ id: 'pause', cursor: 0 });
    input.inject('down', false);
    rt.step.advance(1);
    tap(rt, 'down');
    expect(selected(rt)).toBe('retry');
  });

  it('opens the pause panel when the tab is hidden', async () => {
    const { rt } = boot(await realStore(), { save: SEEN, scene: 'play' });
    rt.step.advance(5);
    rt.suspend();
    expect(rt.panel?.id).toBe('pause');
    rt.step.advance(5);
    expect(rt.match?.tick).toBe(5);
  });

  it('quits to the title with the music stopped', async () => {
    const { rt, audio } = boot(await realStore(), { save: SEEN, scene: 'play' });
    rt.togglePause();
    rt.step.advance(1);
    tap(rt, 'down');
    tap(rt, 'down');
    tap(rt, 'confirm');
    expect(rt.scene).toBe('menu');
    expect(rt.panel?.id).toBe('title');
    expect(rt.match).toBeNull();
    expect(audio.tracks.at(-1)).toBeNull();
  });
});

describe('loading a save', () => {
  it('starts a ?scene=play run as solo, leaving nothing of a versus match behind', async () => {
    const { rt } = boot(await realStore(), { save: SEEN, scene: 'play' });
    tap(rt, 'pause');
    tap(rt, 'down');
    tap(rt, 'down');
    tap(rt, 'confirm');
    tap(rt, 'down');
    tap(rt, 'confirm');
    for (let moves = 0; selected(rt) !== 'start' && moves < 5; moves++) tap(rt, 'down');
    tap(rt, 'confirm');
    expect(rt.seats).toHaveLength(2);

    rt.loadSave(SEEN);
    expect(rt.seats).toEqual([{ name: 'you', kind: 'human' }]);
    expect(rt.match?.seats).toHaveLength(1);
    hold(rt, 'down', 10);
    expect(rt.match?.tick).toBe(10);
  });

  it('goes straight to the play scene from versus online, without showing the menu first', async () => {
    const { rt } = boot(await realStore(), { save: SEEN, scene: 'play' });
    tap(rt, 'pause');
    tap(rt, 'down');
    tap(rt, 'down');
    tap(rt, 'confirm');
    tap(rt, 'down');
    tap(rt, 'down');
    tap(rt, 'confirm');
    expect(rt.panel?.id).toBe('online');
    const before = eventsOf(rt, 'scene.started').length;

    rt.loadSave(SEEN);
    expect(eventsOf(rt, 'scene.started').slice(before)).toMatchObject([{ scene: 'play' }]);
    expect(rt.online).toBeNull();
    expect(rt.panel).toBeNull();
  });
});

describe('a capture stage', () => {
  it('stays frozen with its panel: no pause, no ticks, no cursor moves', async () => {
    const { rt } = boot(await realStore(), { search: '?stage=kit' });
    rt.togglePause();
    tap(rt, 'pause');
    hold(rt, 'down', 30);
    expect(rt.panel).toBeNull();
    expect(rt.match?.tick).toBe(0);

    const menu = boot(await realStore(), { search: '?stage=difficulty' }).rt;
    tap(menu, 'down');
    tap(menu, 'confirm');
    menu.press(0, 'difficulty');
    menu.step.advance(1);
    expect(menu.scene).toBe('menu');
    expect(menu.panel).toMatchObject({ id: 'difficulty', cursor: 2 });
  });
});

describe('a level clear', () => {
  it('shows its panel 40 ticks after the board clears, and confirm starts the next level with the score kept', async () => {
    const { rt } = boot(await realStore(), { save: SEEN, scene: 'play', search: '?setup=oneTriangle' });
    // Two seconds of play, a long pause the clock must leave out, then the drop.
    rt.step.advance(120);
    tap(rt, 'pause');
    rt.step.advance(300);
    tap(rt, 'pause');
    input.inject('down', true);
    let ticks = 0;
    while (rt.match?.status === 'playing' && ticks++ < 200) rt.step.advance(1);
    input.inject('down', false);
    expect(rt.match?.status).toBe('between');

    rt.step.advance(39);
    expect(rt.panel).toBeNull();
    rt.step.advance(1);
    expect(rt.panel).toMatchObject({
      id: 'levelClear',
      title: 'level 1 clear',
      stats: [
        { label: 'triangles', value: '1' },
        { label: 'best chain', value: 'x1' },
        { label: 'time', value: '0:02' },
      ],
    });

    tapThroughHold(rt, 'rotateCw', () => expect(rt.panel?.id).toBe('levelClear'));
    expect(rt.panel).toBeNull();
    expect(rt.match).toMatchObject({ status: 'playing', game: 1, handicaps: [{ level: 2 }] });
    expect(rt.match?.seats[0]?.score).toBe(100);
  });
});

describe('a top-out', () => {
  /** Plays the near-full board until the match is over, then waits out the grey-out. */
  function topOut(rt: Runtime): void {
    input.inject('down', true);
    let ticks = 0;
    while (rt.match?.status === 'playing' && ticks++ < 200) rt.step.advance(1);
    input.inject('down', false);
    expect(rt.match?.status).toBe('over');
    rt.step.advance(59);
    expect(rt.panel).toBeNull();
    rt.step.advance(1);
  }

  it('calls a first result that scored a new best', async () => {
    const { rt } = boot(await realStore(), { save: SEEN, scene: 'play', search: '?setup=nearFull' });
    tap(rt, 'left');
    tap(rt, 'left');
    topOut(rt);
    await settled(rt);
    expect(rt.match?.seats[0]?.score).toBeGreaterThan(0);
    expect(rt.panel).toMatchObject({ id: 'gameOver', note: 'new best' });
  });

  it('shows game over after the grey-out and saves a first result once, with no new best for a score of zero', async () => {
    const saves = await realStore();
    const { rt } = boot(saves, { save: SEEN, scene: 'play', search: '?setup=nearFull' });
    topOut(rt);
    await settled(rt);
    expect(rt.panel?.id).toBe('gameOver');
    expect(rt.panel?.note).toBeUndefined();
    expect(eventsOf(rt, 'save.written')).toHaveLength(1);
    expect(await saves.load(SAVE_SLOT)).toMatchObject({
      kind: 'ok',
      data: { solo: { best: { chill: { level: 1 } } } },
    });
  });

  it('does not call a result under the saved best a new best', async () => {
    const save: SaveData = { ...SEEN, solo: { best: { chill: { score: 900, level: 4 } } } };
    const { rt } = boot(await realStore(), { save, scene: 'play', search: '?setup=nearFull' });
    topOut(rt);
    await settled(rt);
    expect(rt.panel?.id).toBe('gameOver');
    expect(rt.panel?.note).toBeUndefined();
    expect(rt.save?.solo.best.chill).toEqual({ score: 900, level: 4 });
  });

  it('retries on a new board at the same difficulty', async () => {
    const { rt } = boot(await realStore(), { save: SEEN, scene: 'play', search: '?setup=nearFull' });
    const firstSeed = rt.match?.seats[0]?.config.boardSeed;
    topOut(rt);
    tapThroughHold(rt, 'confirm', () => expect(rt.panel?.id).toBe('gameOver'));
    expect(rt.panel).toBeNull();
    expect(rt.match).toMatchObject({ status: 'playing', handicaps: [{ level: 1, speed: 'low' }] });
    expect(rt.match?.seats[0]?.config.boardSeed).not.toBe(firstSeed);
  });
});

describe('settings', () => {
  async function openSettings(save: SaveData | null = null) {
    const saves = await realStore();
    const harness = boot(saves, { save });
    tap(harness.rt, 'up');
    tap(harness.rt, 'confirm');
    expect(harness.rt.panel?.id).toBe('settings');
    return { ...harness, saves };
  }

  /** Moves the settings cursor to `id`. */
  function select(rt: Runtime, id: string): void {
    for (let moves = 0; selected(rt) !== id && moves < 8; moves++) tap(rt, 'down');
  }

  it('saves a change at once and keeps the cursor on it', async () => {
    const { rt, saves } = await openSettings();
    tap(rt, 'right');
    await settled(rt);
    expect(rt.settings.pace).toBe('modern');
    expect(rt.panel).toMatchObject({ id: 'settings', cursor: 0 });
    expect(rt.panel?.items[0]).toEqual({ id: 'pace', label: 'pace', value: 'modern' });
    expect(await saves.load(SAVE_SLOT)).toMatchObject({ kind: 'ok', data: { settings: { pace: 'modern' } } });
  });

  it('keeps the menu silent when the music changes, plays the new track in a run, and mutes only with music and sound both off', async () => {
    const { rt, audio } = await openSettings();
    select(rt, 'track');
    tap(rt, 'right');
    expect(rt.settings.track).toBe('b');
    expect(audio.tracks).toEqual([null, null]);
    tap(rt, 'right');
    expect(rt.settings.track).toBe('off');
    expect(audio.tracks).toEqual([null, null]);
    expect(audio.muted).toEqual([false]);
    select(rt, 'sound');
    tap(rt, 'confirm');
    expect(audio.muted).toEqual([false, true]);

    const run = boot(await realStore(), {
      save: { ...SEEN, settings: { ...SEEN.settings, track: 'b' } },
      scene: 'play',
    });
    expect(run.audio.tracks).toEqual(['b']);
  });

  it('keeps game sounds from the audio once sound is off', async () => {
    const save = { ...SEEN, settings: { ...SEEN.settings, sound: false } };
    const { rt, audio } = boot(await realStore(), { save, scene: 'play' });
    hold(rt, 'down', 60);
    expect(rt.match?.tick).toBe(60);
    expect(audio.events).toEqual([]);
  });

  it('rebuilds the scene and restyles when the palette or motion changes', async () => {
    const { rt, restyled } = await openSettings();
    const started = eventsOf(rt, 'scene.started').length;
    select(rt, 'highContrast');
    tap(rt, 'confirm');
    select(rt, 'reducedMotion');
    tap(rt, 'confirm');
    expect(rt.settings).toMatchObject({ highContrast: true, reducedMotion: true });
    expect(restyled.map((s) => s.highContrast)).toEqual([true, true]);
    expect(eventsOf(rt, 'scene.started')).toHaveLength(started + 2);
    expect(rt.panel?.id).toBe('settings');
  });

  it('goes back to the title from back and from the pause key', async () => {
    const { rt } = await openSettings();
    select(rt, 'back');
    tap(rt, 'confirm');
    expect(rt.panel?.id).toBe('title');
    tap(rt, 'up');
    tap(rt, 'confirm');
    tap(rt, 'pause');
    expect(rt.panel?.id).toBe('title');
  });
});

describe('the tutorial', () => {
  it('follows its steps on the strip and, when done, is saved as seen and opens the difficulty pick', async () => {
    const saves = await realStore();
    const { rt } = boot(saves);
    tap(rt, 'confirm');
    const prompts = [rt.panel?.title];
    /** Holds down until the strip shows a new prompt or the tutorial ends. */
    const dropUntilNextStep = () => {
      const before = rt.panel?.title;
      input.inject('down', true);
      for (let ticks = 0; rt.scene === 'play' && rt.panel?.title === before && ticks < 300; ticks++) rt.step.advance(1);
      input.inject('down', false);
      prompts.push(rt.panel?.id === 'tutorial' ? rt.panel.title : rt.panel?.id);
    };

    // Move: slide once and turn once.
    tap(rt, 'left');
    tap(rt, 'rotateCw');
    prompts.push(rt.panel?.title);
    // Line: the pink pair two columns left, beside the three pink triangles.
    tap(rt, 'left');
    tap(rt, 'left');
    dropUntilNextStep();
    // Chain: the pink pair three columns right clears the pinks, and the yellows fall onto the yellow triangle.
    tap(rt, 'right');
    tap(rt, 'right');
    tap(rt, 'right');
    dropUntilNextStep();
    await settled(rt);

    expect(prompts).toEqual([
      'slide the pair left and right, and turn it',
      'line up four of a colour',
      'clear one line so another falls into place',
      'difficulty',
    ]);
    expect(rt.scene).toBe('menu');
    expect(await saves.load(SAVE_SLOT)).toMatchObject({ kind: 'ok', data: { settings: { tutorialSeen: true } } });
  });

  it('is skipped with confirm, but the turn buttons turn the pair', async () => {
    const { rt } = boot(await realStore());
    tap(rt, 'confirm');
    tap(rt, 'rotateCw');
    expect(rt.panel?.id).toBe('tutorial');
    expect(eventsOf(rt, 'piece.rotated')).toHaveLength(1);
    tap(rt, 'confirm');
    await settled(rt);
    expect(rt.panel?.id).toBe('difficulty');
    expect(rt.settings.tutorialSeen).toBe(true);
  });

  it('ignores the round pause button, which would otherwise skip it', async () => {
    const { rt } = boot(await realStore());
    tap(rt, 'confirm');
    rt.togglePause();
    rt.step.advance(1);
    expect(rt.panel?.id).toBe('tutorial');
    expect(rt.settings.tutorialSeen).toBe(false);
  });

  it('opens the difficulty pick with the panel hold, so a turn press just after does not start a run', async () => {
    const { rt } = boot(await realStore());
    tap(rt, 'confirm');
    tap(rt, 'confirm');
    expect(rt.panel?.id).toBe('difficulty');
    tapThroughHold(rt, 'rotateCw', () => expect(rt.scene).toBe('menu'));
    expect(rt.scene).toBe('play');
  });

  it('can be shown again from settings', async () => {
    const { rt } = boot(await realStore(), { save: SEEN });
    tap(rt, 'up');
    tap(rt, 'confirm');
    for (let moves = 0; selected(rt) !== 'tutorial' && moves < 8; moves++) tap(rt, 'down');
    tap(rt, 'confirm');
    expect(rt.panel?.id).toBe('tutorial');
    rt.press(0, 'tutorial');
    rt.step.advance(1);
    expect(rt.panel?.id).toBe('difficulty');
    expect(eventsOf(rt, 'save.written')).toHaveLength(0);
  });
});

describe('a save that cannot be written', () => {
  it('leaves play running, reported as save.failed with a warning', async () => {
    const store = await realStore();
    const failing = { ...store, save: () => Promise.reject(new Error('IndexedDB is gone')) } as SaveStore<SaveData>;
    const { rt, gameErrors } = boot(failing, { save: SEEN });
    tap(rt, 'confirm');
    tap(rt, 'down');
    tap(rt, 'confirm');
    await settled(rt);
    const before = rt.match?.tick ?? 0;
    hold(rt, 'down', 30);

    expect(rt.match?.tick).toBe(before + 30);
    // The game keeps the pick it could not write.
    expect(rt.settings.difficulty).toBe('fresh');
    expect(eventsOf(rt, 'save.failed')).toMatchObject([{ reason: 'IndexedDB is gone' }]);
    expect(logged.map((entry) => `${entry.level} ${entry.message}`)).toEqual([
      'warn progress not saved: IndexedDB is gone',
    ]);
    expect(gameErrors).toEqual([]);
  });
});

describe('a scripted run from ?scene=play', () => {
  it('reaches the board hash smoke pins across browsers', async () => {
    const { rt } = boot(await realStore(), { scene: 'play' });
    hold(rt, 'left', 20);
    hold(rt, 'down', 40);
    tap(rt, 'rotateCw');
    hold(rt, 'right', 30);
    hold(rt, 'down', 60);
    rt.step.advance(148);
    const seat = rt.match?.seats[0];
    expect(rt.match?.tick).toBe(300);
    expect(seat && hashPlayfield(seat)).toBe(SCRIPTED_RUN_HASH);
  });
});

describe('versus', () => {
  /** Holds down on seat 0 until the game ends; with `?setup=oneTriangle` seat 0 clears and wins. */
  function finishGame(rt: Runtime): void {
    input.inject('down', true);
    for (let ticks = 0; rt.match?.status === 'playing' && ticks < 200; ticks++) rt.step.advance(1);
    input.inject('down', false);
    expect(rt.match?.status).not.toBe('playing');
  }

  /** Finishes the game, waits out the delay before its panel, then the ticks the panel ignores input. */
  function finishGameToPanel(rt: Runtime): void {
    finishGame(rt);
    rt.step.advance(60 + PANEL_HOLD);
  }

  /** A versus match straight from `?scene=play`; by default against the cpu on the one-triangle board. */
  const launch = async (search = '?mode=cpu&setup=oneTriangle') =>
    boot(await realStore(), { save: SEEN, scene: 'play', search }).rt;
  const columns = (rt: Runtime) => rt.match?.seats.map((seat) => seat.active?.placement.col);
  const hashes = (rt: Runtime) => rt.match?.seats.map(hashPlayfield);
  const rows = (rt: Runtime) => rt.panel?.items.map((item) => [item.label, item.value]);
  const cpuLocks = (rt: Runtime) => rt.events.all().filter((e) => e.type === 'piece.locked' && e.seat === 1).length;

  it('opens the cpu setup from the title with your difficulty, cpu skill, even it out, start and back', async () => {
    const save = { ...SEEN, settings: { ...SEEN.settings, difficulty: 'fly' as const } };
    const { rt, audio } = boot(await realStore(), { save });
    tap(rt, 'down');
    tap(rt, 'confirm');
    expect(rt.scene).toBe('menu');
    expect(rt.panel?.id).toBe('versusSetup');
    expect(rows(rt)).toEqual([
      ['your level', 'fly'],
      ['cpu skill', '3'],
      ['even it out', 'on'],
      ['start', undefined],
      ['back', undefined],
    ]);
    expect(audio.tracks.at(-1)).toBeNull();
  });

  it('cycles each value with left and right, and goes back to the title', async () => {
    const { rt } = boot(await realStore(), { save: SEEN });
    tap(rt, 'down');
    tap(rt, 'confirm');
    tap(rt, 'right');
    tap(rt, 'down');
    tap(rt, 'left');
    tap(rt, 'down');
    tap(rt, 'right');
    expect(rows(rt)?.slice(0, 3)).toEqual([
      ['your level', 'fresh'],
      ['cpu skill', '2'],
      ['even it out', 'off'],
    ]);
    expect(rt.panel?.cursor).toBe(2);
    tap(rt, 'pause');
    expect(rt.panel?.id).toBe('title');
  });

  it('sets up local versus with a level per player, and keeps the picks for the session unsaved', async () => {
    const { rt } = boot(await realStore(), { save: SEEN });
    tap(rt, 'down');
    tap(rt, 'down');
    tap(rt, 'down');
    tap(rt, 'confirm');
    tap(rt, 'down');
    tap(rt, 'right');
    expect(rows(rt)?.slice(0, 3)).toEqual([
      ['player 1', 'chill'],
      ['player 2', 'fresh'],
      ['even it out', 'on'],
    ]);
    tap(rt, 'pause');
    tap(rt, 'down');
    tap(rt, 'down');
    tap(rt, 'down');
    tap(rt, 'confirm');
    expect(rows(rt)?.[1]).toEqual(['player 2', 'fresh']);
    expect(eventsOf(rt, 'save.written')).toHaveLength(0);
  });

  it('starts a first-to-3 match against the cpu at the picked difficulty and the saved pace', async () => {
    const save = { ...SEEN, settings: { ...SEEN.settings, pace: 'modern' as const } };
    const { rt, audio } = boot(await realStore(), { save });
    tap(rt, 'down');
    tap(rt, 'confirm');
    tap(rt, 'right');
    for (let moves = 0; selected(rt) !== 'start' && moves < 5; moves++) tap(rt, 'down');
    tap(rt, 'confirm');

    expect(rt.scene).toBe('play');
    expect(rt.panel).toBeNull();
    expect(rt.match?.config).toMatchObject({ mode: 'versus', winsNeeded: 3, evenItOut: true, pace: 'modern' });
    expect(rt.match?.handicaps).toEqual([
      { level: 4, speed: 'low' },
      { level: 4, speed: 'low' },
    ]);
    expect(rt.seats).toEqual([
      { name: 'you', kind: 'human' },
      { name: 'cpu', kind: 'cpu' },
    ]);
    expect(audio.tracks.at(-1)).toBe('a');
  });

  it('lets the cpu seat lock pieces with no input', async () => {
    const rt = await launch('?mode=cpu&skill=5');
    rt.step.advance(300);
    expect(cpuLocks(rt)).toBeGreaterThan(0);
  });

  it('puts the cpu on both boards for ?mode=demo, so seat 0 steers its pieces with no input', async () => {
    const { rt, audio } = boot(await realStore(), { save: SEEN, scene: 'play', search: '?mode=demo&skill=5' });
    expect(rt.seats).toEqual([
      { name: 'cpu 1', kind: 'cpu' },
      { name: 'cpu 2', kind: 'cpu' },
    ]);
    rt.step.advance(600);
    expect(audio.events.filter((e) => e.type.startsWith('piece.'))).toEqual([]);
    const seat0 = rt.events.all().flatMap((e) => (e.type === 'move.settled' && e.seat === 0 ? [e.record] : []));
    expect(seat0.length).toBeGreaterThan(2);
    expect(seat0.some((record) => record.col !== 3 || record.orientation !== seat0[0]?.orientation)).toBe(true);
  });

  it('gives the alt keys to seat 0 and the main keys to seat 1 on one keyboard', async () => {
    const rt = await launch('?mode=local');
    expect(rt.seats.map((seat) => seat.name)).toEqual(['player 1', 'player 2']);
    expect(columns(rt)).toEqual([3, 3]);
    tap(rt, 'altLeft');
    expect(columns(rt)).toEqual([2, 3]);
    tap(rt, 'right');
    expect(columns(rt)).toEqual([2, 4]);
  });

  it('lets either key set steer the pair in solo', async () => {
    const { rt } = boot(await realStore(), { save: SEEN, scene: 'play' });
    tap(rt, 'altLeft');
    tap(rt, 'left');
    expect(columns(rt)).toEqual([1]);
  });

  it('shows the result 60 ticks after a game ends, and confirm starts the next game on new boards', async () => {
    const rt = await launch();
    const firstBoard = rt.match?.seats[1]?.config.boardSeed;
    finishGame(rt);
    expect(rt.match?.wins).toEqual([1, 0]);
    rt.step.advance(59);
    expect(rt.panel).toBeNull();
    rt.step.advance(1);
    expect(rt.panel).toMatchObject({ id: 'gameResult', title: 'you win' });
    expect(rt.panel?.stats[0]).toEqual({ label: 'games', value: '1 - 0' });

    tapThroughHold(rt, 'rotateCcw', () => expect(rt.panel?.id).toBe('gameResult'));
    expect(rt.panel).toBeNull();
    expect(rt.match).toMatchObject({ status: 'playing', game: 1, wins: [1, 0] });
    expect(rt.match?.seats[1]?.config.boardSeed).not.toBe(firstBoard);
  });

  it("raises the winner's level one step with even it out on, and leaves it with it off", async () => {
    const on = await launch();
    finishGameToPanel(on);
    expect(on.panel?.stats).toEqual([
      { label: 'games', value: '1 - 0' },
      { label: 'you next', value: 'level 4, low' },
      { label: 'cpu next', value: 'level 1, low' },
    ]);
    tap(on, 'confirm');
    expect(on.match?.handicaps).toEqual([
      { level: 4, speed: 'low' },
      { level: 1, speed: 'low' },
    ]);

    // From the title: versus cpu, even it out off, start.
    const off = boot(await realStore(), { save: SEEN, search: '?setup=oneTriangle' }).rt;
    tap(off, 'down');
    tap(off, 'confirm');
    tap(off, 'down');
    tap(off, 'down');
    tap(off, 'right');
    tap(off, 'down');
    tap(off, 'confirm');
    finishGameToPanel(off);
    expect(off.panel?.stats).toEqual([{ label: 'games', value: '1 - 0' }]);
    tap(off, 'confirm');
    expect(off.match?.handicaps).toEqual([
      { level: 1, speed: 'low' },
      { level: 1, speed: 'low' },
    ]);
  });

  it('shows match over on the third win, and a rematch starts at 0 to 0 on a new seed at the starting levels', async () => {
    const rt = await launch();
    const firstSeed = rt.match?.config.seed;
    for (let game = 0; game < 2; game++) {
      finishGameToPanel(rt);
      expect(rt.panel?.id).toBe('gameResult');
      tap(rt, 'confirm');
    }
    finishGameToPanel(rt);
    expect(rt.match).toMatchObject({ status: 'over', winner: 0, wins: [3, 0] });
    expect(rt.panel).toMatchObject({ id: 'matchOver', title: 'you win the match' });
    expect(rt.panel?.items.map((item) => item.label)).toEqual(['rematch', 'change setup', 'title']);

    tap(rt, 'confirm');
    expect(rt.panel).toBeNull();
    expect(rt.match).toMatchObject({ status: 'playing', game: 0, wins: [0, 0] });
    expect(rt.match?.config.seed).not.toBe(firstSeed);
    expect(rt.match?.handicaps).toEqual([
      { level: 1, speed: 'low' },
      { level: 1, speed: 'low' },
    ]);
  });

  it('stops both seats while paused', async () => {
    const rt = await launch('?mode=cpu&skill=5');
    rt.step.advance(30);
    tap(rt, 'pause');
    expect(rt.panel?.id).toBe('pause');
    const before = hashes(rt);
    const ticks = rt.match?.seats.map((seat) => seat.tick);
    rt.step.advance(120);
    expect(rt.match?.seats.map((seat) => seat.tick)).toEqual(ticks);
    expect(hashes(rt)).toEqual(before);
    tap(rt, 'pause');
    expect(rt.match?.seats.map((seat) => seat.tick)).toEqual(ticks?.map((tick) => tick + 1));
  });

  it('never writes a best score, whether you win the match or lose it', async () => {
    for (const [setup, winner] of [
      ['oneTriangle', 0],
      ['nearFull', 1],
    ] as const) {
      const rt = await launch(`?mode=cpu&setup=${setup}`);
      for (let game = 0; game < 3; game++) {
        finishGameToPanel(rt);
        if (game < 2) tap(rt, 'confirm');
      }
      await settled(rt);
      expect(rt.match).toMatchObject({ status: 'over', winner });
      expect(rt.panel?.id).toBe('matchOver');
      expect(eventsOf(rt, 'save.written')).toHaveLength(0);
      expect(rt.save?.solo.best).toEqual({});
    }
  });

  it("sends the audio only your board's events and the game's ending, never the cpu's moves", async () => {
    const { rt, audio } = boot(await realStore(), { save: SEEN, scene: 'play', search: '?mode=cpu&skill=5' });
    rt.step.advance(300);
    expect(cpuLocks(rt)).toBeGreaterThan(0);
    const heard = audio.events.filter((e) => e.type.startsWith('piece.'));
    expect(heard.filter((e) => e.seat === 1)).toEqual([]);
    expect(heard.filter((e) => e.seat === 0).map((e) => e.type)).toContain('piece.spawned');
  });

  it('hears a game the cpu won end, but not the cpu board starting', async () => {
    const { rt, audio } = boot(await realStore(), { save: SEEN, scene: 'play', search: '?mode=cpu&setup=nearFull' });
    finishGame(rt);
    expect(audio.events.filter((e) => e.type === 'game.ended')).toMatchObject([{ seat: 1, winner: 1 }]);
    expect(audio.events.filter((e) => e.type === 'level.started').map((e) => e.seat)).toEqual([0]);
  });

  it('launches versus cpu in place of local versus on a touch device, with a warning', async () => {
    const { rt } = boot(await realStore(), { save: SEEN, scene: 'play', search: '?mode=local', touch: true });
    expect(rt.seats.map((seat) => seat.kind)).toEqual(['human', 'cpu']);
    expect(logged.map((entry) => `${entry.level} ${entry.message}`)).toEqual([
      'warn ?mode=local needs a keyboard for two players; this touch device gets versus cpu',
    ]);
  });

  it('reaches the same hashes on both seats from the same seed and input', async () => {
    const play = async () => {
      const rt = await launch('?mode=cpu');
      hold(rt, 'left', 20);
      hold(rt, 'down', 40);
      tap(rt, 'rotateCw');
      hold(rt, 'right', 30);
      rt.step.advance(208);
      return rt;
    };
    const first = await play();
    const second = await play();
    expect(first.match?.tick).toBe(300);
    expect(cpuLocks(first)).toBeGreaterThan(0);
    expect(hashes(second)).toEqual(hashes(first));
  });
});
