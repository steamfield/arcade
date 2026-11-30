/**
 * The lobby one peer holds about its room, driven by the room's messages and the other peers'
 * relayed lobby messages exactly as a client would feed them in.
 */
import { StartRelaySchema } from '@arcade/api/protocol';
import { describe, expect, it } from 'vitest';
import type { DifficultyId } from '../logic/difficulty.ts';
import { createLobby, type Lobby, type LobbyOptions } from './lobby.ts';
import { type RelayedLobbyMessage, RelayedLobbyMessageSchema } from './lobby-messages.ts';

const OPTIONS: LobbyOptions = { pick: 'fresh', pace: 'classic', evenItOut: false };

/** A lobby welcomed into a room as peer `you`, with `peers` present in join order and `host` hosting. */
function welcomed(you: number, peers: number[], host: number, options: LobbyOptions = OPTIONS): Lobby {
  const lobby = createLobby(options);
  lobby.apply({ type: 'welcome', you, peers, host, phase: 'lobby' });
  return lobby;
}

/** A relayed lobby message from peer `from`. */
function entry(
  from: number,
  fields: {
    ping?: number;
    pick?: DifficultyId;
    ready?: boolean;
    pace?: 'classic' | 'modern';
    evenItOut?: boolean;
  } = {},
): RelayedLobbyMessage {
  return { type: 'lobby', from, pick: 'fresh', ready: false, ping: null, ...fields };
}

/** A two-player room, seen from peer 1 (the host), with both players ready. */
function readyPair(): Lobby {
  const lobby = welcomed(1, [1, 2], 1);
  lobby.setReady(true);
  lobby.apply(entry(2, { pick: 'rad', ready: true }));
  return lobby;
}

describe('roster', () => {
  it('marks the first peer host and the two lowest ids as the players', () => {
    const lobby = welcomed(2, [1, 2], 1);
    lobby.apply({ type: 'joined', peer: 3, host: 1 });

    expect(lobby.view.peers.map((peer) => [peer.id, peer.host, peer.player, peer.you])).toEqual([
      [1, true, true, false],
      [2, false, true, true],
      [3, false, false, false],
    ]);
  });

  it('removes a peer that leaves and follows the host the room names', () => {
    const lobby = welcomed(2, [1, 2], 1);
    lobby.apply({ type: 'left', peer: 1, host: 2 });

    expect(lobby.view.host).toBe(2);
    expect(lobby.view.peers.map((peer) => [peer.id, peer.host])).toEqual([[2, true]]);
  });

  it('ignores a lobby message from a peer it does not know', () => {
    const lobby = welcomed(1, [1], 1);
    lobby.apply(entry(9, { ready: true }));

    expect(lobby.view.peers.map((peer) => peer.id)).toEqual([1]);
  });
});

describe('picks, ready and options', () => {
  it('learns each peer pick, ready and ping from its message', () => {
    const lobby = welcomed(1, [1, 2], 1);
    lobby.apply(entry(2, { pick: 'gnarly', ready: true, ping: 40 }));

    expect(lobby.view.peers.find((peer) => peer.id === 2)).toMatchObject({ pick: 'gnarly', ready: true, ping: 40 });
  });

  it('a joiner learns the host pace and even it out from the host message only', () => {
    const lobby = welcomed(2, [1, 2], 1);
    lobby.apply(entry(1, { pace: 'modern', evenItOut: true }));
    expect(lobby.view).toMatchObject({ pace: 'modern', evenItOut: true });

    lobby.apply({ type: 'joined', peer: 3, host: 1 });
    lobby.apply(entry(3, { pace: 'classic', evenItOut: false }));
    expect(lobby.view).toMatchObject({ pace: 'modern', evenItOut: true });
  });

  it('clears the changer own ready when it changes pick, and only then', () => {
    const lobby = welcomed(1, [1, 2], 1);
    lobby.setReady(true);
    lobby.setPick('fresh');
    expect(lobby.view.peers[0]?.ready).toBe(true);

    lobby.setPick('wicked');
    expect(lobby.view.peers[0]).toMatchObject({ pick: 'wicked', ready: false });
  });

  it('the host changing options clears its own ready; a guest hearing the change clears its own', () => {
    const host = welcomed(1, [1, 2], 1);
    host.setReady(true);
    host.setOptions('modern', false);
    expect(host.view).toMatchObject({ pace: 'modern', peers: [{ ready: false }, expect.anything()] });

    const guest = welcomed(2, [1, 2], 1);
    guest.setReady(true);
    expect(guest.apply(entry(1, { pace: 'modern', evenItOut: false }))).toBe(true);
    expect(guest.view.peers[1]?.ready).toBe(false);
    expect(guest.apply(entry(1, { pace: 'modern', evenItOut: false }))).toBe(false);
  });

  it('a guest cannot change the options', () => {
    const guest = welcomed(2, [1, 2], 1);
    guest.setOptions('modern', true);

    expect(guest.view).toMatchObject({ pace: 'classic', evenItOut: false });
  });

  it('mine carries the options only from the host', () => {
    expect(welcomed(1, [1, 2], 1).mine()).toMatchObject({ pace: 'classic', evenItOut: false });
    expect(Object.keys(welcomed(2, [1, 2], 1).mine())).not.toContain('pace');
  });
});

