import { EventLog } from '@arcade/core';
import { describe, expect, it } from 'vitest';
import type { GameEvent } from './events.ts';
import { setCell } from './grid.ts';
import { hashPlayfield } from './hash.ts';
import { createPlayfield, type Playfield, type PlayfieldConfig, stepPlayfield } from './playfield.ts';
import { type Intent, NO_INTENT } from './types.ts';

const CONFIG: PlayfieldConfig = {
  seat: 0,
  level: 3,
  speed: 'low',
  pace: 'modern',
  boardSeed: 5,
  sequenceSeed: 6,
  junkSeed: 7,
};

function newPlayfield(): Playfield {
  return createPlayfield(CONFIG, new EventLog<GameEvent>());
}

function step(pf: Playfield, held: Partial<Intent>, ticks: number): void {
  for (let tick = 0; tick < ticks; tick++)
    stepPlayfield(pf, { ...NO_INTENT, ...held, hardDrop: Boolean(held.hardDrop) && tick === 0 });
}

/** Locks the first pair after `waitTicks` idle ticks, then runs until the second pair is in play. */
function lockFirstPieceAfter(waitTicks: number): Playfield {
  const pf = newPlayfield();
  step(pf, {}, waitTicks);
  step(pf, { hardDrop: true }, 1);
  for (let guard = 0; guard < 200 && !(pf.phase === 'falling' && pf.pieceIndex === 2); guard++) step(pf, {}, 1);
  if (pf.pieceIndex !== 2) throw new Error('lockFirstPieceAfter: the second pair never spawned');
  return pf;
}

describe('hashPlayfield', () => {
  it('is the same for playfields that reach one settled board with different timing', () => {
    const quick = lockFirstPieceAfter(0);
    const slow = lockFirstPieceAfter(5);
    expect(slow.tick).toBeGreaterThan(quick.tick);
    expect(hashPlayfield(slow)).toBe(hashPlayfield(quick));
  });

  it('is the same for two playfields built from one config', () => {
    expect(hashPlayfield(newPlayfield())).toBe(hashPlayfield(newPlayfield()));
  });

  it('changes when a cell changes', () => {
    const changed = newPlayfield();
    setCell(changed.grid, 0, 0, { kind: 'square', colour: 'p', link: 'none' });
    expect(hashPlayfield(changed)).not.toBe(hashPlayfield(newPlayfield()));
  });

  it('changes when the score changes', () => {
    const changed = newPlayfield();
    changed.score += 100;
    expect(hashPlayfield(changed)).not.toBe(hashPlayfield(newPlayfield()));
  });

  it('changes when the number of junk batches applied changes', () => {
    const changed = newPlayfield();
    changed.junkApplied += 1;
    expect(hashPlayfield(changed)).not.toBe(hashPlayfield(newPlayfield()));
  });
});
