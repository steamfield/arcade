import { describe, expect, it } from 'vitest';
import type { FinishRecord, MoveRecord } from '../logic/types.ts';
import {
  decodeFrame,
  encodeFinish,
  encodeLock,
  encodePose,
  encodeWatermark,
  encodeYield,
  type Frame,
} from './codec.ts';

const MAX_U16 = 0xffff;
const MAX_U32 = 0xffffffff;

const LOCKS: MoveRecord[] = [
  { index: 0, col: 0, row: 0, orientation: 0, tick: 0, junkApplied: 0, hash: 0 },
  { index: MAX_U16, col: 7, row: 15, orientation: 3, tick: MAX_U32, junkApplied: MAX_U16, hash: MAX_U32 },
  { index: 312, col: 6, row: 9, orientation: 1, tick: 48_000, junkApplied: 7, hash: 0x8000_0001 },
  { index: 5, col: 3, row: 14, orientation: 2, tick: 900, junkApplied: 0, hash: 123_456 },
];

const FINISHES: FinishRecord[] = [
  { outcome: 'cleared', index: 0, tick: 0, junkApplied: 0, hash: 0 },
  { outcome: 'toppedOut', index: MAX_U16, tick: MAX_U32, junkApplied: MAX_U16, hash: MAX_U32 },
];

describe('binary frames', () => {
  it.each(LOCKS)('round-trips a lock: %o', (record) => {
    const bytes = encodeLock(record);
    expect(bytes.length).toBeLessThanOrEqual(16);
    expect(decodeFrame(bytes)).toEqual({ kind: 'lock', record } satisfies Frame);
  });

  it.each(FINISHES)('round-trips a finish: %o', (record) => {
    expect(decodeFrame(encodeFinish(record))).toEqual({ kind: 'finish', record } satisfies Frame);
  });

  it.each(LOCKS)('round-trips a five-byte pose with the same placement as a lock: %o', (record) => {
    const { index, col, row, orientation } = record;
    const pose = { index, col, row, orientation };
    const bytes = encodePose(pose);
    expect([...bytes]).toEqual([5, ...encodeLock(record).subarray(1, 5)]);
    expect(decodeFrame(bytes)).toEqual({ kind: 'pose', pose });
  });

  it.each([0, 1, MAX_U32])('round-trips a yield and a watermark at tick %d', (tick) => {
    expect(decodeFrame(encodeYield(tick))).toEqual({ kind: 'yield', tick });
    expect(decodeFrame(encodeWatermark(tick))).toEqual({ kind: 'watermark', tick });
  });

  it('reads a frame that sits inside a larger buffer, as a transport may hand it over', () => {
    const lock = encodeLock(LOCKS[1] as MoveRecord);
    const padded = new Uint8Array(lock.length + 3);
    padded.set(lock, 3);
    expect(decodeFrame(padded.subarray(3))).toEqual({ kind: 'lock', record: LOCKS[1] });
  });

  it('refuses to encode a field that does not fit its bytes', () => {
    const lock = LOCKS[0] as MoveRecord;
    expect(() => encodeLock({ ...lock, index: MAX_U16 + 1 })).toThrow(/index 65536/);
    expect(() => encodeLock({ ...lock, row: 16 })).toThrow(/row 16/);
    expect(() => encodeYield(-1)).toThrow(/tick -1/);
  });
});

describe('decoding a frame this build does not understand', () => {
  const lock = encodeLock(LOCKS[1] as MoveRecord);
  const pose = encodePose({ index: 0, col: 3, row: 0, orientation: 0 });
  const cases: [string, Uint8Array][] = [
    ['an empty frame', new Uint8Array(0)],
    ['an unknown tag', Uint8Array.from([9, 0, 0, 0, 0])],
    ['a lock one byte short', lock.subarray(0, lock.length - 1)],
    ['a lock one byte long', Uint8Array.from([...lock, 0])],
    ['a finish with a yield length', Uint8Array.from([2, 0, 0, 0, 0])],
    ['a watermark one byte long', Uint8Array.from([...encodeWatermark(1), 0])],
    ['a finish with an unknown outcome', Uint8Array.from(encodeFinish(FINISHES[0] as FinishRecord)).fill(7, 1, 2)],
    ['a lock with reserved placement bits set', Uint8Array.from(lock).fill(0xff, 3, 5)],
    ['a pose one byte short', pose.subarray(0, 4)],
    ['a pose one byte long', Uint8Array.from([...pose, 0])],
    ['a pose with reserved placement bits set', Uint8Array.from(pose).fill(0x02, 4)],
  ];

  it.each(cases)('returns null for %s', (_name, bytes) => {
    expect(decodeFrame(bytes)).toBeNull();
  });
});
