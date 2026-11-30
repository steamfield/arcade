/**
 * Versus online through two real runtimes, the real client and session, on the in-memory room: a
 * host who creates a room and a guest who opens its link. Menus are worked by taps (each runtime's
 * own queue), and the one held key, down, is injected only while the guest ticks, since the input
 * module is shared. The page ports are in memory; every loop has a tick cap and fails on reaching it.
 */
import 'fake-indexeddb/auto';
import { configureLogging } from '@arcade/core';
import { createSaveStore } from '@arcade/save';
import type { GameContext } from '@arcade/shell';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { Playfield } from '../../logic/playfield.ts';
import { NEW_GAME, SAVE_VERSION, type SaveData, SaveSchema } from '../../logic/save.ts';
import type { ClientCloseReason } from '../../net/contracts.ts';
import { createMemoryRoom, type MemoryRoom } from '../../net/transport/memory.ts';
import type { CreateRoomResult } from '../../net/transport/websocket.ts';
import type { AudioPort } from '../audio/index.ts';
import { onlineBanner } from '../flow/online-step.ts';
import { input } from '../input.ts';
import { Runtime } from '../runtime.ts';
import { displayOrder } from './display-order.ts';
import type { LinkShared, OnlinePorts } from './ports.ts';

const CODE = 'KQMR';
const SAVE: SaveData = { ...NEW_GAME, settings: { ...NEW_GAME.settings, tutorialSeen: true, difficulty: 'chill' } };

const SILENT: AudioPort = { onEvents() {}, setTrack() {}, setIntensity() {}, setMuted() {}, dispose() {} };

let stores = 0;

/** Page ports over one memory room: creating gives `CODE`, any other code is unknown. */
function memoryPorts(room: MemoryRoom, created: CreateRoomResult = { ok: true, code: CODE }): OnlinePorts {
  return {
    connect: (code) => (code === CODE ? room.connect() : refused('unknown-room')),
    createRoom: async () => created,
    shareLink: async (): Promise<LinkShared> => 'copied',
    seed: () => 99,
  };
}

/** A connection the room refused for `reason`. */
function refused(reason: ClientCloseReason) {
  const events = [{ kind: 'closed' as const, reason }];
  return { send() {}, poll: () => events.splice(0), close() {} };
}

/** A runtime whose scenes come up at once, on `ports`, opened at `search`. */
async function boot(ports: OnlinePorts, search = ''): Promise<Runtime> {
  const ctx = {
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
    online: ports,
    startScene: (scene) => rt.entered(scene),
  });
  rt.start();
  return rt;
}

const itemIndex = (rt: Runtime, id: string) => rt.panel?.items.findIndex((item) => item.id === id) ?? -1;

/** Taps item `id` on `rt`'s panel; it acts on the runtime's next tick. */
function tap(rt: Runtime, id: string): void {
  const index = itemIndex(rt, id);
  if (index < 0) throw new Error(`no ${id} on the ${rt.panel?.id} panel: ${rt.panel?.items.map((i) => i.id)}`);
  rt.press(index);
}

const label = (rt: Runtime, id: string) => rt.panel?.items[itemIndex(rt, id)]?.label;
const session = (rt: Runtime) => rt.online?.client?.view.session ?? null;
const localBoard = (rt: Runtime) => rt.match?.seats[session(rt)?.localSeat ?? 0] as Playfield;

/** Two runtimes on one room, the host first. */
async function createPair() {
  const room = createMemoryRoom(() => 1);
  const host = await boot(memoryPorts(room));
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
      guest = await boot(memoryPorts(room), search);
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
  pair.runUntil(() => label(pair.host, 'start') === 'start', 20, 'start pressable');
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
});

