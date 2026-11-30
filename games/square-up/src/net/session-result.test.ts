import { describe, expect, it } from 'vitest';
import type { GameResult } from './contracts.ts';
import { decideGame, NO_FACTS, type SideFacts } from './session-result.ts';

const cleared = (tick: number): SideFacts => ({ ...NO_FACTS, finish: { outcome: 'cleared', tick } });
const toppedOut = (tick: number): SideFacts => ({ ...NO_FACTS, finish: { outcome: 'toppedOut', tick } });
const YIELDED: SideFacts = { ...NO_FACTS, yielded: true };
const CLAIMED_AWAY: SideFacts = { ...NO_FACTS, claim: 'away' };
const CLAIMED_SILENT: SideFacts = { ...NO_FACTS, claim: 'silent' };
const withClaim = (side: SideFacts): SideFacts => ({ ...side, claim: 'silent' });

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
  ['a top-out within the window of a clear', toppedOut(500), cleared(540), { winner: null, reason: 'draw' }],
  ['the later of two top-outs', toppedOut(300), toppedOut(900), { winner: 1, reason: 'toppedOut' }],
  ['a claim against silence', CLAIMED_AWAY, NO_FACTS, { winner: 0, reason: 'away' }],
  ['a silent claim against silence, seat 1', NO_FACTS, CLAIMED_SILENT, { winner: 1, reason: 'silent' }],
  ['a claim after finishing, against silence', withClaim(toppedOut(500)), NO_FACTS, { winner: 0, reason: 'silent' }],
  ['a claim crossed by a clear', CLAIMED_AWAY, cleared(500), { winner: 1, reason: 'cleared' }],
  ['a claim crossed by a top-out', CLAIMED_AWAY, toppedOut(500), { winner: 0, reason: 'toppedOut' }],
  ['a claim after finishing, crossed by a yield', withClaim(cleared(500)), YIELDED, { winner: 0, reason: 'cleared' }],
  [
    'a claim after finishing, crossed by a finish',
    withClaim(cleared(900)),
    cleared(300),
    { winner: 1, reason: 'cleared' },
  ],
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
