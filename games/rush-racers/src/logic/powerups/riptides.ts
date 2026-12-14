/**
 * Riptide lanes: strong currents laid by a Riptide use.
 * A lane is an axis-aligned box along the aim's dominant axis, `RIPTIDE.widthTiles` wide, clipped at
 * the first solid tile on its centre line. `stepWorld` calls `advanceRiptides` after projectiles and
 * asks `feltCurrent` while each racer swims, so anyone inside a lane rides it: a racer right behind
 * the one who laid it drafts it.
 */
import { mayAttack } from '../difficulty-level.ts';
import { blocksBody, tileOf } from '../level/query.ts';
import { moveRulesFor } from '../race/move.ts';
import { centreOf } from '../racers.ts';
import { type Body, type Racer, type RacerId, type Riptide, TILE, type Vec, type World } from '../types.ts';
import { selectedItem } from './inventory.ts';
import { RIPTIDE } from './tuning.ts';

/**
 * The lane a press would lay, snapped to its stronger axis, or null without a full tile of room.
 * @throws {Error} When the world's medium is unknown.
 */
export function riptideLane(world: World, racer: Racer, aim: Vec): Riptide | null {
  const dir: Vec =
    Math.abs(aim.x) >= Math.abs(aim.y) ? { x: Math.sign(aim.x) || racer.facing, y: 0 } : { x: 0, y: Math.sign(aim.y) };
  const origin = centreOf(racer);
  const length = clearLength(world, origin, dir);
  if (length < TILE) return null;
  const width = RIPTIDE.widthTiles * TILE;
  const along = dir.x !== 0;
  return {
    x: along ? (dir.x > 0 ? origin.x : origin.x - length) : origin.x - width / 2,
    y: along ? origin.y - width / 2 : dir.y > 0 ? origin.y : origin.y - length,
    w: along ? length : width,
    h: along ? width : length,
    dir,
    ttl: RIPTIDE.ttlTicks,
    owner: racer.id,
  };
}

/**
 * Lays the previewed lane and emits its spawn only when there's room for it.
 * @throws {Error} When the world's medium is unknown.
 */
export function layRiptide(world: World, racer: Racer, aim: Vec): void {
  const lane = riptideLane(world, racer, aim);
  if (!lane) return;
  world.riptides.push(lane);
  world.events.emit({ type: 'riptide.spawned', owner: racer.id });
}

/** Walks the centre line to the near face of the first wall, including solid crates. */
function clearLength(world: World, origin: Vec, dir: Vec): number {
  const tile = tileOf(origin);
  const rules = moveRulesFor(world);
  const axis = dir.x === 0 ? 'y' : 'x';
  const sign = dir[axis];
  const limit = RIPTIDE.lengthTiles * TILE;
  for (let i = 0; i <= RIPTIDE.lengthTiles; i++) {
    if (blocksBody(world.level, world.broken, rules, tile.x, tile.y)) {
      const face = (tile[axis] + (sign < 0 ? 1 : 0)) * TILE;
      return (face - origin[axis]) * sign;
    }
    tile[axis] += sign;
  }
  return limit;
}

/** The riptides slot of `stepWorld`: takes a tick off every lane and removes those that ran out. */
export function advanceRiptides(world: World): void {
  for (const lane of world.riptides) lane.ttl -= 1;
  world.riptides = world.riptides.filter((lane) => lane.ttl > 0);
}

function contains(lane: Riptide, point: Vec): boolean {
  return point.x >= lane.x && point.x < lane.x + lane.w && point.y >= lane.y && point.y < lane.y + lane.h;
}

/**
 * The current of the first riptide lane a body's centre is inside, or null outside every lane: the
 * lane's unit direction scaled by RIPTIDE.currentForceMul (in plain-current pushes), so a lane's pull is
 * swim's `currentForce` (`SWIM_TUNING.extra`) times the vector's length. With `felt` (the racer riding it), a lane the level doesn't
 * let its owner turn on that racer (`mayAttack`) is skipped.
 */
export function riptideCurrentAt(world: World, body: Body, felt?: RacerId): Vec | null {
  const centre = { x: body.x + body.w / 2, y: body.y + body.h / 2 };
  const lane = world.riptides.find(
    (candidate) => contains(candidate, centre) && (felt === undefined || mayAttack(world, candidate.owner, felt)),
  );
  if (!lane) return null;
  return { x: lane.dir.x * RIPTIDE.currentForceMul, y: lane.dir.y * RIPTIDE.currentForceMul };
}

/**
 * The current a racer swims in this tick: a riptide lane over its centre replaces the tile's own
 * current (`tileCurrent`), and a racer with a Riptide selected feels either RIPTIDE.currentMul harder.
 * Null when there is none.
 */
export function feltCurrent(world: World, racer: Racer, tileCurrent: Vec | null): Vec | null {
  const current = riptideCurrentAt(world, racer.body, racer.id) ?? tileCurrent;
  if (!current || selectedItem(racer)?.kind !== 'riptide') return current;
  return { x: current.x * RIPTIDE.currentMul, y: current.y * RIPTIDE.currentMul };
}
