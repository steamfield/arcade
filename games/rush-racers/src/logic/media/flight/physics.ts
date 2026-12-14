/**
 * Flying: velocity, facing and the flyer's own motion state for one tick, the flight medium's
 * `applyIntent`. Position is moved by `race/move.ts`. Gravity always pulls; a fresh Up press
 * (`move.y < -0.5`) flaps, Up held caps the fall (a glide), Down held dives, and letting go of Down
 * carries the dive into forward speed. Left and right steer toward a cruise speed with momentum. The
 * dash is a forward burst that pops puff clouds for a few ticks (`flightRamsCoral`). Wind cells push
 * along their arrow and fog lowers cruise. Every number comes from the `tuning` passed in (the
 * world's effective tuning), so a course's overrides and Easy's lighter gravity apply.
 */
import { type EventSink, TICK_DT } from '@arcade/core';
import { jumpMulFor } from '../../abilities.ts';
import type { GameEvent } from '../../events.ts';
import { approach } from '../../num.ts';
import type { Body, Intent, MoveModifiers, Racer } from '../../types.ts';
import type { MediumEnv, MediumTuning } from '../types.ts';
import { cruiseSpeed, forceScale, windDrift } from './cruise.ts';
import { type FlightEnv, type FlightMotion, flightEnv, flightMotion } from './data.ts';

/** Up counts as held past this far up the stick. */
const UP_THRESHOLD = -0.5;
/** Down counts as held past this far down the stick. */
const DOWN_THRESHOLD = 0.5;
/** How many ticks early the next flap can be tapped. */
const FLAP_BUFFER_TICKS = 4;

/** Fresh motion state for a flyer at its start, which is its first safe spot. */
export function createFlightMotion(body: Body): FlightMotion {
  return {
    kind: 'flight',
    upWasHeld: false,
    flapCooldown: 0,
    bufferedFlap: null,
    diving: false,
    dashWindow: 0,
    lastSafe: { x: body.x, y: body.y },
    parkedAt: { x: body.x, y: body.y },
  };
}

/**
 * One tick of flight. A fresh Up press waits up to four ticks for cooldown, then sets
 * `vy` to at most `-flapLift * jumpMulFor(racer)` and emits `racer.flapped` (never `racer.kicked`,
 * so it spends no dash charge). The dash sets `vx` to `kick * kickMul` times the racer's share of
 * `forceMul` (`forceScale`) along facing, leaves `vy`, opens the puff-popping window and emits
 * `racer.kicked`. A dive's carry is scaled by the same share, so `forceMul` reaches every horizontal
 * speed a flyer has as it reaches cruise. A stunned or trapped flyer's dive ends with no carry.
 * Horizontal speed never passes `tuning.maxSpeed`. A fallen racer (`status.fallen`) is held still
 * with no gravity.
 *
 * @param dt Tick length in seconds.
 * @throws {Error} When the racer's motion or `env` isn't flight's, or `tuning` lacks one of flight's extras.
 */
export function applyFlightIntent(
  racer: Racer,
  intent: Intent,
  env: MediumEnv,
  tuning: MediumTuning,
  mods: MoveModifiers,
  events: EventSink<GameEvent>,
  dt: number,
): void {
  const motion = flightMotion(racer.motion);
  const air = flightEnv(env);
  const extra = flightExtra(tuning);
  const { body } = racer;
  if (motion.flapCooldown > 0) motion.flapCooldown -= 1;
  if (motion.dashWindow > 0) motion.dashWindow -= 1;
  if (racer.status.fallen > 0) {
    park(racer, motion);
    return;
  }
  const upHeld = intent.move.y < UP_THRESHOLD;
  const downHeld = intent.move.y > DOWN_THRESHOLD;
  const pressed = upHeld && !motion.upWasHeld;
  motion.upWasHeld = upHeld;
  // Stunned or trapped, the stick reads as let go; a dive it ends that way pays no carry, so a hit's
  // knockback stays a knockback.
  const knockedOut = racer.status.stunned > 0 || racer.status.trapped > 0;
  const carry = knockedOut ? 0 : diveCarryOnRelease(motion, body.vy, downHeld, extra) * forceScale(mods);
  motion.diving = downHeld;
  updateFacing(racer, intent.move.x);

  cruise(body, intent.move.x, air, tuning, extra, mods, dt);
  body.vx += racer.facing * carry;
  fall(body, upHeld, downHeld, air, extra, dt);
  if (takeFlap(racer, motion, pressed, downHeld || knockedOut)) flap(racer, motion, extra, events);
  dashOrCoolDown(racer, motion, intent.kick, tuning, extra, mods, events);
  body.vx = Math.min(tuning.maxSpeed, Math.max(-tuning.maxSpeed, body.vx));
}

