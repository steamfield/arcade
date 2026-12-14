/**
 * Firing items: one press fires the selected item's effect and spends one of its charges. Also the
 * per-tick side of items that last: holding a dash's speed and breaking coral while inflated.
 *
 * Per-kind effects of `fireItem` (tuning in `powerups/tuning.ts`). "Aim" is the unit input, or
 * facing when there is none.
 * - jetFin: a burst along the stick or facing, with a single impulse in space (`fireJets`).
 * - cannonball: a dash of CANNONBALL.ticks at CANNONBALL.speed, inflated and immune to hits for its
 *   whole length (`status.cannonball`, see `isInvulnerable`), so it breaks coral and hits the racers
 *   it touches and no hit ends it.
 * - bubbleShield: a trap bubble moving BUBBLE.speed along the aim (`bubble.spawned`).
 * - puffer: inflates for INFLATE.ticks, never shortening a longer inflation.
 * - inkSac: one ink cloud INK.behind px behind the racer (`ink.spawned`).
 * - glowLantern: `flashAround`.
 * - homingSquid: `launchSquid` along the aim.
 * - riptide: `layRiptide` along the aim.
 * - undertow: `fireUndertow`.
 * - mimic: `spawnDecoy`.
 * A world with a shot style (Boulder, Meteor, Comet: `shotRules`) fires that shot for the Cannonball
 * instead, and a world with a twist style (`twistRules`) fires its twist for the item it replaces;
 * neither dashes.
 * Jet Fins, and the Cannonball where it dashes (Reef, no shot style), do nothing while a dash is
 * already running: no charge is spent and nothing is emitted.
 */
import { flashAround } from '../hazards/contacts.ts';
import { launchSquid } from '../hazards/squids.ts';
import { bodyTiles } from '../level/query.ts';
import { length } from '../num.ts';
import { breakCoral } from '../race/coral.ts';
import { centreOf, hitbox } from '../racers.ts';
import type { Intent, PowerUpKind, Racer, Vec, World } from '../types.ts';
import { fireCannonballDash, fireJets } from './bursts.ts';
import { shotRules, shotStyleOf } from './cannonball/index.ts';
import { meteorTarget } from './cannonball/meteor.ts';
import { spawnDecoy } from './decoys.ts';
import { canStartBurst, cycleSelection, itemAt, selectedSlot, selectSlot, spendCharge } from './inventory.ts';
import { layRiptide, riptideLane } from './riptides.ts';
import { BUBBLE, INFLATE, INK, USE_COOLDOWN_TICKS } from './tuning.ts';
import { twistRules, twistStyleOf } from './twists/index.ts';
import { fireUndertow, undertowTargets } from './undertow.ts';

/** Applies the active burst during the race movement step. */
export { driveDash } from './bursts.ts';

/**
 * Whether this press can fire before changing selection or spending a charge.
 * A lane needs room and a pull or Meteor needs a target. Blind shots are legal.
 * With no stick supplied, the lane follows facing.
 * @throws {Error} When an item requires an unknown course, medium or world.
 */
export function canFire(world: World, racer: Racer, slot: number, move: Vec = { x: racer.facing, y: 0 }): boolean {
  const item = itemAt(racer, slot);
  if (!item || racer.status.fallen > 0 || racer.useCooldown > 0) return false;
  switch (item.kind) {
    case 'jetFin':
      return canStartBurst(racer);
    case 'cannonball': {
      const style = shotStyleOf(world);
      if (style === null) return canStartBurst(racer);
      return style !== 'meteor' || meteorTarget(world, racer) !== null;
    }
    case 'riptide':
      return riptideLane(world, racer, move) !== null;
    case 'undertow':
      return twistStyleOf(world, item.kind) !== null || undertowTargets(world, racer).length > 0;
    default:
      return true;
  }
}

/**
 * The items slot of `stepWorld`. For each racer: a `cycle` moves its selection first, then a
 * `useSlot` fires that slot, else a `use` press fires the selected slot. `intents[i]` belongs to
 * `racers[i]` (the active racers, with stunned and trapped intents already cut to `cycle` only).
 */
