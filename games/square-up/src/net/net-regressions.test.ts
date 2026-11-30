/**
 * The online layer end to end: two real clients with the real session on the in-memory room, bots
 * at the controls. Every case asserts that both screens end in the same state and that neither is
 * left waiting; every loop has a tick cap and fails on reaching it.
 */
import { EventLog } from '@arcade/core';
import { describe, expect, it } from 'vitest';
import { BOT_SKILLS, type Bot, botIntent, createBot } from '../logic/bot.ts';
import type { GameEvent } from '../logic/events.ts';
import { parseGrid } from '../logic/grid.ts';
import type { Playfield } from '../logic/playfield.ts';
import { type Intent, NO_INTENT } from '../logic/types.ts';
import { createClient } from './client.ts';
import type { OnlineClient, OnlineSeat } from './contracts.ts';
import { createSession } from './session.ts';
import { createMemoryRoom } from './transport/memory.ts';

/** How one client is driven each tick. */
type Pilot = (peer: Peer) => Intent;

interface Peer {
  client: OnlineClient;
  pilot: Pilot;
  /** A frozen client is not ticked at all, like a hidden tab or a dead network with the socket open. */
  frozen: boolean;
  warnings: string[];
}

/** A room of two clients, the host first, settled in the lobby. */
function createRoom(latency = 3) {
  const room = createMemoryRoom(() => latency);
  let tick = 0;
  const peers = [0, 1].map((): Peer => {
    const warnings: string[] = [];
    const client = createClient({
      connection: room.connect(),
      pick: 'chill',
      pace: 'modern',
      evenItOut: false,
      createSession,
      events: new EventLog<GameEvent>(10),
      warn: (message) => warnings.push(message),
    });
    return { client, pilot: () => NO_INTENT, frozen: false, warnings };
  }) as [Peer, Peer];

  function step(): void {
    tick += 1;
    for (const peer of peers) if (!peer.frozen) peer.client.tick(peer.pilot(peer));
    room.deliver();
  }

  function runUntil(done: () => boolean, cap: number): void {
    for (let i = 0; i < cap; i++) {
      if (done()) return;
      step();
    }
    const states = peers.map(({ client }) => `${client.view.status}/${client.view.session?.status}`);
    throw new Error(`runUntil: not reached in ${cap} ticks; clients ${states.join(', ')}`);
  }

  /** Both ready, then the host starts; returns once both are playing. */
  function startMatch(seed: number): void {
    const cap = 20 + 4 * latency;
    runUntil(() => peers.every((peer) => peer.client.view.status === 'lobby'), cap);
    for (const peer of peers) peer.client.setReady(true);
    runUntil(() => peers[0].client.view.lobby.canStart, cap);
    peers[0].client.start(seed);
    runUntil(() => peers.every((peer) => peer.client.view.session?.status === 'playing'), cap);
  }

  return { room, peers, step, runUntil, startMatch, now: () => tick };
}

type Room = ReturnType<typeof createRoom>;

const seatOf = (peer: Peer): OnlineSeat => peer.client.view.session?.localSeat ?? 0;
const liveBoard = (peer: Peer): Playfield => peer.client.match?.seats[seatOf(peer)] as Playfield;
const sessionStatus = (peer: Peer) => peer.client.view.session?.status;

/** A bot on the client's own board, rebuilt each game. */
function botPilot(skill: number, seed: number): Pilot {
  const bots = new Map<number, Bot>();
  return (peer) => {
    const session = peer.client.view.session;
    if (!peer.client.match || !session) return NO_INTENT;
    if (!bots.has(session.game))
      bots.set(session.game, createBot(BOT_SKILLS[skill] as Bot['skill'], seed + session.game));
    return botIntent(bots.get(session.game) as Bot, liveBoard(peer));
  };
}

/** What each screen shows of the match: status, wins, winner and the last result. */
const screens = (room: Room) =>
  room.peers.map(({ client }) => {
    const view = client.view.session;
    return view && { status: view.status, wins: view.wins, winner: view.winner, result: view.result };
  });

/** Gives both browsers' copies of `seat` a board one hard drop of a pink-yellow pair clears. */
function oneDropFromClearing(room: Room, seat: OnlineSeat): void {
  for (const peer of room.peers) {
    const pf = peer.client.match?.seats[seat] as Playfield;
    pf.grid = parseGrid('Ppp.....');
    pf.trianglesLeft = 1;
    if (pf.active) pf.active.colours = { a: 'p', b: 'y' };
  }
}

const bothOver = (room: Room) => room.peers.every((peer) => sessionStatus(peer) === 'over');

