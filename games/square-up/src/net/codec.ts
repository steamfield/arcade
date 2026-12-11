/**
 * The binary frames one session sends the other, little-endian with a one-byte tag:
 *
 * - lock (15 bytes): tag 1, piece index u16, placement u16, tick u32, junk applied u16, hash u32.
 *   The placement holds the column in bits 0-2, the row in bits 3-6 and the orientation in bits
 *   7-8; the other bits are reserved and must be 0.
 * - finish (14 bytes): tag 2, outcome u8 (0 cleared, 1 topped out), pieces spawned u16, tick u32,
 *   junk applied u16, hash u32.
 * - yield (5 bytes): tag 3, the yielding board's tick u32.
 * - watermark (5 bytes): tag 4, the sender's session tick u32.
 * - pose (5 bytes): tag 5, piece index u16, placement u16 packed as in a lock.
 */
import type { FinishRecord, MoveRecord, Orientation } from '../logic/types.ts';
import type { PairPose } from './pose.ts';

/** A decoded frame. */
export type Frame =
  | { kind: 'lock'; record: MoveRecord }
  | { kind: 'finish'; record: FinishRecord }
  | { kind: 'yield'; tick: number }
  | { kind: 'watermark'; tick: number }
  | { kind: 'pose'; pose: PairPose };

const TAG_LOCK = 1;
const TAG_FINISH = 2;
const TAG_YIELD = 3;
const TAG_WATERMARK = 4;
const TAG_POSE = 5;
const LOCK_LENGTH = 15;
const FINISH_LENGTH = 14;
const TICK_FRAME_LENGTH = 5;
const POSE_LENGTH = 5;

const COL_BITS = 0b111;
const ROW_SHIFT = 3;
const ROW_BITS = 0b1111;
const ORIENTATION_SHIFT = 7;
const ORIENTATION_BITS = 0b11;
const PLACEMENT_BITS = 0b1_1111_1111;

const OUTCOMES: readonly FinishRecord['outcome'][] = ['cleared', 'toppedOut'];

/**
 * Checks a field fits in `max` before it is written.
 *
 * @throws {Error} When the value is not a whole number from 0 to `max`.
 */
function checked(frame: string, field: string, value: number, max: number): number {
  if (!Number.isInteger(value) || value < 0 || value > max) {
    throw new Error(`${frame}: ${field} ${value} does not fit; it must be a whole number from 0 to ${max}`);
  }
  return value;
}

function frameOf(tag: number, length: number): { bytes: Uint8Array; view: DataView } {
  const bytes = new Uint8Array(length);
  bytes[0] = tag;
  return { bytes, view: new DataView(bytes.buffer) };
}

function writePose(view: DataView, name: string, pose: PairPose): void {
  const placement =
    checked(name, 'col', pose.col, COL_BITS) |
    (checked(name, 'row', pose.row, ROW_BITS) << ROW_SHIFT) |
    (checked(name, 'orientation', pose.orientation, ORIENTATION_BITS) << ORIENTATION_SHIFT);
  view.setUint16(1, checked(name, 'index', pose.index, 0xffff), true);
  view.setUint16(3, placement, true);
}

/**
 * A lock frame for one move record.
 *
 * @throws {Error} When a field is outside the range its bytes hold.
 */
export function encodeLock(record: MoveRecord): Uint8Array {
  const name = 'encodeLock';
  const { bytes, view } = frameOf(TAG_LOCK, LOCK_LENGTH);
  writePose(view, name, record);
  view.setUint32(5, checked(name, 'tick', record.tick, 0xffffffff), true);
  view.setUint16(9, checked(name, 'junkApplied', record.junkApplied, 0xffff), true);
  view.setUint32(11, checked(name, 'hash', record.hash, 0xffffffff), true);
  return bytes;
}

/**
 * A cosmetic update for the pair in play.
 *
 * @throws {Error} When a field is outside the range its bytes hold.
 */