export function useItems(world: World, racers: readonly Racer[], intents: readonly Intent[]): void {
  racers.forEach((racer, i) => {
    const intent = intents[i];
    if (!intent) return;
    if (intent.cycle !== 0) cycleSelection(world, racer, intent.cycle);
    if (intent.useSlot !== undefined) fireItem(world, racer, intent.useSlot, intent.move);
    else if (intent.use) fireItem(world, racer, selectedSlot(racer), intent.move);
  });
}

/**
 * Fires the item in `slot`: selects that slot, sets `useCooldown = USE_COOLDOWN_TICKS`, emits
 * `item.used {id, kind, slot, chargesLeft}`, applies the kind's effect (see the module doc) and
 * spends one charge (`spendCharge`, which empties the slot at 0).
 *
 * @param move The racer's input this tick; it aims dashes, bubbles, squids and lanes.
 * @returns true when it fired; false, changing nothing and emitting nothing, when `canFire` says no.
 */
export function fireItem(world: World, racer: Racer, slot: number, move: Vec): boolean {
  const item = itemAt(racer, slot);
  if (!item || !canFire(world, racer, slot, move)) return false;
  selectSlot(world, racer, slot);
  racer.useCooldown = USE_COOLDOWN_TICKS;
  world.events.emit({ type: 'item.used', id: racer.id, kind: item.kind, slot, chargesLeft: item.charges - 1 });
  applyEffect(world, racer, item.kind, aimOf(racer, move));
  spendCharge(world, racer, slot);
  return true;
}

/** One kind's effect on firing, as the module doc lists. */
function applyEffect(world: World, racer: Racer, kind: PowerUpKind, aim: Vec): void {
  const twist = twistStyleOf(world, kind);
  if (twist) {
    twistRules(twist).fire(world, racer, aim);
    return;
  }
  switch (kind) {
    case 'jetFin':
      fireJets(world, racer, aim);
      return;
    case 'cannonball':
      fireCannonball(world, racer, aim);
      return;
    case 'bubbleShield':
      fireBubble(world, racer, aim);
      return;
    case 'puffer':
      racer.status.inflated = Math.max(racer.status.inflated, INFLATE.ticks);
      return;
    case 'inkSac':
      dropInk(world, racer);
      return;
    case 'glowLantern':
      flashAround(world, racer);
      return;
    case 'homingSquid':
      launchSquid(world, racer, aim);
      return;
    case 'riptide':
      layRiptide(world, racer, aim);
      return;
    case 'undertow':
      fireUndertow(world, racer);
      return;
    case 'mimic':
      spawnDecoy(world, racer);
      return;
  }
}

/** The per-tick side of items, run right after `useItems`: inflated racers break the coral their hitbox touches. */
export function sustainItems(world: World, racers: readonly Racer[]): void {
  for (const racer of racers) {
    if (racer.status.inflated > 0) smashCoral(world, racer);
  }
}

/** The unit input direction, or straight ahead along facing when there is no input. */
export function aimOf(racer: Racer, move: Vec): Vec {
  const size = length(move.x, move.y);
  return size === 0 ? { x: racer.facing, y: 0 } : { x: move.x / size, y: move.y / size };
}

function fireCannonball(world: World, racer: Racer, aim: Vec): void {
  const style = shotStyleOf(world);
  if (style) {
    shotRules(style).fire(world, racer, aim);
    return;
  }
  fireCannonballDash(world, racer, aim);
}

function fireBubble(world: World, racer: Racer, aim: Vec): void {
  const centre = centreOf(racer);
  world.bubbles.push({
    x: centre.x,
    y: centre.y,
    vx: aim.x * BUBBLE.speed,
    vy: aim.y * BUBBLE.speed,
    ttl: BUBBLE.ttlTicks,
    owner: racer.id,
  });
  world.events.emit({ type: 'bubble.spawned', owner: racer.id });
}

function dropInk(world: World, racer: Racer): void {
  const centre = centreOf(racer);
  world.inks.push({
    x: centre.x - racer.facing * INK.behind,
    y: centre.y,
    radius: INK.radius,
    ttl: INK.ttlTicks,
    owner: racer.id,
  });
  world.events.emit({ type: 'ink.spawned', owner: racer.id });
}

function smashCoral(world: World, racer: Racer): void {
  const tiles = bodyTiles(hitbox(racer));
  for (let ty = tiles.top; ty <= tiles.bottom; ty++) {
    for (let tx = tiles.left; tx <= tiles.right; tx++) breakCoral(world, tx, ty, racer.id);
  }
}
