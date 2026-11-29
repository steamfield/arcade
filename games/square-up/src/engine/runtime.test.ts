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

// Stand-ins for panels.ts, best.ts and tutorial.ts, which other lanes are building. Each follows
// its documented contract in as few lines as it takes. Delete these three mocks at the merge.
vi.mock('./panels.ts', async () => {
  const { DIFFICULTY_IDS } = await import('../logic/difficulty.ts');
  type Item = { id: string; label: string; value?: string; hint?: string };
  const item = (id: string, value?: string): Item => ({ id, label: id, ...(value !== undefined && { value }) });
  const panel = (id: string, title: string, items: Item[]) => ({ id, title, stats: [], items, cursor: 0 });
  const onOff = (on: boolean) => (on ? 'on' : 'off');
  const TRACKS = ['a', 'b', 'off'] as const;
  const cycle = (s: Settings, id: string, dir: number): Settings => {
    if (id === 'pace') return { ...s, pace: s.pace === 'classic' ? 'modern' : 'classic' };
    if (id === 'track') return { ...s, track: TRACKS[(TRACKS.indexOf(s.track) + dir + 3) % 3] ?? 'a' };
    const key = id as 'ghost' | 'sound' | 'reducedMotion' | 'highContrast';
    return { ...s, [key]: !s[key] };
  };
  const confirms: Record<string, Record<string, unknown>> = {
    title: { solo: { type: 'open', panel: 'difficulty' }, settings: { type: 'open', panel: 'settings' } },
    pause: { resume: { type: 'resume' }, retry: { type: 'retry' }, quit: { type: 'quit' } },
    levelClear: { next: { type: 'next' } },
    gameOver: { retry: { type: 'retry' }, difficulty: { type: 'open', panel: 'difficulty' }, title: { type: 'quit' } },
  };
  return {
    titlePanel: () => panel('title', 'square up', [item('solo'), item('settings')]),
    difficultyPanel: (save: SaveData) => ({
      ...panel(
        'difficulty',
        'pick a pace',
        DIFFICULTY_IDS.map((id) => ({ ...item(id), ...(save.solo.best[id] && { hint: 'best' }) })),
      ),
      cursor: DIFFICULTY_IDS.indexOf(save.settings.difficulty),
    }),
    settingsPanel: (s: Settings) =>
      panel('settings', 'settings', [
        item('pace', s.pace),
        item('ghost', onOff(s.ghost)),
        item('track', s.track),
        item('sound', onOff(s.sound)),
        item('reducedMotion', onOff(s.reducedMotion)),
        item('highContrast', onOff(s.highContrast)),
        item('tutorial'),
        item('back'),
      ]),
    pausePanel: () => panel('pause', 'paused', [item('resume'), item('retry'), item('quit')]),
    levelClearPanel: (r: { level: number; triangles: number; ticks: number }) => ({
      ...panel('levelClear', `level ${r.level} clear`, [item('next')]),
      stats: [
        { label: 'triangles', value: String(r.triangles) },
        { label: 'ticks', value: String(r.ticks) },
      ],
    }),
    gameOverPanel: (r: { score: number }, _best: unknown, isBest: boolean) => ({
      ...panel('gameOver', 'game over', [item('retry'), item('difficulty'), item('title')]),
      stats: [{ label: 'score', value: String(r.score) }],
      ...(isBest && { note: 'new best' }),
    }),
    tutorialPanel: (step: { prompt: string }) => panel('tutorial', step.prompt, [item('skip')]),
    moveCursor: (p: { cursor: number; items: Item[] }, delta: number) => ({
      ...p,
      cursor: (p.cursor + delta + p.items.length) % p.items.length,
    }),
    activate: (p: { id: string; cursor: number; items: Item[] }, s: Settings, dir: number) => {
      const id = p.items[p.cursor]?.id ?? '';
      if (p.id === 'settings') {
        if (id === 'back') return dir === 0 ? { type: 'open', panel: 'title' } : { type: 'none' };
        if (id === 'tutorial') return dir === 0 ? { type: 'tutorial' } : { type: 'none' };
        return { type: 'settings', settings: cycle(s, id, dir === 0 ? 1 : dir) };
      }
      if (dir !== 0) return { type: 'none' };
      if (p.id === 'difficulty') return { type: 'play', difficulty: id };
      return confirms[p.id]?.[id] ?? { type: 'none' };
    },
  };
});

vi.mock('../logic/best.ts', () => ({
  recordBest: (save: SaveData, result: { difficulty: 'chill'; score: number; level: number }) => {
    const before = save.solo.best[result.difficulty];
    const best = {
      score: Math.max(before?.score ?? 0, result.score),
      level: Math.max(before?.level ?? 0, result.level),
    };
    return {
      save: { ...save, solo: { best: { ...save.solo.best, [result.difficulty]: best } } },
      isBest: !before || result.score > before.score,
    };
  },
}));