/**
 * True when a fresh Up press on the next tick flaps. `applyFlightIntent` takes a tick off the flap
 * cooldown before it tries the flap, so a cooldown of 1 is already ready.
 */
export function flapReadyNextTick(motion: FlightMotion): boolean {
  return motion.flapCooldown <= 1;
}

/**
 * Px a dash carries a flyer while it still pops puff clouds: the dash's launch speed over its
 * `dashTicks` window, ignoring drag and steering.
 *
 * @throws {Error} When `tuning` lacks one of flight's extras.
 */
export function dashReachPx(tuning: MediumTuning, mods: MoveModifiers): number {
  return dashSpeed(tuning, mods) * flightExtra(tuning).dashTicks * TICK_DT;
}

/** True while the racer's last dash still pops puff clouds it touches: flight's `ramsCoral`. */
export function flightRamsCoral(racer: Racer): boolean {
  return racer.status.dashing > 0 || flightMotion(racer.motion).dashWindow > 0;
}

/** The extras flight reads from `tuning.extra`. */
const FLIGHT_EXTRAS = [
  'cruise',
  'gravity',
  'maxFall',
  'flapLift',
  'flapCooldownTicks',
  'glideFall',
  'diveAccel',
  'diveMaxFall',
  'diveCarry',
  'dashTicks',
  'respawnTicks',
  'respawnInvulnTicks',
  'windSpeed',
  'draftForce',
  'fogCruiseMul',
] as const;

/** Flight's extras from the tuning, by name. */
export type FlightExtra = Record<(typeof FLIGHT_EXTRAS)[number], number>;

/**
 * Reads flight's extras from `tuning`.
 *
 * @throws {Error} When an extra is missing, which means the tuning isn't flight's.
 */
export function flightExtra(tuning: MediumTuning): FlightExtra {
  const entries = FLIGHT_EXTRAS.map((key) => {
    const value = tuning.extra[key];
    if (value === undefined) {
      throw new Error(`Flight tuning has no extra '${key}'; pass flight's tuning (effectiveTuning)`);
    }
    return [key, value] as const;
  });
  return Object.fromEntries(entries) as FlightExtra;
}

/** A fallen flyer waits out of sight: no velocity, so no gravity carries it further, and no dash window. */
function park(racer: Racer, motion: FlightMotion): void {
  racer.body.vx = 0;
  racer.body.vy = 0;
  motion.dashWindow = 0;
  motion.bufferedFlap = null;
  coolDownKick(racer);
}

/**
 * Forward speed, px/s, a dive hands on: `diveCarry` of the downward speed `vy` on the tick Down is
 * let go after a dive, else 0.
 */
function diveCarryOnRelease(motion: FlightMotion, vy: number, downHeld: boolean, extra: FlightExtra): number {
  if (!motion.diving || downHeld) return 0;
  return Math.max(0, vy) * extra.diveCarry;
}

/** Faces the way the flyer is steering; no horizontal input keeps the old facing. */
function updateFacing(racer: Racer, moveX: number): void {
  if (moveX > 0) racer.facing = 1;
  else if (moveX < 0) racer.facing = -1;
}

/**
 * Moves `vx` toward cruise (plus any gust) in the held direction at `force`. Over that speed while
 * still steering that way, the surplus bleeds at `drag`; with no stick, the flyer coasts down to the
 * gust's drift at `drag`.
 */
