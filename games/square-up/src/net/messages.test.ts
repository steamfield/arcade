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
    expect(parseSessionMessage(message, CONTEXT)).toEqual({ ok: true, message });
  });

  it('parses a message that came through JSON text, as the room relays it', () => {
    const text = JSON.stringify({ type: 'next', game: 2, from: OPPONENT });
    expect(parseSessionMessage(JSON.parse(text), CONTEXT)).toEqual({
      ok: true,
      message: { type: 'next', game: 2, from: OPPONENT },
    });
  });

  it.each<[string, unknown, RegExp]>([
    ['an extra field', { type: 'next', game: 2, from: OPPONENT, seat: 0 }, /seat/],
    ['a missing game', { type: 'next', from: OPPONENT }, /at game$/],
    ['a missing claim reason', { type: 'claim', game: 2, from: OPPONENT }, /at reason$/],
    ['an unknown claim reason', { type: 'claim', game: 2, reason: 'bored', from: OPPONENT }, /at reason$/],
    ['a missing away flag', { type: 'away', game: 2, from: OPPONENT }, /at away$/],
    ['a relayed message without from', { type: 'next', game: 2 }, /at from$/],
    ['a message from another peer', { type: 'next', game: 2, from: OPPONENT + 1 }, /^from peer 8, not the opponent 7$/],
    ['a fractional game', { type: 'next', game: 2.5, from: OPPONENT }, /at game$/],
    ['a lobby message', { type: 'lobby', pick: 'chill', ready: true, from: OPPONENT }, /at type$/],
    ['a string', 'next', /./],
    ['null', null, /./],
  ])('rejects %s as malformed, saying why', (_name, message, problem) => {
    const parsed = parseSessionMessage(message, CONTEXT);
    expect(parsed).toMatchObject({ ok: false, stale: false });
    expect(parsed.ok ? '' : parsed.problem).toMatch(problem);
  });

  it.each<[string, unknown]>([
    ['a claim for another game', { type: 'claim', game: 1, reason: 'away', from: OPPONENT }],
    ['a concede for another game', { type: 'concede', game: 1, from: OPPONENT }],
    ['a next for another game', { type: 'next', game: 3, from: OPPONENT }],
  ])('rejects %s as stale', (_name, message) => {
    expect(parseSessionMessage(message, CONTEXT)).toEqual({
      ok: false,
      stale: true,
      problem: `for game ${(message as { game: number }).game} during game 2`,
    });
  });
});