describe('two clients on one room', () => {
  it('play a whole first-to-3 match, agree on it, go back to the lobby and start a rematch', () => {
    const room = createRoom();
    room.peers[0].pilot = botPilot(2, 1);
    room.peers[1].pilot = botPilot(1, 2);
    room.startMatch(1234);
    const perGame: unknown[][] = [];
    room.runUntil(() => {
      if (room.peers.every((peer) => sessionStatus(peer) === 'between')) {
        perGame.push(screens(room));
        for (const peer of room.peers) peer.client.readyForNext();
      }
      return bothOver(room);
    }, 60_000);
    const [host, guest] = screens(room);
    expect(host).toEqual(guest);
    expect(Math.max(...(host?.wins ?? []))).toBe(3);
    for (const [first, second] of perGame) expect(first).toEqual(second);

    for (const peer of room.peers) peer.client.backToLobby();
    room.runUntil(() => room.room.phase === 'lobby', 50);
    expect(room.peers.map((peer) => peer.client.view.status)).toEqual(['lobby', 'lobby']);
    room.startMatch(99);
    expect(room.peers.map((peer) => peer.client.view.session?.game)).toEqual([0, 0]);
    expect(room.peers.flatMap((peer) => peer.warnings)).toEqual([]);
  });
});

describe('a claim on match point', () => {
  // The guest hides at once; the host hears it after `latency` and claims 180 ticks later. The
  // guest's one drop clears 18 ticks after it lands, so these drops put its finish before, on and
  // after the tick the claim goes out.
  const cases = [3, 30, 90].flatMap((latency) =>
    [-60, -20, -1, 0, 1, 20, latency, 2 * latency + 30].map((offset) => ({ latency, offset })),
  );

  it.each(cases)('ends the same on both screens at latency $latency, finish offset $offset', ({ latency, offset }) => {
    const room = createRoom(latency);
    room.startMatch(7);
    for (const peer of room.peers) if (peer.client.match) peer.client.match.wins = [2, 2];
    oneDropFromClearing(room, 1);
    const claimAt = room.now() + latency + 180;
    const dropAt = claimAt - 18 + offset;
    room.peers[1].client.setAway(true);
    room.peers[1].pilot = () => (room.now() === dropAt ? { ...NO_INTENT, hardDrop: true } : NO_INTENT);
    room.runUntil(() => bothOver(room), 3000);
    const [host, guest] = screens(room);
    expect(host).toEqual(guest);
    expect(host?.wins.toSorted()).toEqual([2, 3]);
  });
});

describe('one side stopping alone', () => {
  it('a desync on one screen ends the match on both, and both get back to the lobby', () => {
    const room = createRoom();
    room.peers[0].pilot = botPilot(2, 1);
    room.peers[1].pilot = botPilot(2, 2);
    room.startMatch(5);
    // The guest's copy of the host's board drifts, so the host's next lock fails its hash there.
    const replica = room.peers[1].client.match?.seats[0] as Playfield;
    replica.grid = parseGrid('V.......');
    room.runUntil(() => sessionStatus(room.peers[1]) === 'desync', 3000);
    room.runUntil(() => sessionStatus(room.peers[0]) === 'over', 50);
    expect(room.peers[0].client.view.session?.result).toEqual({ winner: 0, reason: 'left' });

    for (const peer of room.peers) peer.client.backToLobby();
    room.runUntil(() => room.room.phase === 'lobby', 50);
    expect(room.peers.map((peer) => peer.client.view.status)).toEqual(['lobby', 'lobby']);
  });

  it.each([
    ['silent', false],
    ['hidden', true],
  ])(
    'an opponent who stops ticking while %s is claimed, then kicked, and the survivor wins the match',
    (_name, hide) => {
      const room = createRoom();
      room.peers[0].pilot = botPilot(1, 1);
      room.startMatch(11);
      if (hide) room.peers[1].client.setAway(true);
      room.peers[1].frozen = true;
      room.runUntil(() => sessionStatus(room.peers[0]) === 'over', 2000);
      expect(room.peers[0].client.view.session).toMatchObject({ winner: 0, result: { winner: 0, reason: 'left' } });

      room.peers[1].frozen = false;
      room.step();
      expect(room.peers[1].client.view).toMatchObject({ status: 'closed', reason: 'kicked' });
      room.peers[0].client.backToLobby();
      room.runUntil(() => room.room.phase === 'lobby', 50);
      expect(room.peers[0].client.view.status).toBe('lobby');
    },
  );
});

describe('a tab hidden before the match starts', () => {
  it('is known to the opponent from the start and loses the game by claim on both screens', () => {
    const room = createRoom();
    room.runUntil(() => room.peers.every((peer) => peer.client.view.status === 'lobby'), 50);
    room.peers[1].client.setAway(true);
    room.startMatch(3);
    room.runUntil(() => room.peers[0].client.view.session?.opponentAway === true, 20);
    room.runUntil(() => room.peers.every((peer) => sessionStatus(peer) === 'between'), 400);
    const [host, guest] = screens(room);
    expect(host).toEqual(guest);
    expect(host?.result).toEqual({ winner: 0, reason: 'away' });
  });
});
