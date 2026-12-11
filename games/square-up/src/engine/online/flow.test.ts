/**
 * Versus online through two real runtimes, the real client and session, on the in-memory room: a
 * host who creates a room and a guest who types its code or opens its link. The input module is
 * shared, so keys are sent only while their page ticks. The page ports are in memory.
 */
import 'fake-indexeddb/auto';
import { configureLogging } from '@arcade/core';
import { createMemoryRoom, type MemoryRoom } from '@arcade/online';
import type { CreateRoomResult, LinkShared } from '@arcade/online/browser';
import { createSaveStore } from '@arcade/save';
import type { GameContext } from '@arcade/shell';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { Playfield } from '../../logic/playfield.ts';
import { NEW_GAME, SAVE_VERSION, type SaveData, SaveSchema } from '../../logic/save.ts';
import type { ClientCloseReason } from '../../net/contracts.ts';
import type { AudioPort } from '../audio/index.ts';
import { debugSummary } from '../debug.ts';
import { onlineBanner } from '../flow/online-step.ts';
import { type Action, input } from '../input.ts';
import { Runtime } from '../runtime.ts';
import { displayOrder } from './display-order.ts';
import type { OnlinePorts } from './ports.ts';

const CODE = 'KQMR';
const SAVE: SaveData = { ...NEW_GAME, settings: { ...NEW_GAME.settings, tutorialSeen: true, difficulty: 'chill' } };

const SILENT: AudioPort = { onEvents() {}, setTrack() {}, setIntensity() {}, setMuted() {}, dispose() {} };

let stores = 0;

/** Page ports over one memory room: creating gives `CODE`, any other code is unknown. */
function memoryPorts(room: MemoryRoom, created: CreateRoomResult = { ok: true, code: CODE }) {
  let roomInUrl: string | null = null;
  return {
    connect: (code) => (code === CODE ? room.connect() : refused('unknown-room')),
    createRoom: async () => created,
    shareLink: async (): Promise<LinkShared> => 'copied',
    canShareLink: (): boolean => false,
    setRoomInUrl: (code) => {
      roomInUrl = code;
    },
    get roomInUrl() {
      return roomInUrl;
    },
    seed: () => 99,
  } satisfies OnlinePorts & { readonly roomInUrl: string | null };
}

/** A connection the room refused for `reason`. */
function refused(reason: ClientCloseReason) {
  const events = [{ kind: 'closed' as const, reason }];
  return { send() {}, poll: () => events.splice(0), close() {} };
}

/** A runtime whose scenes come up at once, on `ports`, opened at `search`. */
async function boot(ports: OnlinePorts, search = '', touch = false): Promise<Runtime> {
  const ctx = {
    container: {},
    manifest: { id: 'square-up-online-test', title: 'Square Up', orientation: 'portrait' },
    params: { seed: 1, scene: null, debug: false, testMode: true },
    reportError: () => {},
    notice: () => {},
  } as unknown as GameContext;
  const saves = await createSaveStore<SaveData>({
    gameId: `online-${stores++}`,
    version: SAVE_VERSION,
    schema: SaveSchema,
  });
  const rt: Runtime = new Runtime({
    ctx,
    saves,
    save: SAVE,
    audio: SILENT,
    search,
    touch,
    online: ports,
    startScene: (scene) => rt.entered(scene),
  });
  rt.start();
  return rt;
}

const itemIndex = (rt: Runtime, id: string) => rt.panel?.items.findIndex((item) => item.id === id) ?? -1;

/** Taps item `id` on `rt`'s panel; it acts on the runtime's next tick. */
function tap(rt: Runtime, id: string): void {
  const panel = rt.panel;
  const index = itemIndex(rt, id);
  if (!panel || index < 0) throw new Error(`no ${id} on the ${panel?.id} panel: ${panel?.items.map((i) => i.id)}`);
  rt.press(index, panel.id);
}

const label = (rt: Runtime, id: string) => rt.panel?.items[itemIndex(rt, id)]?.label;
const session = (rt: Runtime) => rt.online?.client?.view.session ?? null;
const localBoard = (rt: Runtime) => rt.match?.seats[session(rt)?.localSeat ?? 0] as Playfield;

function press(rt: Runtime, action: Action): void {
  input.inject(action, true);
  rt.step.advance(1);
  input.inject(action, false);
  rt.step.advance(1);
}

/** The real input's browser listeners, driven on a window EventTarget in Node. */
function mountKeyboard(rt: Runtime) {
  const page = Object.assign(new EventTarget(), { matchMedia: () => ({ matches: false }) });
  vi.stubGlobal('window', page);
  input.mount(rt.ctx.container);
  return {
    key(code: string, key: string) {
      page.dispatchEvent(Object.assign(new Event('keydown', { cancelable: true }), { code, key }));
      page.dispatchEvent(Object.assign(new Event('keyup'), { code, key }));
    },
    paste(text: string) {
      page.dispatchEvent(
        Object.assign(new Event('paste', { cancelable: true }), { clipboardData: { getData: () => text } }),
      );
    },
  };
}

