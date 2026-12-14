/** The two marked shark charges. The hall intercepts a lane, the surface shark chases a passing swimmer. */
import { TICK_DT } from '@arcade/core';
import { hasClearSweep } from '../../ai/steer.ts';
import { isAirAt, tileCentre } from '../../level/query.ts';
import { unit } from '../../num.ts';
import { centreOf } from '../../racers.ts';
import { isDowned, isInvulnerable } from '../../status.ts';
import { type Racer, TILE, type Vec, type World } from '../../types.ts';
import { enemyBox } from './contact.ts';
import type { CourseEnemy } from './encounters.ts';
import { SHARK } from './tuning.ts';

const LAUNCH_GAP = 2 * TILE;
const LAST_CHASE_TILE = 11;
const DIVE_DEPTH = 2 * TILE;
const START_SPEED = 110;
const FULL_SPEED = 180;
const LEAD_SECONDS = 0.55;

/** A hall shark sees oncoming racers even on its outward stroke. A pursuit starts as the swimmer passes. */
export function inHuntingLane(shark: CourseEnemy, racer: Racer): boolean {
  const centre = centreOf(racer);
  const dx = centre.x - shark.at.x;
  const dy = centre.y - shark.at.y;
  if (shark.tactic === 'intercept') return dx < 0 && Math.abs(dy) <= TILE;
  if (shark.tactic !== 'pursuit') return dx * shark.facing > 0 && Math.abs(dy) <= Math.abs(dx);
  const gap = dx + racer.body.vx * SHARK.windupTicks * TICK_DT;
  return racer.body.vx > 0 && gap >= LAUNCH_GAP && gap < LAUNCH_GAP + TILE && Math.abs(dy) <= 3 * TILE;
}

/** A breach, diving below the patrol, breaking sight or leaving this stretch loses the pursuit. */
export function lostPrey(world: World, shark: CourseEnemy, racer: Racer): boolean {
  if (isDowned(racer) || isInvulnerable(racer)) return true;
  const centre = centreOf(racer);
  const home = tileCentre(shark.home);
  return (
    centre.x > home.x + LAST_CHASE_TILE * TILE ||
    centre.y >= home.y + DIVE_DEPTH ||
    (shark.mode === 'charge' && centre.x < shark.at.x) ||
    isAirAt(world.level, centre.x, centre.y) ||
    !hasClearSweep(world.level, world.broken, enemyBox(shark), centre)
  );
}

/** The hall commits at launch. A pursuit can correct its lead until the end of the acceleration. */
export function committed(shark: CourseEnemy): boolean {
  return (
    shark.mode === 'charge' &&
    (shark.tactic === 'intercept' || (shark.tactic === 'pursuit' && shark.modeTicks >= SHARK.accelerationTicks))
  );
}

/** Leads the swimmer along the race, accelerating for the first few strokes before holding that line. */
export function pursuitVelocity(shark: CourseEnemy, target: Racer): Vec {
  const at = centreOf(target);
  const dir = unit({ x: at.x - shark.at.x + Math.max(0, target.body.vx) * LEAD_SECONDS, y: at.y - shark.at.y });
  const speed = START_SPEED + ((FULL_SPEED - START_SPEED) * shark.modeTicks) / SHARK.accelerationTicks;
  return { x: dir.x * speed, y: dir.y * speed };
}
