import { describe, expect, it } from 'vitest';
import { createVoicePool, type PoolVoice } from './voice-pool.ts';

/** A voice that records whether it was cut. */
function voice(endTime: number): PoolVoice & { wasCut: boolean } {
  const made = {
    endTime,
    wasCut: false,
    cut: () => {
      made.wasCut = true;
    },
  };
  return made;
}

describe('voice pool', () => {
  it('cuts the oldest voice when a ninth would sound', () => {
    const pool = createVoicePool(8);
    const voices = Array.from({ length: 9 }, () => voice(10));
    for (const v of voices) pool.add(v, 0);
    expect(voices.map((v) => v.wasCut)).toEqual([true, false, false, false, false, false, false, false, false]);
  });

  it('does not count voices that have already finished', () => {
    const pool = createVoicePool(2);
    const done = voice(1);
    const live = voice(10);
    pool.add(done, 0);
    pool.add(live, 0);
    pool.add(voice(10), 2);
    expect(done.wasCut).toBe(false);
    expect(live.wasCut).toBe(false);
  });
});