function openJoin(rt: Runtime): void {
  tap(rt, 'versusOnline');
  rt.step.advance(1);
  tap(rt, 'join');
  rt.step.advance(1);
}

/** Two runtimes on one room, the host first. */
async function createPair(touch = false) {
  const room = createMemoryRoom(() => 1);
  const hostPage = memoryPorts(room);
  const guestPage = memoryPorts(room);
  const host = await boot(hostPage, '', touch);
  let guest: Runtime | null = null;
  let guestHolds = false;

  /** One tick on each page, then the room delivers. Down is held only while the guest ticks. */
  function step(): void {
    host.step.advance(1);
    if (guest) {
      input.inject('down', guestHolds);
      guest.step.advance(1);
      input.inject('down', false);
    }
    room.deliver();
  }

  function runUntil(done: () => boolean, cap: number, what: string): void {
    for (let i = 0; i < cap; i++) {
      if (done()) return;
      step();
    }
    const at = [host, guest].map((rt) => `${rt?.scene}/${rt?.panel?.id}/${session(rt as Runtime)?.status}`);
    throw new Error(`${what}: not reached in ${cap} ticks; pages at ${at.join(', ')}`);
  }

  return {
    room,
    host,
    hostPage,
    guestPage,
    get guest(): Runtime {
      if (!guest) throw new Error('no guest yet: call join()');
      return guest;
    },
    step,
    runUntil,
    holdDown(held: boolean) {
      guestHolds = held;
    },
    async join(search = `?room=${CODE}`) {
      guest = await boot(guestPage, search);
    },
  };
}

type Pair = Awaited<ReturnType<typeof createPair>>;

/** The host taps versus online and create room; returns once the room panel shows its code. */
async function hostCreates(pair: Pair): Promise<void> {
  pair.host.step.advance(1);
  tap(pair.host, 'versusOnline');
  pair.step();
  tap(pair.host, 'create');
  pair.step();
  await vi.waitFor(() => expect(pair.host.online?.creation.waiting).toBe(false));
  pair.runUntil(() => pair.host.online?.client?.view.status === 'lobby', 20, 'host in the lobby');
}

/** Both in the room, both ready, the host starts; returns once both are on the play scene. */
async function startMatch(pair: Pair): Promise<void> {
  await hostCreates(pair);
  await pair.join();
  const players = (rt: Runtime) => rt.online?.client?.view.lobby.peers.length ?? 0;
  pair.runUntil(() => players(pair.host) === 2 && players(pair.guest) === 2, 20, 'both in the room');
  tap(pair.host, 'ready');
  tap(pair.guest, 'ready');
  pair.runUntil(() => pair.host.online?.client?.view.lobby.canStart === true, 20, 'start pressable');
  tap(pair.host, 'start');
  pair.runUntil(() => pair.host.scene === 'play' && pair.guest.scene === 'play', 20, 'both playing');
}

/** The guest holds down until a result panel is up on both pages. */
function guestTopsOut(pair: Pair, panel: 'gameResult' | 'matchOver'): void {
  pair.holdDown(true);
  pair.runUntil(() => localBoard(pair.guest).phase === 'toppedOut', 2000, 'guest topped out');
  pair.holdDown(false);
  pair.runUntil(() => pair.host.panel?.id === panel && pair.guest.panel?.id === panel, 400, `${panel} on both`);
}

/** Both ask for the next game once the result panel takes input; returns when both play again. */
function nextGame(pair: Pair): void {
  for (let i = 0; i < 30; i++) pair.step();
  tap(pair.host, 'nextGame');
  tap(pair.guest, 'nextGame');
  pair.runUntil(() => pair.host.panel === null && pair.guest.panel === null, 40, 'next game on both');
}

beforeEach(() => configureLogging(() => {}));
afterEach(() => {
  input.inject('down', false);
  input.destroy();
  input.setTextEntry(false);
  vi.unstubAllGlobals();
});

