/**
 * Sharks patrol, warn for half a second and charge. A missed charge leaves a harmless recovery.
 * A bonk staggers a shark and knocks it away. Marked patrols use the attack lines in hunt.ts.
 */
import { TICK_DT } from '@arcade/core';
import { hasClearSweep } from '../../ai/steer.ts';
import { tuningOf } from '../../difficulty-level.ts';
import { boxTouchesAir, tileCentre } from '../../level/query.ts';
import { length } from '../../num.ts';
import { centreOf } from '../../racers.ts';
import { isDowned, isInvulnerable } from '../../status.ts';
import { type Enemy, type EnemyMode, type Racer, TILE, type Vec, type World } from '../../types.ts';
import { enemyBox } from './contact.ts';
import type { CourseEnemy } from './encounters.ts';
import { committed, inHuntingLane, lostPrey, pursuitVelocity } from './hunt.ts';
import { SHARK } from './tuning.ts';

const ORIGIN: Vec = { x: 0, y: 0 };

/**
 * One shark's tick, by mode. Emits `enemy.telegraphed` when a wind-up starts and `enemy.charged` when
 * the charge starts.
 *
 * @param index The shark's place in `world.enemies`, for events.
 * @param racers The racers in play, in tick order.
 */
export function stepShark(world: World, shark: CourseEnemy, index: number, racers: readonly Racer[]): void {
  shark.modeTicks += 1;
  if (shark.mode === 'patrol') patrol(world, shark, index, racers);
  else if (shark.mode === 'windup') windUp(world, shark, index, racers);
  else if (shark.mode === 'charge') charge(world, shark, racers);
  else if (shark.mode === 'recover') recover(world, shark);
  else if (shark.mode === 'stagger') stagger(world, shark);
}

/** A bonk that didn't beat it: staggered, knocked straight away from `racer`, its charge called off. */
export function staggerShark(shark: Enemy, racer: Racer): void {
  const away = unitFrom(centreOf(racer), shark.at, { x: racer.facing, y: 0 });
  enter(shark, 'stagger');
  shark.target = null;
  shark.vel = { x: away.x * SHARK.staggerSpeed, y: away.y * SHARK.staggerSpeed };
}

/**
 * Swims along its facing at SHARK.patrolSpeed, drifting back to its home row, and turns at the end
 * of its lane or at rock. Within its lane (the level's `patrolTiles` of home) it starts a wind-up on the
 * racer it spots, if any; outside it, it only swims back.
 */
function patrol(world: World, shark: CourseEnemy, index: number, racers: readonly Racer[]): void {
  const home = tileCentre(shark.home);
  const reach = shark.tactic === 'pursuit' ? TILE : tuningOf(world).shark.patrolTiles * TILE;
  // Away from its lane (after a charge) it swims home before it hunts again, so it guards one stretch.
  const inLane = Math.abs(shark.at.x - home.x) <= reach;
  const spotted = inLane ? spot(world, shark, racers) : null;
  if (spotted) {
    enter(shark, 'windup');
    shark.target = spotted.id;
    if (shark.tactic) shark.facing = centreOf(spotted).x < shark.at.x ? -1 : 1;
    shark.vel = { x: 0, y: 0 };
    world.events.emit({ type: 'enemy.telegraphed', index, kind: 'shark' });
    return;
  }
  if ((shark.at.x - home.x) * shark.facing >= reach) shark.facing = shark.facing === 1 ? -1 : 1;
  const step = SHARK.patrolSpeed * TICK_DT;
  const dy = Math.max(-step, Math.min(step, home.y - shark.at.y));
  shark.vel = { x: shark.facing * SHARK.patrolSpeed, y: dy / TICK_DT };
  if (!move(world, shark)) {
    shark.facing = shark.facing === 1 ? -1 : 1;
    shark.vel = { x: 0, y: 0 };
  }
}

/**
 * Holds still for the tell, then charges at where its target is now. A target that has finished or
 * left the race by then calls the charge off: back to patrol, nothing emitted.
 */
function windUp(world: World, shark: CourseEnemy, index: number, racers: readonly Racer[]): void {
  const target = racers.find((racer) => racer.id === shark.target && racer.finished === null);
  if (shark.tactic === 'pursuit' && (!target || lostPrey(world, shark, target))) {
    stopCharge(shark);
    return;
  }
  if (shark.tactic && target) shark.facing = centreOf(target).x < shark.at.x ? -1 : 1;
  if (shark.modeTicks < SHARK.windupTicks) return;
  if (!target) {
    enter(shark, 'patrol');
    shark.target = null;
    return;
  }
  const aim = unitFrom(shark.at, centreOf(target), { x: shark.facing, y: 0 });
  enter(shark, 'charge');
  shark.vel =
    shark.tactic === 'pursuit'
      ? pursuitVelocity(shark, target)
      : { x: aim.x * SHARK.chargeSpeed, y: aim.y * SHARK.chargeSpeed };
  if (shark.vel.x !== 0) shark.facing = shark.vel.x > 0 ? 1 : -1;
  world.events.emit({ type: 'enemy.charged', index, kind: 'shark', target: target.id });
}

