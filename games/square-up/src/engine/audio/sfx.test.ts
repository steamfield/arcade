import { describe, expect, it } from 'vitest';
import type { GameEvent } from '../../logic/events.ts';
import type { Colour, FinishRecord, MoveRecord } from '../../logic/types.ts';
import { sfxFor } from './sfx.ts';

const finish: FinishRecord = { outcome: 'cleared', index: 3, tick: 100, junkApplied: 0, hash: 1 };
const record: MoveRecord = { index: 0, col: 0, row: 0, orientation: 0, tick: 1, junkApplied: 0, hash: 1 };

const lineCleared = (colour: Colour, chain: number): GameEvent => ({
  type: 'line.cleared',
  seat: 0,
  colour,
  cells: [],
  chain,
});
const locked = (hard: boolean): GameEvent => ({ type: 'piece.locked', seat: 0, index: 0, hard });

describe('sfxFor', () => {
  it.each<[string, GameEvent]>([
    ['piece.moved', { type: 'piece.moved', seat: 0, dx: 1 }],
    ['piece.rotated', { type: 'piece.rotated', seat: 0, dir: 'cw' }],
    ['piece.locked', locked(false)],
    ['line.cleared', lineCleared('p', 1)],
    ['chain.step', { type: 'chain.step', seat: 0, chain: 2 }],
    ['junk.sent', { type: 'junk.sent', seat: 0, colours: ['p', 'y'] }],
    ['junk.queued', { type: 'junk.queued', seat: 0, colours: ['p', 'y'] }],
    ['junk.dropped', { type: 'junk.dropped', seat: 0, columns: [1, 2], colours: ['p', 'y'] }],
    ['playfield.cleared', { type: 'playfield.cleared', seat: 0, finish }],
    ['playfield.toppedOut', { type: 'playfield.toppedOut', seat: 0, finish: { ...finish, outcome: 'toppedOut' } }],
    ['match.ended', { type: 'match.ended', seat: 0, winner: 0 }],
  ])('%s makes a sound', (_, event) => {
    expect(sfxFor(event)).not.toBeNull();
  });

  it.each<[string, GameEvent]>([
    ['piece.spawned', { type: 'piece.spawned', seat: 0, index: 0, colours: { a: 'p', b: 'y' } }],
    ['move.settled', { type: 'move.settled', seat: 0, record, lines: 1, triangles: 0, combo: 0 }],
    ['level.started', { type: 'level.started', seat: 0, level: 1 }],
    ['game.ended', { type: 'game.ended', seat: 0, winner: 0 }],
  ])('%s is silent', (_, event) => {
    expect(sfxFor(event)).toBeNull();
  });

  it('rotating sounds higher than moving', () => {
    const moved = sfxFor({ type: 'piece.moved', seat: 0, dx: -1 });
    const rotated = sfxFor({ type: 'piece.rotated', seat: 0, dir: 'ccw' });
    expect(rotated?.pitch).toBeGreaterThan(moved?.pitch ?? Number.POSITIVE_INFINITY);
  });

  it('a hard lock is lower than a soft one', () => {
    expect(sfxFor(locked(true))?.pitch).toBeLessThan(sfxFor(locked(false))?.pitch ?? 0);
  });

  it('the three colours clear on different pitches', () => {
    const pitches = (['p', 'y', 'v'] as const).map((colour) => sfxFor(lineCleared(colour, 1))?.pitch);
    expect(new Set(pitches).size).toBe(3);
  });

  it('each chain step clears higher than the last', () => {
    const pitches = [1, 2, 3, 4, 5, 6, 7, 8, 9].map((chain) => sfxFor(lineCleared('y', chain))?.pitch ?? 0);
    expect(pitches).toEqual([...pitches].sort((a, b) => a - b));
    expect(new Set(pitches).size).toBe(pitches.length);
  });

  it('chain steps arpeggiate upward from a higher base each step', () => {
    const first = sfxFor({ type: 'chain.step', seat: 0, chain: 2 });
    const second = sfxFor({ type: 'chain.step', seat: 0, chain: 3 });
    expect(second?.pitch).toBeGreaterThan(first?.pitch ?? 0);
    expect(first?.intervals).toEqual([...(first?.intervals ?? [])].sort((a, b) => a - b));
  });

  it('each streak step blips a rising pair of notes higher than the last, and a reset is silent', () => {
    const streak = (value: number) => sfxFor({ type: 'streak.changed', seat: 0, streak: value, expiresAt: 600 });
    const pitches = [1, 2, 3, 4, 5].map((value) => streak(value)?.pitch ?? 0);
    expect(pitches).toEqual([...pitches].sort((a, b) => a - b));
    expect(new Set(pitches).size).toBe(pitches.length);
    expect(streak(1)?.intervals).toEqual([0, 7]);
    expect(streak(0)).toBeNull();
  });

  it('only a queued junk hit ducks the music, for 300 ms', () => {
    const queued = sfxFor({ type: 'junk.queued', seat: 0, colours: ['p'] });
    const dropped = sfxFor({ type: 'junk.dropped', seat: 0, columns: [0], colours: ['p'] });
    expect(queued?.duckMusic).toBe(0.3);
    expect(dropped?.duckMusic).toBeUndefined();
  });
});