describe('versus online between two runtimes', () => {
  it('creating a room shows the invite and sets the address bar, then leaving clears it', async () => {
    const pair = await createPair();
    await hostCreates(pair);

    expect(pair.host.scene).toBe('menu');
    expect(pair.host.panel).toMatchObject({
      id: 'room',
      title: 'invite a friend',
      codeTiles: { cells: [...CODE], selected: null },
      stats: [
        { label: 'you', value: 'chill' },
        { label: 'friend', value: 'not here yet' },
      ],
      cursor: 0,
    });
    expect(pair.hostPage.roomInUrl).toBe(CODE);
    tap(pair.host, 'leave');
    pair.step();
    expect(pair.host.panel?.id).toBe('title');
    expect(pair.hostPage.roomInUrl).toBeNull();
  });

  it('typing the host code and confirming twice connects and sets the guest address bar', async () => {
    const pair = await createPair();
    await hostCreates(pair);
    await pair.join('');
    openJoin(pair.guest);
    input.injectText(CODE.toLowerCase());
    press(pair.guest, 'confirm');
    expect(debugSummary(pair.guest, 'ok')).toMatchObject({
      panel: 'join',
      online: { join: { code: CODE, focus: { item: 'join' } } },
    });
    expect(pair.guestPage.roomInUrl).toBeNull();
    press(pair.guest, 'confirm');
    expect(pair.guest.panel).toMatchObject({ id: 'room', title: 'joining room' });
    expect(pair.guestPage.roomInUrl).toBe(CODE);
    pair.runUntil(() => pair.guest.panel?.title === `room ${CODE}`, 20, 'guest in');
    expect(pair.guest.panel?.stats.map((stat) => stat.label)).toEqual(['you, not ready', 'rival, not ready']);
  });

  it('the guest opening the link replaces the invite with ready rows, and a blocked start explains why', async () => {
    const pair = await createPair();
    await hostCreates(pair);
    await pair.join();
    pair.runUntil(() => [pair.host, pair.guest].every((rt) => rt.panel?.title === `room ${CODE}`), 20, 'both');

    expect(pair.guest.panel).toMatchObject({ id: 'room', title: `room ${CODE}` });
    expect(pair.guestPage.roomInUrl).toBe(CODE);
    for (const rt of [pair.host, pair.guest]) {
      expect(rt.panel?.stats.map((stat) => stat.label)).toEqual(['you, not ready', 'rival, not ready']);
      expect(rt.panel?.items[rt.panel.cursor]?.id).toBe('ready');
    }
    // Only the host has the match options and start.
    expect(pair.host.panel?.items.map((item) => item.id)).toEqual([
      'ready',
      'level',
      'pace',
      'evenItOut',
      'start',
      'leave',
    ]);
    expect(pair.guest.panel?.items.map((item) => item.id)).toEqual(['ready', 'level', 'leave']);

    tap(pair.host, 'ready');
    pair.step();
    tap(pair.host, 'start');
    for (let i = 0; i < 5; i++) pair.step();
    expect(pair.host.panel?.items[itemIndex(pair.host, 'start')]).toEqual({
      id: 'start',
      label: 'start',
      value: 'rival not ready',
    });
    expect(pair.host.panel?.message).toBe('rival not ready');
    expect(pair.room.phase).toBe('lobby');
    expect([pair.host.scene, pair.guest.scene]).toEqual(['menu', 'menu']);
  });

  it.each([
    { outcome: 'copied', touch: false, action: 'copy invite link', message: 'link copied: paste it to your friend' },
    { outcome: 'shared', touch: true, action: 'share invite link', message: 'link shared' },
    { outcome: 'failed', touch: true, action: 'share invite link', message: 'could not copy: read them the code' },
  ] as const)('an invite $outcome shows the result on the room panel', async ({ outcome, touch, action, message }) => {
    const pair = await createPair(touch);
    pair.hostPage.canShareLink = () => touch;
    pair.hostPage.shareLink = async () => outcome;
    await hostCreates(pair);
    expect(label(pair.host, 'copy')).toBe(action);
    tap(pair.host, 'copy');
    pair.step();
    await vi.waitFor(() => expect(pair.host.online?.copy.waiting).toBe(false));
    pair.step();

    expect(pair.host.panel?.message).toBe(message);
  });

  it('typing skips I, O, digits and punctuation, uppercases letters and lets Backspace replace a letter', async () => {
    const rt = await boot(memoryPorts(createMemoryRoom()));
    const keyboard = mountKeyboard(rt);
    openJoin(rt);
    for (const [code, key] of [
      ['KeyK', 'k'],
      ['KeyI', 'I'],
      ['KeyO', 'o'],
      ['Digit9', '9'],
      ['Comma', ','],
      ['KeyM', 'm'],
    ] as const) {
      keyboard.key(code, key);
    }
    rt.step.advance(1);
    expect(rt.panel?.codeTiles).toEqual({ cells: ['K', 'M', '', ''], selected: 2 });
    keyboard.key('Backspace', 'Backspace');
    keyboard.key('KeyR', 'r');
    rt.step.advance(1);
    expect(rt.panel?.codeTiles).toEqual({ cells: ['K', 'R', '', ''], selected: 2 });
  });

  it('pasted text is typed into the tiles and a pasted room link replaces all four', async () => {
    const rt = await boot(memoryPorts(createMemoryRoom()));
    const keyboard = mountKeyboard(rt);
    openJoin(rt);
    keyboard.paste('k-i0m!');
    rt.step.advance(1);
    expect(rt.panel?.codeTiles).toEqual({ cells: ['K', 'M', '', ''], selected: 2 });
    keyboard.paste('https://arcade.steamfield.io/games/square-up/?room=kqmr');
    rt.step.advance(1);
    expect(rt.panel?.codeTiles).toEqual({ cells: [...CODE], selected: 3 });
    keyboard.key('Space', ' ');
    rt.step.advance(1);
    expect(rt.panel).toMatchObject({ id: 'join', cursor: 0, codeTiles: { cells: [...CODE], selected: null } });
  });

  it.each([
    { row: 0, kind: 'typing', cells: ['K', 'Q', 'M', 'T'], edit: (keyboard) => keyboard.key('KeyT', 't') },
    {
      row: 1,
      kind: 'Backspace',
      cells: ['K', 'Q', 'M', ''],
      edit: (keyboard) => keyboard.key('Backspace', 'Backspace'),
    },
    {
      row: 1,
      kind: 'paste',
      cells: ['W', 'X', 'Y', 'Z'],
      edit: (keyboard) => keyboard.paste('https://arcade.steamfield.io/games/square-up/?room=wxyz'),
    },
  ] satisfies {
    row: number;
    kind: string;
    cells: string[];
    edit: (keyboard: ReturnType<typeof mountKeyboard>) => void;
  }[])('$kind edits the tiles with focus on row $row', async ({ row, cells, edit }) => {
    const rt = await boot(memoryPorts(createMemoryRoom()));
    const keyboard = mountKeyboard(rt);
    openJoin(rt);
    keyboard.paste(CODE);
    rt.step.advance(1);
    press(rt, 'confirm');
    if (row === 1) press(rt, 'down');
    expect(rt.panel).toMatchObject({ id: 'join', cursor: row, codeTiles: { cells: [...CODE], selected: null } });

    edit(keyboard);
    rt.step.advance(1);

    expect(rt.panel).toMatchObject({ id: 'join', cursor: -1, codeTiles: { cells, selected: 3 } });
  });

  it('the d-pad steps letters and moves focus, and a tap selects an empty tile', async () => {
    const rt = await boot(memoryPorts(createMemoryRoom()), '', true);
    openJoin(rt);
    expect(rt.panel?.message).toBe('up and down pick a letter, left and right move');
    press(rt, 'up');
    press(rt, 'right');
    press(rt, 'down');
    rt.press(5, 'join'); // Two item targets, then four tile targets.
    rt.step.advance(1);
    expect(rt.panel?.codeTiles).toEqual({ cells: ['A', 'Z', '', ''], selected: 3 });
    press(rt, 'left');
    expect(rt.panel?.codeTiles?.selected).toBe(2);
    press(rt, 'right');
    press(rt, 'right');
    expect(rt.panel).toMatchObject({ cursor: 0, codeTiles: { selected: null } });
    press(rt, 'up');
    expect(rt.panel).toMatchObject({ cursor: -1, codeTiles: { selected: 3 } });
  });

  it('confirming join with an incomplete code keeps focus on the first empty tile and never connects', async () => {
    const page = memoryPorts(createMemoryRoom());
    const rt = await boot(page);
    openJoin(rt);
    input.injectText('KM');
    rt.step.advance(1);
    rt.press(5, 'join');
    rt.step.advance(1);
    tap(rt, 'join');
    rt.step.advance(1);
    expect(rt.panel).toMatchObject({
      id: 'join',
      message: 'enter all four letters',
      cursor: -1,
      codeTiles: { cells: ['K', 'M', '', ''], selected: 2 },
    });
    expect(rt.online?.client).toBeNull();
    expect(page.roomInUrl).toBeNull();
  });

  it('leaving code entry restores letter keys when a player starts a solo run', async () => {
    const rt = await boot(memoryPorts(createMemoryRoom()));
    const keyboard = mountKeyboard(rt);
    openJoin(rt);
    keyboard.key('Escape', 'Escape');
    rt.step.advance(1);
    expect(rt.panel?.id).toBe('online');
    tap(rt, 'back');
    rt.step.advance(1);
    tap(rt, 'solo');
    rt.step.advance(1);
    tap(rt, 'chill');
    rt.step.advance(1);
    const before = localBoard(rt).active?.placement.col;
    if (before === undefined) throw new Error('no pair to move');
    keyboard.key('KeyD', 'd');
    rt.step.advance(1);
    expect(rt.panel).toBeNull();
    expect(localBoard(rt).active?.placement.col).toBe(before + 1);
  });

  it('both enter play with their own board first, and the boards agree', async () => {
    const pair = await createPair();
    await startMatch(pair);

    expect(pair.host.seats.map((seat) => seat.name)).toEqual(['you', 'rival']);
    expect(pair.guest.seats.map((seat) => seat.name)).toEqual(['rival', 'you']);
    expect(displayOrder(pair.host.seats)).toEqual([0, 1]);
    expect(displayOrder(pair.guest.seats)).toEqual([1, 0]);
    expect(pair.host.match?.config.seed).toBe(99);
    expect(pair.guest.match?.config.seed).toBe(99);
  });

  it('a game ends with the same result on both, and the next game waits for both to ask', async () => {
    const pair = await createPair();
    await startMatch(pair);
    guestTopsOut(pair, 'gameResult');

    // Even it out is on by default, so the winner's next level moved up, the same on both screens.
    expect(pair.host.panel).toMatchObject({
      title: 'you win',
      stats: [
        { label: 'games', value: '1 - 0' },
        { label: 'you next', value: 'level 4, low' },
        { label: 'rival next', value: 'level 1, low' },
      ],
    });
    expect(pair.guest.panel).toMatchObject({
      title: 'rival wins',
      stats: [
        { label: 'games', value: '0 - 1' },
        { label: 'you next', value: 'level 1, low' },
        { label: 'rival next', value: 'level 4, low' },
      ],
    });

    for (let i = 0; i < 30; i++) pair.step();
    tap(pair.host, 'nextGame');
    for (let i = 0; i < 10; i++) pair.step();
    expect(label(pair.host, 'nextGame')).toBe('waiting for rival');
    expect(session(pair.host)?.status).toBe('between');

    tap(pair.guest, 'nextGame');
    pair.runUntil(() => pair.host.panel === null && pair.guest.panel === null, 40, 'next game on both');
    expect([session(pair.host)?.game, session(pair.guest)?.game]).toEqual([1, 1]);
  });

  it('three wins show match over on both, and rematch takes both back to the room unready', async () => {
    const pair = await createPair();
    await startMatch(pair);
    guestTopsOut(pair, 'gameResult');
    nextGame(pair);
    guestTopsOut(pair, 'gameResult');
    nextGame(pair);
    guestTopsOut(pair, 'matchOver');

    expect(pair.host.panel).toMatchObject({ title: 'you win the match', stats: [{ value: '3 - 0' }] });
    expect(pair.guest.panel).toMatchObject({ title: 'rival wins the match', stats: [{ value: '0 - 3' }] });

    for (let i = 0; i < 30; i++) pair.step();
    tap(pair.host, 'rematch');
    tap(pair.guest, 'rematch');
    pair.runUntil(() => pair.host.panel?.id === 'room' && pair.guest.panel?.id === 'room', 20, 'both in the room');
    pair.runUntil(() => pair.host.panel?.title === `room ${CODE}`, 20, 'guest back in the host panel');
    expect([pair.host.scene, pair.guest.scene]).toEqual(['menu', 'menu']);
    for (const rt of [pair.host, pair.guest]) {
      expect(rt.panel?.stats.map((stat) => stat.label)).toEqual(['you, not ready', 'rival, not ready']);
    }
  });

  it('a player leaving mid-match shows the other a win, then the room', async () => {
    const pair = await createPair();
    await startMatch(pair);
    pair.guest.togglePause();
    pair.step();
    expect(pair.guest.panel?.id).toBe('pause');
    tap(pair.guest, 'leave');
    pair.step();
    expect(pair.guest.panel?.id).toBe('title');
    expect(pair.guest.panel?.message).toBeUndefined();

    pair.runUntil(() => pair.host.panel?.id === 'matchOver', 100, 'match over on the host');
    expect(pair.host.panel).toMatchObject({ title: 'you win the match', message: 'your rival left' });
    expect(label(pair.host, 'rematch')).toBe('back to room');

    for (let i = 0; i < 30; i++) pair.step();
    tap(pair.host, 'rematch');
    pair.step();
    expect(pair.host.panel).toMatchObject({
      id: 'room',
      title: 'invite a friend',
      stats: [
        { label: 'you', value: 'chill' },
        { label: 'friend', value: 'not here yet' },
      ],
    });
  });

  it('the pause panel leaves the match running', async () => {
    const pair = await createPair();
    await startMatch(pair);
    pair.host.togglePause();
    pair.step();
    const before = pair.host.match?.tick ?? 0;
    for (let i = 0; i < 20; i++) pair.step();

    expect(pair.host.panel?.id).toBe('pause');
    expect(pair.host.match?.tick).toBe(before + 20);
  });

  it('a hidden tab shows the strip on the other side, and showing it again clears it', async () => {
    const pair = await createPair();
    await startMatch(pair);
    pair.guest.suspend();
    pair.runUntil(() => onlineBanner(pair.host.online) !== null, 10, 'host hears the guest is away');
    expect(onlineBanner(pair.host.online)).toBe("rival's tab is hidden");
    expect(onlineBanner(pair.guest.online)).toBeNull();

    pair.guest.wake();
    pair.runUntil(() => onlineBanner(pair.host.online) === null, 10, 'host hears the guest is back');
  });

  it('boards out of sync send the side that sees it to the title, and give the other the match', async () => {
    const pair = await createPair();
    await startMatch(pair);
    // The host's copy of the guest's board loses a triangle, so the guest's next lock no longer matches.
    const replica = pair.host.match?.seats[1] as Playfield;
    replica.trianglesLeft -= 1;
    pair.holdDown(true);
    pair.runUntil(() => pair.host.panel?.id === 'title', 400, 'host on the title');

    expect(pair.host.panel?.message).toBe('the boards went out of sync');
    // Only the side whose replica failed knows why; the other hears that its rival left.
    pair.runUntil(() => pair.guest.panel?.id === 'matchOver', 200, 'match over on the guest');
    expect(pair.guest.panel).toMatchObject({ title: 'you win the match', message: 'your rival left' });
  });

  it('a room the service cannot create says so on the online panel', async () => {
    const host = await boot(memoryPorts(createMemoryRoom(), { ok: false, reason: 'quota' }));
    host.step.advance(1);
    tap(host, 'versusOnline');
    host.step.advance(1);
    tap(host, 'create');
    host.step.advance(1);
    await vi.waitFor(() => expect(host.online?.creation.waiting).toBe(false));
    host.step.advance(1);

    expect(host.panel).toMatchObject({ id: 'online', message: 'online play is full for today' });
  });

  it.each([
    ['unavailable', 'rooms are unavailable right now'],
    ['quota', 'online play is full for today'],
    ['lost', 'the connection was lost'],
    ['kicked', 'you were dropped from the room'],
  ] as const)('a connection closed for %s shows "%s" on the title', async (reason, sentence) => {
    const page = memoryPorts(createMemoryRoom());
    const ports: OnlinePorts = { ...page, connect: () => refused(reason) };
    const rt = await boot(ports, `?room=${CODE}`);
    expect(rt.panel).toMatchObject({ id: 'room', title: 'joining room' });
    rt.step.advance(1);

    expect(rt.scene).toBe('menu');
    expect(rt.panel).toMatchObject({ id: 'title', message: sentence });
    expect(page.roomInUrl).toBeNull();
  });

  it.each(['code', 'link'])(
    'a version refusal joining by %s keeps the code and lets the player edit it',
    async (method) => {
      const page = memoryPorts(createMemoryRoom());
      const rt = await boot({ ...page, connect: () => refused('version') }, method === 'link' ? `?room=${CODE}` : '');
      const keyboard = mountKeyboard(rt);
      if (method === 'code') {
        openJoin(rt);
        keyboard.paste(CODE);
        rt.step.advance(1);
        tap(rt, 'join');
        rt.step.advance(1);
      }
      expect(rt.panel).toMatchObject({ id: 'room', title: 'joining room' });
      expect(page.roomInUrl).toBe(CODE);
      rt.step.advance(1);

      expect(rt.panel).toMatchObject({
        id: 'join',
        message: 'that code is for another game or version',
        cursor: -1,
        codeTiles: { cells: [...CODE], selected: 3 },
      });
      expect(page.roomInUrl).toBeNull();
      expect(rt.online?.client).toBeNull();

      keyboard.key('KeyT', 't');
      rt.step.advance(1);
      expect(rt.panel).toMatchObject({
        id: 'join',
        message: 'type the 4-letter code your friend sent',
        cursor: -1,
        codeTiles: { cells: ['K', 'Q', 'M', 'T'], selected: 3 },
      });
    },
  );

  it('a version refusal connecting to a newly created room still shows the reload notice on the title', async () => {
    const page = memoryPorts(createMemoryRoom());
    const rt = await boot({ ...page, connect: () => refused('version') });
    tap(rt, 'versusOnline');
    rt.step.advance(1);
    tap(rt, 'create');
    rt.step.advance(1);
    await vi.waitFor(() => expect(rt.online?.creation.waiting).toBe(false));
    rt.step.advance(1);

    expect(rt.panel).toMatchObject({ id: 'title', message: 'your game is a different version: reload' });
    expect(page.roomInUrl).toBeNull();
  });

  it('a version close after the guest reaches the lobby still shows the reload notice on the title', async () => {
    const pair = await createPair();
    await hostCreates(pair);
    await pair.join();
    pair.runUntil(() => pair.guest.panel?.title === `room ${CODE}`, 20, 'guest in');
    const seat = pair.guest.online?.client?.view.lobby.you;
    if (seat === undefined) throw new Error('guest has no room seat');
    pair.room.drop(seat, 'version');
    pair.room.deliver();
    pair.guest.step.advance(1);

    expect(pair.guest.panel).toMatchObject({ id: 'title', message: 'your game is a different version: reload' });
    expect(pair.guestPage.roomInUrl).toBeNull();
  });

  it('an unknown typed code returns to join with the code and notice and clears the address bar', async () => {
    const page = memoryPorts(createMemoryRoom());
    const rt = await boot(page);
    openJoin(rt);
    input.injectText('WXYZ');
    rt.step.advance(1);
    tap(rt, 'join');
    rt.step.advance(1);
    expect(rt.panel?.title).toBe('joining room');
    expect(page.roomInUrl).toBe('WXYZ');
    rt.step.advance(1);
    expect(rt.panel).toMatchObject({
      id: 'join',
      message: 'no room has that code',
      codeTiles: { cells: ['W', 'X', 'Y', 'Z'], selected: 3 },
    });
    expect(page.roomInUrl).toBeNull();
  });

  it.each(['code', 'link'])('a third browser joining by %s gets the full notice on the join panel', async (method) => {
    const pair = await createPair();
    await hostCreates(pair);
    await pair.join();
    pair.runUntil(() => pair.host.panel?.title === `room ${CODE}`, 20, 'guest in');
    const page = memoryPorts(pair.room);
    const third = await boot(page, method === 'link' ? `?room=${CODE}` : '');
    if (method === 'code') {
      openJoin(third);
      input.injectText(CODE);
      third.step.advance(1);
      tap(third, 'join');
      third.step.advance(1);
    }
    for (let i = 0; i < 5 && third.panel?.id !== 'join'; i++) {
      third.step.advance(1);
      pair.step();
    }

    expect(third.panel).toMatchObject({
      id: 'join',
      message: 'this room is full',
      codeTiles: { cells: [...CODE], selected: 3 },
    });
    expect(page.roomInUrl).toBeNull();
  });

  it('the rival leaving between games turns the result panel into match over', async () => {
    const pair = await createPair();
    await startMatch(pair);
    guestTopsOut(pair, 'gameResult');
    for (let i = 0; i < 30; i++) pair.step();
    tap(pair.host, 'nextGame');
    for (let i = 0; i < 10; i++) pair.step();
    expect(label(pair.host, 'nextGame')).toBe('waiting for rival');

    // The guest's network goes; the room tells the host it left.
    pair.room.drop(pair.guest.online?.client?.view.lobby.you ?? 0, 'lost');
    pair.runUntil(() => pair.host.panel?.id === 'matchOver', 100, 'match over on the host');

    expect(pair.host.panel).toMatchObject({ title: 'you win the match', message: 'your rival left' });
    expect(label(pair.host, 'rematch')).toBe('back to room');
  });

  it('a rival who never asks for the next game can be left, back to the title with the room closed', async () => {
    const pair = await createPair();
    await startMatch(pair);
    guestTopsOut(pair, 'gameResult');
    for (let i = 0; i < 30; i++) pair.step();
    tap(pair.host, 'nextGame');
    for (let i = 0; i < 600; i++) pair.step();
    expect(pair.host.panel).toMatchObject({ id: 'gameResult' });
    expect(label(pair.host, 'nextGame')).toBe('waiting for rival');

    const client = pair.host.online?.client;
    tap(pair.host, 'leave');
    pair.step();

    expect(pair.host.panel).toMatchObject({ id: 'title' });
    expect(pair.host.online).toBeNull();
    expect(client?.view.status).toBe('closed');
    pair.runUntil(() => pair.guest.panel?.id === 'matchOver', 100, 'match over on the guest');
    expect(pair.guest.panel).toMatchObject({ message: 'your rival left' });
  });

  it('loading a save while online leaves the room for the title', async () => {
    const pair = await createPair();
    await hostCreates(pair);
    const client = pair.host.online?.client;

    pair.host.loadSave(SAVE);

    expect(pair.host.panel?.id).toBe('title');
    expect(pair.host.online).toBeNull();
    expect(client?.view.status).toBe('closed');
  });

  it('pressing create room again while one is being created asks the service only once', async () => {
    let asked = 0;
    const room = createMemoryRoom();
    const ports: OnlinePorts = {
      ...memoryPorts(room),
      createRoom: async () => {
        asked += 1;
        return { ok: true, code: CODE };
      },
    };
    const host = await boot(ports);
    host.step.advance(1);
    tap(host, 'versusOnline');
    host.step.advance(1);
    tap(host, 'create');
    host.step.advance(1);
    tap(host, 'create');
    host.step.advance(1);
    await vi.waitFor(() => expect(host.online?.creation.waiting).toBe(false));
    host.step.advance(1);

    expect(asked).toBe(1);
    expect(host.online?.code).toBe(CODE);
    expect(host.panel?.id).toBe('room');
  });

  it('when the host leaves the room the guest becomes host and sees the invite', async () => {
    const pair = await createPair();
    await hostCreates(pair);
    await pair.join();
    pair.runUntil(() => pair.guest.panel?.title === `room ${CODE}`, 20, 'guest in');
    expect(itemIndex(pair.guest, 'start')).toBe(-1);

    tap(pair.host, 'leave');
    pair.runUntil(() => pair.guest.panel?.title === 'invite a friend', 20, 'guest promoted');

    expect(pair.guest.panel?.items.map((item) => item.id)).toEqual(['copy', 'level', 'pace', 'evenItOut', 'leave']);
    expect(pair.guest.panel?.stats.map((stat) => stat.label)).toEqual(['you', 'friend']);
    expect(pair.guestPage.roomInUrl).toBe(CODE);
  });

  it('a tap acts on the item it landed on when the panel is rebuilt with that row moved on the same tick', async () => {
    const pair = await createPair();
    await hostCreates(pair);
    await pair.join();
    pair.runUntil(() => pair.guest.panel?.title === `room ${CODE}`, 20, 'guest in');
    tap(pair.host, 'leave');
    pair.host.step.advance(1);
    pair.room.deliver();

    // Leave is the guest's third row; on this tick the guest becomes host and the third row is pace.
    expect(itemIndex(pair.guest, 'leave')).toBe(2);
    tap(pair.guest, 'leave');
    pair.guest.step.advance(1);

    expect(pair.guest.panel?.id).toBe('title');
    expect(pair.guest.online).toBeNull();
  });

  it('drops a second tap from the join panel while the room is connecting', async () => {
    const room = createMemoryRoom();
    const page = memoryPorts(room);
    const rt = await boot(page);
    openJoin(rt);
    input.injectText(CODE);
    rt.step.advance(1);
    const joinRow = itemIndex(rt, 'join');
    rt.press(joinRow, 'join');
    rt.step.advance(1);
    expect(rt.panel).toMatchObject({ id: 'room', title: 'joining room', items: [{ id: 'leave' }] });

    rt.press(joinRow, 'join'); // The view still has the join panel's tap zones.
    rt.step.advance(1);

    expect(rt.panel).toMatchObject({ id: 'room', title: 'joining room' });
    expect(page.roomInUrl).toBe(CODE);
    room.deliver();
    rt.step.advance(1);
    expect(rt.panel).toMatchObject({ id: 'room', title: 'invite a friend', codeTiles: { cells: [...CODE] } });
  });

  it('a tap on a room row the title no longer has, once the connection dropped, does nothing', async () => {
    const pair = await createPair();
    await hostCreates(pair);
    await pair.join();
    pair.runUntil(() => pair.host.panel?.title === `room ${CODE}`, 20, 'guest in');
    const leaveRow = itemIndex(pair.host, 'leave');
    pair.room.drop(pair.host.online?.client?.view.lobby.you ?? 0, 'lost');
    pair.host.press(leaveRow, 'room');
    pair.room.deliver();
    pair.host.step.advance(1);

    expect(pair.host.scene).toBe('menu');
    expect(pair.host.panel).toMatchObject({ id: 'title', cursor: 0, message: 'the connection was lost' });
    expect(pair.hostPage.roomInUrl).toBeNull();
  });

  it('a result panel ignores input for 30 ticks after it opens, as offline', async () => {
    const pair = await createPair();
    await startMatch(pair);
    pair.holdDown(true);
    pair.runUntil(() => localBoard(pair.guest).phase === 'toppedOut', 2000, 'guest topped out');
    pair.holdDown(false);
    pair.runUntil(() => pair.host.panel?.id === 'gameResult', 400, 'result on the host');

    for (let i = 0; i < 28; i++) pair.step();
    tap(pair.host, 'nextGame');
    pair.step();
    pair.step();
    expect(label(pair.host, 'nextGame')).toBe('next game');

    tap(pair.host, 'nextGame');
    pair.step();
    pair.step();
    expect(label(pair.host, 'nextGame')).toBe('waiting for rival');
  });

  it("the host's pace and even it out show on the guest's room panel as they change", async () => {
    const pair = await createPair();
    await hostCreates(pair);
    await pair.join();
    pair.runUntil(() => pair.guest.panel?.title === `room ${CODE}`, 20, 'guest in');
    expect(pair.guest.panel?.message).toBe("host's pick: classic pace, even it out on");

    tap(pair.host, 'pace');
    pair.step();
    tap(pair.host, 'evenItOut');
    pair.runUntil(() => pair.guest.panel?.message?.includes('off') === true, 20, 'options reach the guest');

    expect(pair.guest.panel?.message).toBe("host's pick: modern pace, even it out off");
  });
});
