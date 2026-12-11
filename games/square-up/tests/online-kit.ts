/**
 * Two pages in one room, for the online Playwright tests. `test` adds a `guest` fixture beside the
 * usual `game` (the host): a second page in its own browser context with its own `GameDriver`, held
 * to the same checks (console errors, failed requests, game errors, dropped events). The helpers
 * advance the pages in turns and read their summaries; nothing here sleeps.
 */
import { isRoomCode } from '@arcade/api/protocol';
import { GameDriver } from '@arcade/testing';
import { test as base, expect } from '@arcade/testing/playwright';
import { tap, wait } from '../scenarios/kit.ts';
import type { Action } from '../src/engine/input.ts';

export { expect };

/** The `game` fixture's host page plus a guest page in a browser context of its own. */
export const test = base.extend<{ guest: GameDriver }>({
  guest: async ({ browser, baseURL, viewport, gamePath }, use, testInfo) => {
    const context = await browser.newContext({ baseURL, viewport });
    const guest = new GameDriver(await context.newPage(), gamePath);
    await use(guest);
    await testInfo.attach('guest-console.log', {
      body: guest.console.join('\n') || '(empty)',
      contentType: 'text/plain',
    });
    const problems = await guest.problems();
    await context.close();
    if (problems.length > 0) {
      throw new Error(`Problems on the guest page:\n${problems.map((p) => `  ${p.kind}: ${p.message}`).join('\n')}`);
    }
  },
});

/** `debugSummary()` as far as these tests read it. */
export interface Summary {
  scene: string;
  panel: string | null;
  title: string | null;
  selected: string | null;
  seats?: { name: string; phase: string }[];
  online?: {
    status: string;
    code: string | null;
    canStart: boolean;
    peers: { you: boolean; ready: boolean }[];
    session: { status: string; localSeat: number; game: number; wins: [number, number] } | null;
  };
}

export const summaryOf = async (game: GameDriver) => (await game.summary()) as unknown as Summary;

/** Ticks a results panel ignores input after it opens (30), plus one. */
export const PANEL_HOLD_TICKS = 31;

/** Presses each of `actions` for one tick on `game`, with a tick between, so each press registers. */
export async function press(game: GameDriver, ...actions: Action[]): Promise<void> {
  await game.play(actions.flatMap((action) => [tap(action), wait(1)]));
}

/** Holds or lets go of `action` on `game` until it is changed again. */
export async function holdKey(game: GameDriver, action: Action, held: boolean): Promise<void> {
  await game.page.evaluate(({ action, held }) => window.__arcade?.inject(action, held), { action, held });
}

/**
 * Ticks each page runs in a turn before the other gets one. Each turn costs a few round trips to
 * each page: 12 took 72 s for the online spec, 48 takes 30 s. Much longer turns are slower again,
 * since the page ahead stalls on lockstep input while the other waits for its turn. The pages
 * stay within one turn of each other, far inside the session's 480-tick silence claim.
 */
const TURN_TICKS = 48;
/** Turns the pages may take before a condition counts as stuck. */
const TURN_LIMIT = 200;

/**
 * Advances `games` a few ticks each, in turns, until `done` holds for every page's summary. Each
 * page polls its connection inside its own ticks, so turns are what let messages cross.
 */
export async function turnsUntil(games: readonly GameDriver[], done: (summary: Summary) => boolean): Promise<void> {
  for (let turn = 0; turn < TURN_LIMIT; turn++) {
    const summaries = await Promise.all(games.map(summaryOf));
    if (summaries.every(done)) return;
    for (const game of games) await game.advance(TURN_TICKS);
  }
  const where = await Promise.all(games.map(summaryOf));
  const lines = where.map((summary, page) => `  page ${page + 1}: ${JSON.stringify(summary)}`);
  throw new Error(`pages did not reach the condition in ${TURN_LIMIT} turns:\n${lines.join('\n')}`);
}

/** Both players are in the room and both are ready. */
export const twoReady = (summary: Summary) =>
  summary.online?.peers.length === 2 && summary.online.peers.every((peer) => peer.ready);

/** The host opens versus online from the title and creates a room; returns its code once the host is in it. */
export async function createRoom(host: GameDriver): Promise<string> {
  await host.open();
  // Title: solo, versus cpu, versus online.
  await press(host, 'down', 'down', 'confirm');
  expect((await summaryOf(host)).panel).toBe('online');
  await press(host, 'confirm');
  await turnsUntil([host], (summary) => summary.online?.status === 'lobby');
  const code = (await summaryOf(host)).online?.code;
  if (!code || !isRoomCode(code)) throw new Error(`the host summary has an invalid room code: ${code}`);
  expect(new URL(host.page.url()).searchParams.get('room')).toBe(code);
  return code;
}

/** The host creates a room, the guest types its code, both ready up and the host starts. */
export async function startMatch(host: GameDriver, guest: GameDriver): Promise<void> {
  const code = await createRoom(host);
  await guest.open();
  await press(guest, 'down', 'down', 'confirm', 'down', 'confirm');
  expect((await summaryOf(guest)).panel).toBe('join');
  await guest.page.keyboard.type(code);
  await press(guest, 'confirm', 'confirm');
  await turnsUntil([host, guest], (summary) => summary.online?.peers.length === 2);
  expect(new URL(guest.page.url()).searchParams.get('room')).toBe(code);
  for (const game of [host, guest]) {
    expect((await summaryOf(game)).selected).toBe('ready');
    await press(game, 'confirm');
  }
  await turnsUntil([host, guest], twoReady);
  expect((await summaryOf(host)).online?.canStart).toBe(true);
  // From ready down past your level, pace and even it out to start.
  await press(host, 'down', 'down', 'down', 'down');
  expect((await summaryOf(host)).selected).toBe('start');
  await press(host, 'confirm');
  await turnsUntil([host, guest], (summary) => summary.scene === 'play' && summary.panel === null);
}

/** The guest holds down until its board tops out, then lets go; returns once both show `panel`. */
export async function guestTopsOut(host: GameDriver, guest: GameDriver, panel: string): Promise<void> {
  const guestSeat = (await summaryOf(guest)).online?.session?.localSeat ?? 1;
  await holdKey(guest, 'down', true);
  await turnsUntil([host, guest], (summary) =>
    summary.online?.session?.localSeat === guestSeat ? summary.seats?.[guestSeat]?.phase === 'toppedOut' : true,
  );
  await holdKey(guest, 'down', false);
  await turnsUntil([host, guest], (summary) => summary.panel === panel);
}

/** Both confirm the result panel once it takes input; returns when both play the next game. */
export async function nextGame(host: GameDriver, guest: GameDriver): Promise<void> {
  for (const game of [host, guest]) {
    await game.advance(PANEL_HOLD_TICKS);
    await press(game, 'confirm');
  }
  await turnsUntil([host, guest], (summary) => summary.panel === null && summary.online?.session?.status === 'playing');
}