export function encodePose(pose: PairPose): Uint8Array {
  const { bytes, view } = frameOf(TAG_POSE, POSE_LENGTH);
  writePose(view, 'encodePose', pose);
  return bytes;
}

/**
 * A finish frame for one finish record.
 *
 * @throws {Error} When a field is outside the range its bytes hold.
 */
export function encodeFinish(record: FinishRecord): Uint8Array {
  const name = 'encodeFinish';
  const { bytes, view } = frameOf(TAG_FINISH, FINISH_LENGTH);
  bytes[1] = OUTCOMES.indexOf(record.outcome);
  view.setUint16(2, checked(name, 'index', record.index, 0xffff), true);
  view.setUint32(4, checked(name, 'tick', record.tick, 0xffffffff), true);
  view.setUint16(8, checked(name, 'junkApplied', record.junkApplied, 0xffff), true);
  view.setUint32(10, checked(name, 'hash', record.hash, 0xffffffff), true);
  return bytes;
}

function encodeTickFrame(name: string, tag: number, tick: number): Uint8Array {
  const { bytes, view } = frameOf(tag, TICK_FRAME_LENGTH);
  view.setUint32(1, checked(name, 'tick', tick, 0xffffffff), true);
  return bytes;
}

/**
 * A yield frame: the sender heard the other's finish while playing and froze its board at `tick`.
 *
 * @throws {Error} When the tick does not fit 32 bits.
 */
export function encodeYield(tick: number): Uint8Array {
  return encodeTickFrame('encodeYield', TAG_YIELD, tick);
}

/**
 * A watermark frame, sent when nothing else went out for a while, to prove the sender is alive.
 *
 * @throws {Error} When the tick does not fit 32 bits.
 */
export function encodeWatermark(tick: number): Uint8Array {
  return encodeTickFrame('encodeWatermark', TAG_WATERMARK, tick);
}

function readPose(view: DataView): PairPose | null {
  const placement = view.getUint16(3, true);
  if ((placement & ~PLACEMENT_BITS) !== 0) return null;
  return {
    index: view.getUint16(1, true),
    col: placement & COL_BITS,
    row: (placement >> ROW_SHIFT) & ROW_BITS,
    orientation: ((placement >> ORIENTATION_SHIFT) & ORIENTATION_BITS) as Orientation,
  };
}

function decodeLock(view: DataView): Frame | null {
  const pose = readPose(view);
  if (!pose) return null;
  const record: MoveRecord = {
    ...pose,
    tick: view.getUint32(5, true),
    junkApplied: view.getUint16(9, true),
    hash: view.getUint32(11, true),
  };
  return { kind: 'lock', record };
}

function decodeFinish(view: DataView): Frame | null {
  const outcome = OUTCOMES[view.getUint8(1)];
  if (!outcome) return null;
  const record: FinishRecord = {
    outcome,
    index: view.getUint16(2, true),
    tick: view.getUint32(4, true),
    junkApplied: view.getUint16(8, true),
    hash: view.getUint32(10, true),
  };
  return { kind: 'finish', record };
}

/** The frame in `bytes`, or null when the tag is unknown, the length is wrong or a field is invalid. */
export function decodeFrame(bytes: Uint8Array): Frame | null {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const tag = bytes[0];
  if (tag === TAG_LOCK && bytes.length === LOCK_LENGTH) return decodeLock(view);
  if (tag === TAG_FINISH && bytes.length === FINISH_LENGTH) return decodeFinish(view);
  if (tag === TAG_POSE && bytes.length === POSE_LENGTH) {
    const pose = readPose(view);
    return pose && { kind: 'pose', pose };
  }
  if (bytes.length !== TICK_FRAME_LENGTH) return null;
  if (tag === TAG_YIELD) return { kind: 'yield', tick: view.getUint32(1, true) };
  if (tag === TAG_WATERMARK) return { kind: 'watermark', tick: view.getUint32(1, true) };
  return null;
}
