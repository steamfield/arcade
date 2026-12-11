/**
 * One peer's whole online flow, driven the way the engine drives it: real clients on the in-memory
 * room, ticked once per round and then the room delivers. Only the session is a fake, one that
 * records what the client gives it. A few peers are bare connections that send what a client never
 * would.
 */
import { EventLog } from '@arcade/core';
import { describe, expect, it } from 'vitest';
import type { GameEvent } from '../logic/events.ts';
import type { Match } from '../logic/match.ts';
import { type Intent, NO_INTENT } from '../logic/types.ts';
import { createClient } from './client.ts';
import type {
  ClientCloseReason,
  ClientOptions,
  CreateSession,
  OnlineClient,
  OnlineSeat,
  OnlineSession,
  SessionPort,
  SessionStatus,
  StartInfo,
} from './contracts.ts';
import { createMemoryRoom, type MemoryRoom } from './transport/memory.ts';
import type { RoomConnection } from './transport/types.ts';

/** A session that records every call the client makes on it. */
interface FakeSession extends OnlineSession {
  start: StartInfo;
  localSeat: OnlineSeat;
  port: SessionPort;
  calls: string[];
  intents: Intent[];
  binary: { bytes: number[] }[];
  json: unknown[];
  finish(status: SessionStatus): void;
}

function fakeSession(start: StartInfo, localSeat: OnlineSeat, port: SessionPort): FakeSession {
  const view: OnlineSession['view'] = {
    status: 'playing',
    localSeat,
    game: 0,
    wins: [0, 0],
    result: null,
    winner: null,
    opponentAway: false,
    rivalPair: null,
    nextReady: [false, false],
    wantsKick: false,
    desyncReason: null,
  };
  const session: FakeSession = {
    start,
    localSeat,
    port,
    calls: [],
    intents: [],
    binary: [],
    json: [],
    match: { tag: 'fake match' } as unknown as Match,
    view,
    tick(intent) {
      session.intents.push(intent);
    },
    receiveBinary(bytes) {
      session.binary.push({ bytes: [...bytes] });
    },
    receiveJson(message) {
      session.json.push(message);
    },
    opponentLeft() {
      session.calls.push('opponentLeft');
      view.status = 'over';
      view.winner = localSeat;
    },
    readyForNext() {
      session.calls.push('readyForNext');
    },
    setAway(away) {
      session.calls.push(`setAway:${away}`);
    },
    finish(status) {
      view.status = status;
    },
  };
  return session;
}

/** One real client, its connection and the sessions it built. */
interface Peer {
  client: OnlineClient;
  sessions: FakeSession[];
  warnings: string[];
  sent: unknown[];
}

function addPeer(room: MemoryRoom, overrides: Partial<ClientOptions> = {}): Peer {
  const sessions: FakeSession[] = [];
  const warnings: string[] = [];
  const sent: unknown[] = [];
  const raw = room.connect();
  const connection: RoomConnection = {
    send: (message) => {
      sent.push(message);
      raw.send(message);
    },
    poll: () => raw.poll(),
    close: () => raw.close(),
  };
  const createSession: CreateSession = (start, seat, port) => {
    const session = fakeSession(start, seat, port);
    sessions.push(session);
    return session;
  };
  const client = createClient({
    connection,
    pick: 'fresh',
    pace: 'classic',
    evenItOut: false,
    createSession,
    events: new EventLog<GameEvent>(100),
    warn: (message) => warnings.push(message),
    ...overrides,
  });
  return { client, sessions, warnings, sent };
}

/** Ticks every client once, then the room delivers. */
function round(room: MemoryRoom, peers: Peer[], times = 1): void {
  for (let i = 0; i < times; i++) {
    for (const peer of peers) peer.client.tick(NO_INTENT);
    room.deliver();
  }
}

/** A room with a host and a guest, welcomed and settled in the lobby. */
function pairInLobby(): { room: MemoryRoom; host: Peer; guest: Peer; both: Peer[] } {
  const room = createMemoryRoom();
  const host = addPeer(room);
  const guest = addPeer(room, { pick: 'rad', pace: 'modern', evenItOut: true });
  const both = [host, guest];
  round(room, both, 6);
  return { room, host, guest, both };
}