describe('starting', () => {
  it('canStart needs the host and two ready players', () => {
    const host = welcomed(1, [1, 2], 1);
    host.apply(entry(2, { ready: true }));
    expect(host.view.canStart).toBe(false);

    host.setReady(true);
    expect(host.view.canStart).toBe(true);

    host.apply(entry(2, { ready: false }));
    expect(host.view.canStart).toBe(false);
  });

  it('a guest and a lone host cannot start', () => {
    const guest = welcomed(2, [1, 2], 1);
    guest.setReady(true);
    guest.apply(entry(1, { ready: true }));
    expect(guest.view.canStart).toBe(false);

    const alone = welcomed(1, [1], 1);
    alone.setReady(true);
    expect(alone.view.canStart).toBe(false);
  });

  it('cannot start while the room is in a match', () => {
    const host = readyPair();
    host.apply({ type: 'phase', phase: 'racing' });
    expect(host.view.canStart).toBe(false);
  });

  it('buildStart keys slots by peer id with the host at seat 0, and passes the room check', () => {
    const start = readyPair().buildStart(77);

    expect(start).toEqual({
      type: 'start',
      slots: { '1': 0, '2': 1 },
      seed: 77,
      pace: 'classic',
      evenItOut: false,
      picks: ['fresh', 'rad'],
    });
    expect(StartRelaySchema.safeParse(start).success).toBe(true);
    expect(RelayedLobbyMessageSchema.safeParse({ ...start, from: 1 }).success).toBe(true);
  });

  it('a third peer is not in the start even when ready', () => {
    const host = readyPair();
    host.apply({ type: 'joined', peer: 3, host: 1 });
    host.apply(entry(3, { ready: true }));

    expect(Object.keys(host.buildStart(1).slots)).toEqual(['1', '2']);
  });

  it('buildStart throws naming why when the lobby cannot start', () => {
    expect(() => welcomed(1, [1, 2], 1).buildStart(1)).toThrow(/ready/);
    expect(() => welcomed(2, [1, 2], 1).buildStart(1)).toThrow(/not host/);
  });

  it('resetReady unreadies everyone', () => {
    const lobby = readyPair();
    lobby.resetReady();

    expect(lobby.view.peers.map((peer) => peer.ready)).toEqual([false, false]);
  });
});

describe('messages', () => {
  it('rejects a start naming an unknown difficulty, a bad seat map or an extra field', () => {
    const good = readyPair().buildStart(1);
    const parse = (message: object) => RelayedLobbyMessageSchema.safeParse({ ...message, from: 1 }).success;

    expect(parse(good)).toBe(true);
    expect(parse({ ...good, picks: ['fresh', 'hardcore'] })).toBe(false);
    expect(parse({ ...good, slots: { '1': 0, '2': 0 } })).toBe(false);
    expect(parse({ ...good, slots: { '1': 0 } })).toBe(false);
    expect(parse({ ...good, extra: 1 })).toBe(false);
  });

  it('rejects a lobby message with a missing field', () => {
    expect(RelayedLobbyMessageSchema.safeParse({ type: 'lobby', from: 2, ready: true }).success).toBe(false);
  });
});