vi.mock('../logic/tutorial.ts', async () => {
  const { createMatch, stepMatch } = await import('../logic/match.ts');
  const STEPS = ['move', 'line', 'chain', 'done'] as const;
  return {
    // A chill solo match whose step advances with each locked piece.
    createTutorial: (events: never) => ({
      match: createMatch(
        {
          mode: 'solo',
          seed: 5,
          pace: 'classic',
          seats: [{ level: 0, speed: 'low' }],
          winsNeeded: 1,
          evenItOut: false,
        },
        events,
      ),
      step: { id: 'move', prompt: 'move' },
    }),
    stepTutorial: (
      t: { match: ReturnType<typeof createMatch>; step: { id: string; prompt: string } },
      intent: never,
    ) => {
      stepMatch(t.match, [intent]);
      const id = STEPS[Math.min(t.match.seats[0]?.piecesLocked ?? 0, 3)] ?? 'done';
      t.step = { id, prompt: id === 'done' ? '' : id };
    },
  };
});

/** The hash `tests/smoke.spec.ts` pins for the same scripted run; change both together. */
const SCRIPTED_RUN_HASH = 2649878372;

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
}

interface Harness {
  rt: Runtime;
  audio: AudioCalls;
  gameErrors: string[];
  restyled: Settings[];
}

function boot(saves: SaveStore<SaveData>, { save = null, search = '', scene = null }: HarnessOptions = {}): Harness {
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
  for (const action of ['left', 'right', 'up', 'down', 'rotateCw', 'rotateCcw', 'confirm', 'pause'] as const) {
    input.inject(action, false);
  }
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

  it('sends Solo to the tutorial until it has been seen', async () => {
    const { rt, audio } = boot(await realStore());
    tap(rt, 'confirm');
    expect(rt.scene).toBe('play');
    expect(rt.panel).toMatchObject({ id: 'tutorial', title: 'move' });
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

  it('opens an item on a tap, on the next tick, and refuses an index that is not there', async () => {
    const { rt } = boot(await realStore());
    rt.press(1);
    expect(rt.panel?.id).toBe('title');
    rt.step.advance(1);
    expect(rt.panel?.id).toBe('settings');
    expect(() => rt.press(8)).toThrow('Runtime.press: no item 8 on the settings panel, which has 8');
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
    menu.press(0);
    menu.step.advance(1);
    expect(menu.scene).toBe('menu');
    expect(menu.panel).toMatchObject({ id: 'difficulty', cursor: 2 });
  });
});

describe('a level clear', () => {
  it('shows its panel 40 ticks after the board clears, and confirm starts the next level with the score kept', async () => {
    const { rt } = boot(await realStore(), { save: SEEN, scene: 'play', search: '?setup=oneTriangle' });
    input.inject('down', true);
    let ticks = 0;
    while (rt.match?.status === 'playing' && ticks++ < 200) rt.step.advance(1);
    input.inject('down', false);
    expect(rt.match?.status).toBe('between');
    const played = rt.match?.tick;

    rt.step.advance(39);
    expect(rt.panel).toBeNull();
    rt.step.advance(1);
    expect(rt.panel).toMatchObject({
      id: 'levelClear',
      title: 'level 1 clear',
      stats: [{ value: '1' }, { value: String(played) }],
    });

    tap(rt, 'confirm');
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

  it('shows game over after the grey-out and saves a first result once, as a new best', async () => {
    const saves = await realStore();
    const { rt } = boot(saves, { save: SEEN, scene: 'play', search: '?setup=nearFull' });
    topOut(rt);
    await settled(rt);
    expect(rt.panel).toMatchObject({ id: 'gameOver', note: 'new best' });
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
    tap(rt, 'confirm');
    expect(rt.panel).toBeNull();
    expect(rt.match).toMatchObject({ status: 'playing', handicaps: [{ level: 1, speed: 'low' }] });
    expect(rt.match?.seats[0]?.config.boardSeed).not.toBe(firstSeed);
  });
});

describe('settings', () => {
  async function openSettings(save: SaveData | null = null) {
    const saves = await realStore();
    const harness = boot(saves, { save });
    tap(harness.rt, 'down');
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

  it('plays the new track when the music changes, and mutes only with music and sound both off', async () => {
    const { rt, audio } = await openSettings();
    select(rt, 'track');
    tap(rt, 'right');
    expect(audio.tracks.at(-1)).toBe('b');
    tap(rt, 'right');
    expect(audio.tracks.at(-1)).toBeNull();
    expect(audio.muted).toEqual([false]);
    select(rt, 'sound');
    tap(rt, 'confirm');
    expect(audio.muted).toEqual([false, true]);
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
    tap(rt, 'down');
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
    const titles = new Set<string>();
    input.inject('down', true);
    for (let ticks = 0; rt.scene === 'play' && ticks < 2000; ticks++) {
      rt.step.advance(1);
      if (rt.panel?.id === 'tutorial') titles.add(rt.panel.title);
    }
    input.inject('down', false);
    await settled(rt);

    expect([...titles]).toEqual(['move', 'line', 'chain']);
    expect(rt.panel?.id).toBe('difficulty');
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

  it('can be shown again from settings', async () => {
    const { rt } = boot(await realStore(), { save: SEEN });
    tap(rt, 'down');
    tap(rt, 'confirm');
    for (let moves = 0; selected(rt) !== 'tutorial' && moves < 8; moves++) tap(rt, 'down');
    tap(rt, 'confirm');
    expect(rt.panel?.id).toBe('tutorial');
    rt.press(0);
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
    tap(rt, 'confirm');
    await settled(rt);
    const before = rt.match?.tick ?? 0;
    hold(rt, 'down', 30);

    expect(rt.match?.tick).toBe(before + 30);
    expect(rt.settings.difficulty).toBe('chill');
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