/** The pair, both ready and the host's match started and delivered. */
function startedPair() {
  const pair = pairInLobby();
  pair.host.client.setReady(true);
  pair.guest.client.setReady(true);
  round(pair.room, pair.both, 6);
  pair.host.client.start(1234);
  round(pair.room, pair.both, 6);
  return pair;
}

const sentTypes = (peer: Peer): string[] => peer.sent.map((message) => (message as { type?: string }).type ?? 'binary');

describe('joining a room', () => {
  it('is connecting until welcomed, then in the lobby with the first peer as host', () => {
    const room = createMemoryRoom();
    const host = addPeer(room);
    expect(host.client.view.status).toBe('connecting');

    round(room, [host], 3);
    expect(host.client.view.status).toBe('lobby');
    expect(host.client.view.lobby).toMatchObject({ you: 1, host: 1, canStart: false });
  });

  it('a joiner learns the host pace, even it out and every peer pick and ready', () => {
    const room = createMemoryRoom();
    const host = addPeer(room, { pick: 'gnarly', pace: 'modern', evenItOut: true });
    round(room, [host], 3);
    host.client.setReady(true);
    const guest = addPeer(room, { pick: 'chill' });
    round(room, [host, guest], 6);

    expect(guest.client.view.lobby).toMatchObject({ you: 2, host: 1, pace: 'modern', evenItOut: true });
    expect(guest.client.view.lobby.peers.map((peer) => [peer.id, peer.pick, peer.ready])).toEqual([
      [1, 'gnarly', true],
      [2, 'chill', false],
    ]);
  });

  it('a third peer in a room with two players closes itself with full', () => {
    const { room, both } = pairInLobby();
    const third = addPeer(room);
    round(room, [...both, third], 6);

    expect(third.client.view).toMatchObject({ status: 'closed', reason: 'full' });
    expect(both.map((peer) => peer.client.view.lobby.peers.length)).toEqual([2, 2]);
    expect(both.map((peer) => peer.client.view.status)).toEqual(['lobby', 'lobby']);
  });

  it('removes a peer that leaves and makes the guest host', () => {
    const { room, host, guest, both } = pairInLobby();
    host.client.leave();
    round(room, both, 4);

    expect(host.client.view).toMatchObject({ status: 'closed', reason: 'left' });
    expect(guest.client.view.lobby.host).toBe(2);
    expect(guest.client.view.lobby.peers.map((peer) => peer.id)).toEqual([2]);
  });
});

describe('the lobby', () => {
  it('picks and ready reach the other peer', () => {
    const { room, host, guest, both } = pairInLobby();
    guest.client.setPick('wicked');
    guest.client.setReady(true);
    round(room, both, 4);

    expect(host.client.view.lobby.peers[1]).toMatchObject({ pick: 'wicked', ready: true });
  });

  it('the host options reach the guest and a guest attempt is ignored', () => {
    const { room, host, guest, both } = pairInLobby();
    host.client.setOptions('classic', true);
    guest.client.setOptions('modern', false);
    round(room, both, 4);

    expect(host.client.view.lobby).toMatchObject({ pace: 'classic', evenItOut: true });
    expect(guest.client.view.lobby).toMatchObject({ pace: 'classic', evenItOut: true });
  });

  it('changing options or a pick unreadies the players who must agree again', () => {
    const { room, host, guest, both } = pairInLobby();
    host.client.setReady(true);
    guest.client.setReady(true);
    round(room, both, 4);
    expect(host.client.view.lobby.canStart).toBe(true);

    host.client.setOptions('modern', false);
    round(room, both, 4);
    expect(host.client.view.lobby.peers.map((peer) => peer.ready)).toEqual([false, false]);
    expect(guest.client.view.lobby.peers.map((peer) => peer.ready)).toEqual([false, false]);
  });

  it('canStart needs the host and two ready players', () => {
    const { room, host, guest, both } = pairInLobby();
    guest.client.setReady(true);
    round(room, both, 4);
    expect(host.client.view.lobby.canStart).toBe(false);

    host.client.setReady(true);
    round(room, both, 4);
    expect([host, guest].map((peer) => peer.client.view.lobby.canStart)).toEqual([true, false]);
  });

  it('start throws when the lobby cannot start', () => {
    const { host } = pairInLobby();
    expect(() => host.client.start(1)).toThrow(/ready/);
  });

  it('shows a peer ping once the transport measures one, and shares it', () => {
    const room = createMemoryRoom(() => 0, { roundTripMs: (peer) => peer * 40 });
    const host = addPeer(room);
    const guest = addPeer(room);
    round(room, [host, guest], 8);

    expect(host.client.view.lobby.peers.map((peer) => peer.ping)).toEqual([40, 80]);
  });
});