describe('versus online between two runtimes', () => {
  it('creating a room shows its code and you in it', async () => {
    const pair = await createPair();
    await hostCreates(pair);

    expect(pair.host.scene).toBe('menu');
    expect(pair.host.panel).toMatchObject({ id: 'room', title: `room ${CODE}`, stats: [{ value: 'chill' }] });
    expect(pair.host.panel?.stats[0]?.label).toBe('you, not ready');
    expect(label(pair.host, 'start')).toBe('waiting for a player');
  });

  it('the room panel opens on your level, and the keys move down to ready and set it', async () => {
    const pair = await createPair();
    await hostCreates(pair);
    expect(pair.host.panel?.items[pair.host.panel.cursor]?.id).toBe('level');

    for (const action of ['down', 'confirm'] as const) {
      input.inject(action, true);
      pair.host.step.advance(1);
      input.inject(action, false);
      pair.step();
    }

    expect(pair.host.panel?.items[pair.host.panel.cursor]?.id).toBe('ready');
    expect(pair.host.panel?.stats[0]).toEqual({ label: 'you, ready', value: 'chill' });
  });

  it('the guest opening the link appears in both room panels, and start waits for both to be ready', async () => {
    const pair = await createPair();
    await hostCreates(pair);
    await pair.join();
    pair.runUntil(() => pair.host.panel?.stats.length === 2 && pair.guest.panel?.stats.length === 2, 20, 'both');

    expect(pair.guest.panel).toMatchObject({ id: 'room', title: `room ${CODE}` });
    for (const rt of [pair.host, pair.guest]) {
      expect(rt.panel?.stats.map((stat) => stat.label)).toEqual(['you, not ready', 'rival, not ready']);
    }
    // Only the host has the match options and start.
    expect(pair.host.panel?.items.map((item) => item.id)).toEqual([
      'level',
      'ready',
      'copy',
      'pace',
      'evenItOut',
      'start',
      'leave',
    ]);
    expect(pair.guest.panel?.items.map((item) => item.id)).toEqual(['level', 'ready', 'copy', 'leave']);

    tap(pair.host, 'ready');
    pair.step();
    tap(pair.host, 'start');
    for (let i = 0; i < 5; i++) pair.step();
    expect(label(pair.host, 'start')).toBe('waiting for ready');
    expect([pair.host.scene, pair.guest.scene]).toEqual(['menu', 'menu']);
  });

  it('copying the link says so on the room panel', async () => {
    const pair = await createPair();
    await hostCreates(pair);
    tap(pair.host, 'copy');
    pair.step();
    await vi.waitFor(() => expect(pair.host.online?.copy.waiting).toBe(false));
    pair.step();

    expect(pair.host.panel?.message).toBe('link copied');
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
    pair.runUntil(() => pair.host.panel?.stats.length === 2, 20, 'guest back in the host panel');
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
    expect(pair.host.panel).toMatchObject({ id: 'room', stats: [{ label: 'you, not ready' }] });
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
    ['full', 'this room is full'],
    ['unknown-room', 'no room has that code'],
    ['version', 'your game is a different version: reload'],
    ['unavailable', 'rooms are unavailable right now'],
    ['quota', 'online play is full for today'],
    ['lost', 'the connection was lost'],
    ['kicked', 'you were dropped from the room'],
  ] as const)('a connection closed for %s shows "%s" on the title', async (reason, sentence) => {
    const ports: OnlinePorts = { ...memoryPorts(createMemoryRoom()), connect: () => refused(reason) };
    const rt = await boot(ports, `?room=${CODE}`);
    expect(rt.panel).toMatchObject({ id: 'room', title: 'joining room' });
    rt.step.advance(1);

    expect(rt.scene).toBe('menu');
    expect(rt.panel).toMatchObject({ id: 'title', message: sentence });
  });

  it('a third browser sees that the room is full', async () => {
    const pair = await createPair();
    await hostCreates(pair);
    await pair.join();
    pair.runUntil(() => pair.host.panel?.stats.length === 2, 20, 'guest in');
    const third = await boot(memoryPorts(pair.room), `?room=${CODE}`);
    for (let i = 0; i < 5 && third.panel?.id !== 'title'; i++) {
      third.step.advance(1);
      pair.step();
    }

    expect(third.panel).toMatchObject({ id: 'title', message: 'this room is full' });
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

  it('when the host leaves the room the guest becomes host, with the options and start', async () => {
    const pair = await createPair();
    await hostCreates(pair);
    await pair.join();
    pair.runUntil(() => pair.guest.panel?.stats.length === 2, 20, 'guest in');
    expect(itemIndex(pair.guest, 'start')).toBe(-1);

    tap(pair.host, 'leave');
    pair.runUntil(() => itemIndex(pair.guest, 'start') >= 0, 20, 'guest promoted');

    expect(pair.guest.panel?.items.map((item) => item.id)).toEqual([
      'level',
      'ready',
      'copy',
      'pace',
      'evenItOut',
      'start',
      'leave',
    ]);
    expect(label(pair.guest, 'start')).toBe('waiting for a player');
    expect(pair.guest.panel?.stats.map((stat) => stat.label)).toEqual(['you, not ready']);
  });

  it('a tap acts on the item it landed on when the panel is rebuilt with that row moved on the same tick', async () => {
    const pair = await createPair();
    await hostCreates(pair);
    await pair.join();
    pair.runUntil(() => pair.guest.panel?.stats.length === 2, 20, 'guest in');
    tap(pair.host, 'leave');
    pair.host.step.advance(1);
    pair.room.deliver();

    // Leave is the guest's fourth row; on this tick the guest becomes host and the fourth row is pace.
    expect(itemIndex(pair.guest, 'leave')).toBe(3);
    tap(pair.guest, 'leave');
    pair.guest.step.advance(1);

    expect(pair.guest.panel?.id).toBe('title');
    expect(pair.guest.online).toBeNull();
  });

  it('a tap on a room row the title no longer has, once the connection dropped, does nothing', async () => {
    const pair = await createPair();
    await hostCreates(pair);
    await pair.join();
    pair.runUntil(() => pair.host.panel?.stats.length === 2, 20, 'guest in');
    const leaveRow = itemIndex(pair.host, 'leave');
    pair.room.drop(pair.host.online?.client?.view.lobby.you ?? 0, 'lost');
    pair.runUntil(() => pair.host.panel?.id === 'title', 20, 'host at the title');

    // The view can still show the room panel for a frame, and its leave row is past the title's last.
    expect(leaveRow).toBeGreaterThanOrEqual(pair.host.panel?.items.length ?? 0);
    pair.host.press(leaveRow);
    pair.host.step.advance(1);

    expect(pair.host.scene).toBe('menu');
    expect(pair.host.panel).toMatchObject({ id: 'title', cursor: 0, message: 'the connection was lost' });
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
    pair.runUntil(() => pair.guest.panel?.stats.length === 2, 20, 'guest in');
    expect(pair.guest.panel?.message).toBe("host's pick: classic pace, even it out on");

    tap(pair.host, 'pace');
    pair.step();
    tap(pair.host, 'evenItOut');
    pair.runUntil(() => pair.guest.panel?.message?.includes('off') === true, 20, 'options reach the guest');

    expect(pair.guest.panel?.message).toBe("host's pick: modern pace, even it out off");
  });
});