/** Moves on, turning toward its target as the level allows, until the charge runs out or rock stops it, then recovers. */
function charge(world: World, shark: CourseEnemy, racers: readonly Racer[]): void {
  if (shark.tactic === 'pursuit') {
    const target = racers.find((racer) => racer.id === shark.target);
    if (!target || lostPrey(world, shark, target) || shark.modeTicks > SHARK.pursuitTicks) {
      stopCharge(shark);
      return;
    }
    if (shark.modeTicks <= SHARK.accelerationTicks) shark.vel = pursuitVelocity(shark, target);
  } else if (shark.modeTicks > SHARK.chargeTicks) {
    stopCharge(shark);
    return;
  } else if (!committed(shark)) steerCharge(world, shark, racers);
  if (!move(world, shark)) stopCharge(shark);
}

function stopCharge(shark: CourseEnemy): void {
  if (shark.tactic) shark.target = null;
  enter(shark, 'recover');
  shark.vel = { x: 0, y: 0 };
}

/**
 * Blends the level's `chargeTurn` of the unit direction to its target into its heading, keeping
 * SHARK.chargeSpeed, while that target is still racing and neither downed nor invulnerable. With a
 * `chargeTurn` of 0 or no such target it keeps its heading.
 */
function steerCharge(world: World, shark: Enemy, racers: readonly Racer[]): void {
  const turn = tuningOf(world).shark.chargeTurn;
  if (turn <= 0) return;
  const target = racers.find((racer) => racer.id === shark.target && racer.finished === null);
  if (!target || isDowned(target) || isInvulnerable(target)) return;
  const heading = unitFrom(ORIGIN, shark.vel, { x: shark.facing, y: 0 });
  const toTarget = unitFrom(shark.at, centreOf(target), heading);
  const blended = { x: heading.x + turn * toTarget.x, y: heading.y + turn * toTarget.y };
  const dir = unitFrom(ORIGIN, blended, heading);
  shark.vel = { x: dir.x * SHARK.chargeSpeed, y: dir.y * SHARK.chargeSpeed };
  if (shark.vel.x !== 0) shark.facing = shark.vel.x > 0 ? 1 : -1;
}

/** Sits still for the level's `recoverTicks`, then patrols again. */
function recover(world: World, shark: Enemy): void {
  if (shark.modeTicks < tuningOf(world).shark.recoverTicks) return;
  enter(shark, 'patrol');
  shark.target = null;
}

/** Drifts back along the bonk, slowing, until the stagger wears off. */
function stagger(world: World, shark: Enemy): void {
  shark.vel = { x: shark.vel.x * SHARK.staggerDragPerTick, y: shark.vel.y * SHARK.staggerDragPerTick };
  if (!move(world, shark)) shark.vel = { x: 0, y: 0 };
  if (shark.modeTicks >= SHARK.staggerTicks) {
    enter(shark, 'patrol');
    shark.vel = { x: 0, y: 0 };
  }
}

/**
 * Selects the nearest visible swimmer in the patrol's hunting lane.
 * On Easy it never picks the player. Ties go to the earlier racer in tick order.
 */
function spot(world: World, shark: CourseEnemy, racers: readonly Racer[]): Racer | null {
  const sight = tuningOf(world).shark.sightTiles * TILE;
  let best: Racer | null = null;
  let bestDistance = Number.POSITIVE_INFINITY;
  for (const racer of racers) {
    if (racer.id === 'player' && world.difficulty === 'easy') continue;
    if (isDowned(racer) || isInvulnerable(racer)) continue;
    const centre = centreOf(racer);
    const distance = length(centre.x - shark.at.x, centre.y - shark.at.y);
    if (distance > sight || distance >= bestDistance || !inHuntingLane(shark, racer)) continue;
    if (shark.tactic === 'pursuit') {
      if (lostPrey(world, shark, racer)) continue;
    } else if (!hasClearSweep(world.level, world.broken, enemyBox(shark), centre)) continue;
    best = racer;
    bestDistance = distance;
  }
  return best;
}

/**
 * Moves the shark one tick along its velocity; true when it moved. A step that sweeps into rock is
 * refused. Sharks never leave the water, so a step that would put its box over air is retried
 * level (`vel.y` clamped to 0), sliding along the surface, and refused only if that fails too.
 */
function move(world: World, shark: Enemy): boolean {
  const next = stepAlong(shark, shark.vel);
  if (!hasClearSweep(world.level, world.broken, enemyBox(shark), next)) return false;
  if (!boxTouchesAir(world.level, enemyBox({ ...shark, at: next }))) {
    shark.at = next;
    return true;
  }
  return slideAlongSurface(world, shark);
}

/** Moves the shark one tick along its velocity with the vertical part dropped; true when it moved. */
function slideAlongSurface(world: World, shark: Enemy): boolean {
  const level = { x: shark.vel.x, y: 0 };
  const next = stepAlong(shark, level);
  if (level.x === 0 || !hasClearSweep(world.level, world.broken, enemyBox(shark), next)) return false;
  if (boxTouchesAir(world.level, enemyBox({ ...shark, at: next }))) return false;
  shark.vel = level;
  shark.at = next;
  return true;
}

/** Where the shark would be after one tick at `vel`. */
function stepAlong(shark: Enemy, vel: Vec): Vec {
  return { x: shark.at.x + vel.x * TICK_DT, y: shark.at.y + vel.y * TICK_DT };
}

function enter(shark: Enemy, mode: EnemyMode): void {
  shark.mode = mode;
  shark.modeTicks = 0;
}

/** The unit vector from `from` to `to`, or `fallback` when they coincide. */
function unitFrom(from: Vec, to: Vec, fallback: Vec): Vec {
  const distance = length(to.x - from.x, to.y - from.y);
  return distance === 0 ? fallback : { x: (to.x - from.x) / distance, y: (to.y - from.y) / distance };
}
