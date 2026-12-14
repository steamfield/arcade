/** Jet Fins and the Reef Cannonball share a timed bonk window. Movement follows the medium. */
import { isAirAt } from '../level/query.ts';
import { effectiveTuning, mediumOf } from '../media/index.ts';
import { centreOf } from '../racers.ts';
import type { Racer, Vec, World } from '../types.ts';
import { CANNONBALL, DASH } from './tuning.ts';

/**
 * The direction a burst will take. A jump or flap never tilts a horizontal burst.
 * @throws {Error} When the world's medium is unknown.
 */
export function burstAim(world: World, racer: Racer, aim: Vec): Vec {
  if (horizontalOnly(world, racer)) return { x: Math.sign(aim.x) || racer.facing, y: 0 };
  return aim;
}

function horizontalOnly(world: World, racer: Racer): boolean {
  const centre = centreOf(racer);
  return mediumOf(world).effects.dashAxes === 'horizontal' || isAirAt(world.level, centre.x, centre.y);
}

/**
 * Starts a burst with a unit aim. A drifter gets one impulse so steering and wells still work.
 * @throws {Error} When the course or medium is unknown or its tuning is invalid.
 */
export function fireJets(world: World, racer: Racer, aim: Vec): void {
  racer.status.dashing = DASH.ticks;
  racer.dashDir = burstAim(world, racer, aim);
  const { effects } = mediumOf(world);
  if (effects.gravityWells) {
    pushDrifter(racer, effectiveTuning(world).maxSpeed);
    return;
  }
  if (effects.dashAxes === 'horizontal') {
    const forward = racer.body.vx * racer.dashDir.x;
    racer.dashSpeed = effectiveTuning(world).maxSpeed;
    racer.body.vx = racer.dashDir.x * Math.max(forward, racer.dashSpeed);
    return;
  }
  racer.dashSpeed = DASH.speed;
  driveDash(world, racer);
}

/** Limit only the added speed along the stick, leaving the perpendicular velocity intact. */
function pushDrifter(racer: Racer, cap: number): void {
  const { body, dashDir } = racer;
  const sideways = body.vy * dashDir.x - body.vx * dashDir.y;
  const forward = body.vx * dashDir.x + body.vy * dashDir.y;
  const limit = Math.sqrt(Math.max(0, cap * cap - sideways * sideways));
  const impulse = Math.min(DASH.impulse, Math.max(0, limit - forward));
  racer.dashSpeed = impulse;
  body.vx += impulse * dashDir.x;
  body.vy += impulse * dashDir.y;
}

/**
 * Starts the invulnerable, inflated Cannonball rush on its original heading.
 * @throws {Error} When the world's medium is unknown.
 */
export function fireCannonballDash(world: World, racer: Racer, aim: Vec): void {
  racer.status.dashing = CANNONBALL.ticks;
  racer.dashDir = { ...aim };
  racer.dashSpeed = CANNONBALL.speed;
  racer.status.inflated = Math.max(racer.status.inflated, CANNONBALL.ticks);
  racer.status.cannonball = CANNONBALL.ticks;
  driveDash(world, racer);
}

/**
 * Holds a burst through drag. Reversing ends the horizontal boost, and extra speed from
 * wind or a dive carries through. Gravity keeps working above the surface and on land.
 *
 * @throws {Error} When the world's medium is unknown.
 */
export function driveDash(world: World, racer: Racer): void {
  if (racer.status.dashing === 0) return;
  const { effects } = mediumOf(world);
  const { body, dashDir, dashSpeed } = racer;
  const jets = racer.status.cannonball === 0;
  if (jets && effects.gravityWells) return;
  if (jets && effects.dashAxes === 'horizontal') {
    if (racer.facing * dashDir.x < 0) {
      racer.status.dashing = 0;
      return;
    }
    if (body.vx * dashDir.x > dashSpeed) return;
  }
  body.vx = dashDir.x * dashSpeed;
  if (!horizontalOnly(world, racer)) body.vy = dashDir.y * dashSpeed;
}