describe('a started match', () => {
  it('sends start with slots keyed by peer id and both enter playing with the same StartInfo', () => {
    const { host, guest } = startedPair();

    expect(host.sent.find((message) => (message as { type: string }).type === 'start')).toMatchObject({
      slots: { '1': 0, '2': 1 },
      seed: 1234,
    });
    const info: StartInfo = {
      seed: 1234,
      pace: 'classic',
      evenItOut: false,
      peers: [1, 2],
      picks: ['fresh', 'rad'],
    };
    expect(host.client.view.status).toBe('playing');
    expect(guest.client.view.status).toBe('playing');
    expect(host.sessions.map((session) => [session.start, session.localSeat])).toEqual([[info, 0]]);
    expect(guest.sessions.map((session) => [session.start, session.localSeat])).toEqual([[info, 1]]);
    expect(host.client.match).toBe(host.sessions[0]?.match);
    expect(host.client.view.session).toBe(host.sessions[0]?.view);
  });

  it('drains the connection before stepping the session with the intent', () => {
    const { room, host, guest, both } = startedPair();
    const hostSession = host.sessions[0] as FakeSession;
    const guestSession = guest.sessions[0] as FakeSession;
    const intent: Intent = { ...NO_INTENT, left: true };
    guestSession.intents.length = 0;
    hostSession.intents.length = 0;

    hostSession.port.send({ type: 'next', game: 0 });
    hostSession.port.send(new Uint8Array([9, 8, 7]));
    room.deliver();
    guest.client.tick(intent);
    host.client.tick(NO_INTENT);

    expect(guestSession.json).toEqual([{ type: 'next', game: 0, from: 1 }]);
    expect(guestSession.binary).toEqual([{ bytes: [9, 8, 7] }]);
    expect(guestSession.intents).toEqual([intent]);
    expect(hostSession.intents).toEqual([NO_INTENT]);
    round(room, both, 1);
    expect(guestSession.intents).toHaveLength(2);
  });

  it('forwards the local player asks to the session', () => {
    const { host } = startedPair();
    host.client.readyForNext();
    host.client.setAway(true);

    expect(host.sessions[0]?.calls).toEqual(['readyForNext', 'setAway:true']);
  });

  it('drops an unknown message type outside a match with one warning', () => {
    const { room, guest, both } = pairInLobby();
    const stray = room.connect();
    stray.send({ type: 'claim', game: 0 });
    round(room, both, 4);

    expect(guest.warnings).toHaveLength(1);
    expect(guest.warnings[0]).toMatch(/claim/);
  });

  it('the opponent leaving mid-match calls opponentLeft once and the survivor sends end', () => {
    const { room, host, guest, both } = startedPair();
    const session = guest.sessions[0] as FakeSession;
    host.client.leave();
    round(room, both, 4);
    const ticksBefore = session.intents.length;
    round(room, both, 3);

    expect(session.calls).toEqual(['opponentLeft']);
    expect(sentTypes(guest).filter((type) => type === 'end')).toEqual(['end']);
    expect(guest.client.view.status).toBe('playing');
    expect(session.intents).toHaveLength(ticksBefore);

    guest.client.backToLobby();
    expect(guest.client.view.status).toBe('lobby');
    expect(sentTypes(guest).filter((type) => type === 'end')).toEqual(['end']);
  });

  it('does not return to the lobby while the match is still on', () => {
    const { host } = startedPair();
    host.client.backToLobby();

    expect(host.client.view.status).toBe('playing');
    expect(sentTypes(host)).not.toContain('end');
  });

  it('after the match both send end, return to the lobby unready and can start again', () => {
    const { room, host, guest, both } = startedPair();
    for (const peer of both) (peer.sessions[0] as FakeSession).finish('over');
    for (const peer of both) peer.client.backToLobby();
    round(room, both, 6);

    for (const peer of both) {
      expect(sentTypes(peer).filter((type) => type === 'end')).toEqual(['end']);
      expect(peer.client.view).toMatchObject({ status: 'lobby', session: null });
      expect(peer.client.match).toBeNull();
      expect(peer.client.view.lobby.peers.map((entry) => entry.ready)).toEqual([false, false]);
    }

    host.client.setReady(true);
    guest.client.setReady(true);
    round(room, both, 6);
    expect(host.client.view.lobby.canStart).toBe(true);
    host.client.start(99);
    round(room, both, 6);
    expect(host.sessions).toHaveLength(2);
    expect(guest.sessions[1]?.start.seed).toBe(99);
    expect(guest.client.view.status).toBe('playing');
  });

  it("treats the opponent's end mid-match like leaving: opponentLeft, our end, and the room back in the lobby", () => {
    const { room, host, guest, both } = startedPair();
    (host.sessions[0] as FakeSession).finish('desync');
    host.client.backToLobby();
    round(room, both, 4);

    expect(guest.sessions[0]?.calls).toEqual(['opponentLeft']);
    expect(sentTypes(guest).filter((type) => type === 'end')).toEqual(['end']);
    guest.client.backToLobby();
    round(room, both, 4);
    expect([room.phase, host.client.view.status, guest.client.view.status]).toEqual(['lobby', 'lobby', 'lobby']);
  });

  it("ignores the opponent's end once the match is over", () => {
    const { room, host, guest, both } = startedPair();
    for (const peer of both) (peer.sessions[0] as FakeSession).finish('over');
    host.client.backToLobby();
    round(room, both, 4);

    expect(guest.sessions[0]?.calls).toEqual([]);
    expect(sentTypes(guest)).not.toContain('end');
  });

  it('sends end by itself on a desync, so the other side is not left waiting', () => {
    const { room, host, guest, both } = startedPair();
    (host.sessions[0] as FakeSession).finish('desync');
    round(room, both, 4);

    expect(sentTypes(host).filter((type) => type === 'end')).toEqual(['end']);
    expect(guest.sessions[0]?.calls).toEqual(['opponentLeft']);
  });

  it('asks the room to kick the opponent once when the session wants it, and the kick ends the match', () => {
    const room = createMemoryRoom(() => 0, { kickSilenceSteps: 20 });
    const host = addPeer(room);
    const guest = addPeer(room);
    const both = [host, guest];
    round(room, both, 6);
    for (const peer of both) peer.client.setReady(true);
    round(room, both, 6);
    host.client.start(5);
    round(room, both, 30); // the fake sessions send no binary, so both are past the silence limit
    (host.sessions[0] as FakeSession).view.wantsKick = true;
    round(room, both, 3);

    expect(host.sent.filter((message) => (message as { type?: string }).type === 'kick')).toEqual([
      { type: 'kick', peer: 2 },
    ]);
    expect(host.sessions[0]?.calls).toEqual(['opponentLeft']);
    expect(guest.client.view).toMatchObject({ status: 'closed', reason: 'kicked' });
  });

  it('sends the kick again while the room refuses it, so a freeze after a refused kick still ends the match', () => {
    const room = createMemoryRoom(() => 0, { kickSilenceSteps: 20 });
    const host = addPeer(room);
    const guest = addPeer(room);
    const both = [host, guest];
    round(room, both, 6);
    for (const peer of both) peer.client.setReady(true);
    round(room, both, 6);
    host.client.start(5);
    round(room, both, 6);
    const hostSession = host.sessions[0] as FakeSession;
    const guestSession = guest.sessions[0] as FakeSession;
    const kicks = () => host.sent.filter((message) => (message as { type?: string }).type === 'kick');
    // The guest is still sending binary, so the room refuses the first kick.
    hostSession.view.wantsKick = true;
    for (let i = 0; i < 40; i++) {
      guestSession.port.send(new Uint8Array([4, 0, 0, 0, 0]));
      round(room, both);
    }
    expect(kicks()).toHaveLength(1);
    expect(guest.client.view.status).toBe('playing');
    // Then the guest freezes; the next kick, 300 ticks after the first, is honoured.
    round(room, both, 300);

    expect(kicks()).toEqual([
      { type: 'kick', peer: 2 },
      { type: 'kick', peer: 2 },
    ]);
    expect(hostSession.calls).toEqual(['opponentLeft']);
    expect(guest.client.view).toMatchObject({ status: 'closed', reason: 'kicked' });
  });

  it("kicks afresh in a new game without waiting out the last game's spacing", () => {
    const { room, host, guest, both } = startedPair();
    const hostSession = host.sessions[0] as FakeSession;
    const guestSession = guest.sessions[0] as FakeSession;
    hostSession.view.wantsKick = true;
    guestSession.port.send(new Uint8Array([4, 0, 0, 0, 0]));
    round(room, both);
    hostSession.view.game = 1;
    round(room, both);

    expect(host.sent.filter((message) => (message as { type?: string }).type === 'kick')).toHaveLength(2);
  });

  it('passes a tab hidden before the match to the session it starts', () => {
    const { room, host, guest, both } = pairInLobby();
    guest.client.setAway(true);
    host.client.setReady(true);
    guest.client.setReady(true);
    round(room, both, 6);
    host.client.start(1234);
    round(room, both, 6);

    expect(guest.sessions[0]?.calls).toEqual(['setAway:true']);
    expect(host.sessions[0]?.calls).toEqual([]);
  });

  it('a desync lets the player back to the lobby too', () => {
    const { host } = startedPair();
    (host.sessions[0] as FakeSession).finish('desync');
    host.client.backToLobby();

    expect(host.client.view.status).toBe('lobby');
  });
});

