import { describe, expect, it } from 'vitest';
import type { GameResult } from './contracts.ts';
import { decideGame, NO_FACTS, type SideFacts } from './session-result.ts';

const cleared = (tick: number): SideFacts => ({ ...NO_FACTS, finish: { outcome: 'cleared', tick } });
const toppedOut = (tick: number): SideFacts => ({ ...NO_FACTS, finish: { outcome: 'toppedOut', tick } });
const YIELDED: SideFacts = { ...NO_FACTS, yielded: true };
const CLAIMED_AWAY: SideFacts = { ...NO_FACTS, claim: 'away' };
const CLAIMED_SILENT: SideFacts = { ...NO_FACTS, claim: 'silent' };
const CONCEDED: SideFacts = { ...NO_FACTS, conceded: true };
const withClaim = (side: SideFacts): SideFacts => ({ ...side, claim: 'silent' });
/** A claimer that heard a finish instead of a concede, dropped its claim and yielded. */
const dropped = (side: SideFacts): SideFacts => ({ ...side, yielded: true });

type Row = [string, SideFacts, SideFacts, GameResult | null];

const ROWS: Row[] = [
  ['nothing said yet', NO_FACTS, NO_FACTS, null],
  ['a finish waiting for an answer', cleared(500), NO_FACTS, null],
  ['a yield waiting for an answer', YIELDED, NO_FACTS, null],
  ['a clear against a yield', cleared(500), YIELDED, { winner: 0, reason: 'cleared' }],
  ['a top-out against a yield', toppedOut(500), YIELDED, { winner: 1, reason: 'toppedOut' }],
  ['two clears on one tick', cleared(500), cleared(500), { winner: null, reason: 'draw' }],
  ['two clears 60 ticks apart', cleared(500), cleared(560), { winner: null, reason: 'draw' }],
  ['two clears exactly 120 apart', cleared(500), cleared(620), { winner: null, reason: 'draw' }],
  ['two clears 121 apart', cleared(500), cleared(621), { winner: 0, reason: 'cleared' }],
  ['the earlier of two clears, seat 1', cleared(900), cleared(300), { winner: 1, reason: 'cleared' }],
  ['a clear against an earlier top-out', cleared(900), toppedOut(300), { winner: 0, reason: 'cleared' }],
  ['a clear against a later top-out', cleared(300), toppedOut(900), { winner: 0, reason: 'cleared' }],
  ['a top-out within the window of a clear', toppedOut(500), cleared(540), { winner: 1, reason: 'cleared' }],
  ['a top-out within the window after a clear', cleared(500), toppedOut(620), { winner: 0, reason: 'cleared' }],
  ['a clear and a top-out on one tick', toppedOut(500), cleared(500), { winner: 1, reason: 'cleared' }],
  ['two top-outs on one tick', toppedOut(500), toppedOut(500), { winner: null, reason: 'draw' }],
  ['two top-outs exactly 120 apart', toppedOut(500), toppedOut(620), { winner: null, reason: 'draw' }],
  ['two top-outs 121 apart', toppedOut(500), toppedOut(621), { winner: 1, reason: 'toppedOut' }],
  ['the later of two top-outs', toppedOut(300), toppedOut(900), { winner: 1, reason: 'toppedOut' }],
  ['a claim with no answer yet', CLAIMED_AWAY, NO_FACTS, null],
  ['a claim answered by a concede', CLAIMED_AWAY, CONCEDED, { winner: 0, reason: 'away' }],
  ['a silent claim answered by a concede, seat 1', CONCEDED, CLAIMED_SILENT, { winner: 1, reason: 'silent' }],
  ['a claim met by a finish, before the claimer yields', CLAIMED_AWAY, cleared(500), null],
  ['a dropped claim against a clear', dropped(CLAIMED_AWAY), cleared(500), { winner: 1, reason: 'cleared' }],
  ['a dropped claim against a top-out', dropped(CLAIMED_AWAY), toppedOut(500), { winner: 0, reason: 'toppedOut' }],
  ['a finish with a claim from the same side', withClaim(cleared(500)), NO_FACTS, null],
  ['two crossed claims', CLAIMED_AWAY, CLAIMED_SILENT, { winner: null, reason: 'draw' }],
];

function mirrored(result: GameResult | null): GameResult | null {
  if (!result || result.winner === null) return result;
  return { ...result, winner: result.winner === 0 ? 1 : 0 };
}

describe('deciding an online game', () => {
  it.each(ROWS)('%s', (_name, seat0, seat1, expected) => {
    expect(decideGame([seat0, seat1])).toEqual(expected);
  });

  it.each(ROWS)('gives the mirrored result with the seats swapped: %s', (_name, seat0, seat1, expected) => {
    expect(decideGame([seat1, seat0])).toEqual(mirrored(expected));
  });
});