function cruise(
  body: Body,
  wanted: number,
  air: FlightEnv,
  tuning: MediumTuning,
  extra: FlightExtra,
  mods: MoveModifiers,
  dt: number,
): void {
  const top = cruiseSpeed(extra, mods, air);
  const drift = windDrift(extra, air);
  const friction = tuning.drag * mods.dragMul * dt;
  if (wanted === 0) {
    body.vx = approach(body.vx, drift, friction);
    return;
  }
  const target = Math.sign(wanted) * top + drift;
  const over = Math.sign(body.vx) === Math.sign(target) && Math.abs(body.vx) > Math.abs(target);
  if (over) body.vx = Math.sign(body.vx) * Math.max(Math.abs(body.vx) - friction, Math.abs(target));
  else body.vx = approach(body.vx, target, tuning.force * forceScale(mods) * dt);
}

/**
 * Gravity, or the dive's pull while Down is held, plus any updraft or downdraft, with the fall
 * capped at `diveMaxFall` diving, `glideFall` with Up held and `maxFall` otherwise. An updraft
 * stronger than gravity never lifts a flyer faster than `maxFall`; a rise already faster than that
 * is left alone.
 */
function fall(body: Body, upHeld: boolean, downHeld: boolean, air: FlightEnv, extra: FlightExtra, dt: number): void {
  const draft = (air.wind?.y ?? 0) * extra.draftForce;
  const pull = downHeld ? extra.diveAccel : extra.gravity;
  const cap = downHeld ? extra.diveMaxFall : upHeld ? extra.glideFall : extra.maxFall;
  const fastestRise = Math.min(body.vy, -extra.maxFall);
  body.vy = Math.max(fastestRise, Math.min(cap, body.vy + (pull + draft) * dt));
}

/** Consumes a fresh or buffered press on the first available tick. */
function takeFlap(racer: Racer, motion: FlightMotion, pressed: boolean, cancelled: boolean): boolean {
  const { invulnerable } = racer.status;
  // Every landed hit renews protection, including a shield pop or an item lost without a stun.
  if (cancelled || (motion.bufferedFlap && invulnerable > motion.bufferedFlap.invulnerable)) {
    motion.bufferedFlap = null;
  }
  if (cancelled) return false;
  if (motion.flapCooldown > 0) {
    if (pressed && motion.flapCooldown <= FLAP_BUFFER_TICKS) motion.bufferedFlap = { invulnerable };
    return false;
  }
  const flap = pressed || motion.bufferedFlap !== null;
  motion.bufferedFlap = null;
  return flap;
}

/** Sets the flyer rising at least `flapLift` times its jump multiplier, starts the flap cooldown and emits `racer.flapped`. */
function flap(racer: Racer, motion: FlightMotion, extra: FlightExtra, events: EventSink<GameEvent>): void {
  racer.body.vy = Math.min(racer.body.vy, -extra.flapLift * jumpMulFor(racer));
  motion.flapCooldown = extra.flapCooldownTicks;
  events.emit({ type: 'racer.flapped', id: racer.id });
}

/** Dashes when the button is pressed and the dash is ready; otherwise runs the cooldown down a tick. */
function dashOrCoolDown(
  racer: Racer,
  motion: FlightMotion,
  kick: boolean,
  tuning: MediumTuning,
  extra: FlightExtra,
  mods: MoveModifiers,
  events: EventSink<GameEvent>,
): void {
  if (kick && racer.kickCooldown === 0) {
    racer.body.vx = racer.facing * dashSpeed(tuning, mods);
    motion.dashWindow = extra.dashTicks;
    racer.kickCooldown = mods.kickCooldownTicks;
    events.emit({ type: 'racer.kicked', id: racer.id });
    return;
  }
  coolDownKick(racer);
}

/** Horizontal speed, px/s, a dash sets along facing: `kick` times `kickMul` and the racer's share of `forceMul`. */
function dashSpeed(tuning: MediumTuning, mods: MoveModifiers): number {
  return tuning.kick * mods.kickMul * forceScale(mods);
}

/** Takes a tick off the kick cooldown, stopping at 0. */
function coolDownKick(racer: Racer): void {
  if (racer.kickCooldown > 0) racer.kickCooldown -= 1;
}