describe('what a room can throw at the client', () => {
  it.each<ClientCloseReason>(['kicked', 'unavailable', 'quota', 'lost', 'version', 'unknown-room', 'full'])(
    'shows the close reason %s',
    (reason) => {
      const { room, host, both } = pairInLobby();
      room.drop(1, reason);
      round(room, both, 3);

      expect(host.client.view).toMatchObject({ status: 'closed', reason });
    },
  );

  it('a start naming an unknown difficulty is ignored with a warning', () => {
    const room = createMemoryRoom();
    const forger = room.connect();
    const guest = addPeer(room);
    round(room, [guest], 4);
    forger.send({
      type: 'start',
      slots: { '1': 0, '2': 1 },
      seed: 1,
      pace: 'classic',
      evenItOut: false,
      picks: ['fresh', 'hardcore'],
    });
    round(room, [guest], 4);

    expect(guest.client.view.status).toBe('lobby');
    expect(guest.sessions).toEqual([]);
    expect(guest.warnings).toHaveLength(1);
  });

  it('ignores a start from a peer that is not host', () => {
    const room = createMemoryRoom();
    const host = addPeer(room);
    const guest = addPeer(room);
    const third = room.connect();
    round(room, [host, guest], 6);
    third.send({
      type: 'start',
      slots: { '2': 0, '3': 1 },
      seed: 1,
      pace: 'classic',
      evenItOut: false,
      picks: ['fresh', 'fresh'],
    });
    round(room, [host, guest], 4);

    expect([host, guest].map((peer) => peer.client.view.status)).toEqual(['lobby', 'lobby']);
  });

  it('ignores binary that does not come from the opponent', () => {
    const { room, host, guest, both } = startedPair();
    const stray = room.connect();
    round(room, both, 3);
    stray.send(new Uint8Array([1]));
    round(room, both, 3);

    expect((guest.sessions[0] as FakeSession).binary).toEqual([]);
    expect(host.client.view.status).toBe('playing');
  });

  it('leave closes the connection with reason left', () => {
    const { host } = pairInLobby();
    host.client.leave();

    expect(host.client.view).toMatchObject({ status: 'closed', reason: 'left' });
  });
});
