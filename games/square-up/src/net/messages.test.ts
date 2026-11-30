import { describe, expect, it } from 'vitest';
import { parseSessionMessage } from './messages.ts';

const OPPONENT = 7;
const CONTEXT = { game: 2, from: OPPONENT };

describe('session messages', () => {
  it.each([
    { type: 'next', game: 2, from: OPPONENT },
    { type: 'claim', game: 2, reason: 'away', from: OPPONENT },
    { type: 'claim', game: 2, reason: 'silent', from: OPPONENT },
    { type: 'concede', game: 2, from: OPPONENT },
    { type: 'away', game: 2, away: true, from: OPPONENT },
    { type: 'away', game: 1, away: false, from: OPPONENT },
  ])('parses $type for game $game', (message) => {
    expect(parseSessionMessage(message, CONTEXT)).toEqual(message);
  });

  it('parses a message that came through JSON text, as the room relays it', () => {
    const text = JSON.stringify({ type: 'next', game: 2, from: OPPONENT });
    expect(parseSessionMessage(JSON.parse(text), CONTEXT)).toEqual({ type: 'next', game: 2, from: OPPONENT });
  });

  it.each<[string, unknown]>([
    ['an extra field', { type: 'next', game: 2, from: OPPONENT, seat: 0 }],
    ['a missing game', { type: 'next', from: OPPONENT }],
    ['a missing claim reason', { type: 'claim', game: 2, from: OPPONENT }],
    ['an unknown claim reason', { type: 'claim', game: 2, reason: 'bored', from: OPPONENT }],
    ['a missing away flag', { type: 'away', game: 2, from: OPPONENT }],
    ['a claim for another game', { type: 'claim', game: 1, reason: 'away', from: OPPONENT }],
    ['a concede for another game', { type: 'concede', game: 1, from: OPPONENT }],
    ['a next for another game', { type: 'next', game: 3, from: OPPONENT }],
    ['a relayed message without from', { type: 'next', game: 2 }],
    ['a message from another peer', { type: 'next', game: 2, from: OPPONENT + 1 }],
    ['a fractional game', { type: 'next', game: 2.5, from: OPPONENT }],
    ['a lobby message', { type: 'lobby', pick: 'chill', ready: true, from: OPPONENT }],
    ['a string', 'next'],
    ['null', null],
  ])('rejects %s', (_name, message) => {
    expect(parseSessionMessage(message, CONTEXT)).toBeNull();
  });
});
