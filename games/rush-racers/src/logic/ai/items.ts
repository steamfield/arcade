/**
 * When a computer racer fires an item, and which slot. `rivalIntent` asks every
 * tick with that tick's item draw (its fourth, taken holding or not); this module
 * only reads the world.
 *
 * Distances are between racer centres, in tiles. "Ahead" and "behind" compare
 * progress (lower is ahead). Rivals aim at any racer, so the field fights itself, except a human
 * slot where the difficulty level's `mayAttack` says no. The bubble's aim cone is ITEM_USE.aimConeCos either
 * side of the aim. Jet Fins (and a Cannonball with no coral to break) need the whole body to slide
 * 5 tiles along the aim.
 */
import { itemAggressionMul, mayAttack } from '../difficulty-level.ts';
import { pickSquidTarget } from '../hazards/squid-target.ts';
import { tileOf } from '../level/query.ts';
import { mediumOf } from '../media/index.ts';
import { length } from '../num.ts';
import { burstAim } from '../powerups/bursts.ts';
import { shotRules, shotStyleOf } from '../powerups/cannonball/index.ts';
import { firstSlotWhere, itemAt } from '../powerups/inventory.ts';
import { riptideLane } from '../powerups/riptides.ts';
import { CLAM, CORAL_BREAKERS, FLASH } from '../powerups/tuning.ts';
import { twistRules, twistStyleOf } from '../powerups/twists/index.ts';
import { undertowTargets } from '../powerups/undertow.ts';
import { canFire } from '../powerups/use.ts';
import { activeRacers, centreOf, isHuman } from '../racers.ts';
import { type PowerUpKind, type Racer, TILE, type Vec, type World } from '../types.ts';
import { hasClearSweep } from './steer.ts';

/** How near a use has to be before a rival spends an item on it. */
export const ITEM_USE = {
  /** Ink: a racer behind within this many tiles. */
  inkBehindTiles: 4,
  /** Bubble: a racer ahead within this many tiles... */
  bubbleAheadTiles: 6,
  /** ...and within 30 degrees of the aim: cos(30°), written out so no engine trig runs. */
  aimConeCos: 0.8660254037844386,
  /**
   * Lantern: a racer just ahead and this close, so a rival saves its flash for a pass instead of
   * firing it whenever anyone is in range.
   */
  lanternTiles: FLASH.rangeTiles / 2,
  /** Puffer and Cannonball: unbroken coral within this many steps ahead (`Medium.coralAhead`). */
  pufferCoralSteps: 3,
  /** Jet Fins (and Cannonball without coral): this many tiles of clear water straight along the aim. */
  jetClearTiles: 5,
  /** Riptide: this many tiles of clear water straight along the aim to lay the lane on... */
  riptideClearTiles: 6,
  /** ...and a racer this close behind, who would draft it (a lane nobody can use is not worth a charge). */
  riptideBehindTiles: 5,
  /** Leading with a Mimic: a racer behind within this many tiles makes it worth dropping. */
  defendBehindTiles: 4,
  /** Undertow: a racer this many tiles further ahead makes it worth firing (from 3rd or 4th place only). */
  undertowLeadTiles: 8,
  /** Mimic: drop the decoy when a squid locked on this racer is within this many tiles. */
  mimicSquidTiles: 8,
  /**
   * A dash from behind is runaway speed, so firing Jet Fins, or a Cannonball with no coral ahead,
   * scales the chance by this. A Cannonball or Puffer with coral just ahead is worth firing at once:
   * a rival that waits at the gate for a use it almost never takes jams the corridor.
   */
  jetChanceMul: 0.1,
} as const;

/**
 * The slot the racer fires this tick, or null. Null when its item use is cooling down or nothing held
 * has a use. The slot is the first holding a Puffer or Cannonball when coral is just ahead
 * (`pufferHasCoral`), else the first held slot whose kind has a use. It fires only when `roll` is
 * under `fireChance` (`itemAggression` times the difficulty level's multiplier, over `reactionTicks`),
 * times ITEM_USE.jetChanceMul when that slot is Jet Fins, or a dashing Cannonball (no shot style) with
 * no coral ahead. A shot-style Cannonball is not a dash, so it never gets the multiplier. An item a
 * twist style replaces (`twistRules`, e.g. the Headwind for Undertow) uses that style's `rivalWants`
 * in place of the rules below, and a shot or twist style fires the item instead of dashing.
 *
 * Uses: inkSac, a racer behind (higher progress) within 4 tiles; bubbleShield, a racer ahead within
 * 6 tiles inside the aim cone; glowLantern, a racer ahead within 2 tiles; puffer, unbroken coral
 * within 3 tiles ahead (`Medium.coralAhead`); jetFin, a clear straight path of 5 tiles along the aim;
 * cannonball, where it dashes (no shot style, as on Reef), either of the last two, and in a shot world
 * (Boulder, Meteor, Comet) that style's `rivalWants` (`shotRules`); homingSquid, a target in lock
 * range (`pickSquidTarget`);
 * riptide, 6 clear tiles along the aim with a racer within 5 tiles behind to draft it; undertow, in
 * 3rd or 4th with a racer 8 or more tiles ahead; mimic, a squid locked on it within 8 tiles, or, while
 * leading the race, a racer within 4 tiles behind. Ink Sac's own rule already covers a leader's chaser.
 *
 * @param aim The unit direction the item will fire along, including the facing fallback at rest.
 * @param roll The tick's item draw from the racer's rng, in [0, 1).
 */
export function chooseItemSlot(world: World, racer: Racer, aim: Vec, roll: number): number | null {
  if (racer.useCooldown > 0) return null;
  const coral = pufferHasCoral(world, racer);
  const breaker = coral ? slotHolding(world, racer, coralBreakers(world)) : -1;
  const slot = breaker >= 0 ? breaker : slotWithUse(world, racer, aim);
  const kind = itemAt(racer, slot)?.kind;
  if (kind === undefined) return null;
  const dashes = kind === 'jetFin' || (kind === 'cannonball' && !coral && shotStyleOf(world) === null);
  return roll < fireChance(world, racer) * (dashes ? ITEM_USE.jetChanceMul : 1) ? slot : null;
}

/**
 * The chance per tick that `racer` fires an item that has a use: its `itemAggression` (times the
 * difficulty level's multiplier) over its `reactionTicks`. So with a use in front of it a rival fires
 * after `reactionTicks / itemAggression` ticks on average, sooner for quick and eager characters.
 * There is no minimum reaction delay: it is a chance every tick, so a rival can fire on the first
 * tick a use appears. A countdown would need AI memory; the chance keeps one draw a tick and none.
 */
function fireChance(world: World, racer: Racer): number {
  const aggression = racer.profile.itemAggression * itemAggressionMul(world, racer);
  return aggression / Math.max(1, racer.profile.reactionTicks);
}

/** The first slot holding one of `kinds` that can fire now (`canFire`), or -1. */
function slotHolding(world: World, racer: Racer, kinds: readonly PowerUpKind[]): number {
  return firstSlotWhere(racer, (item, slot) => kinds.includes(item.kind) && canFire(world, racer, slot));
}

/** The first held slot that can fire now (`canFire`) and whose kind has a use this tick, or -1. */
function slotWithUse(world: World, racer: Racer, aim: Vec): number {
  return firstSlotWhere(
    racer,
    (item, slot) => canFire(world, racer, slot, aim) && hasUse(world, racer, aim, item.kind),
  );
}

function hasUse(world: World, racer: Racer, aim: Vec, kind: PowerUpKind): boolean {
  const twist = twistStyleOf(world, kind);
  if (twist) return twistRules(twist).rivalWants(world, racer, aim);
  if (DEFENSIVE_KINDS.includes(kind) && chasedWhileLeading(world, racer)) return true;
  switch (kind) {
    case 'inkSac':
      return othersNear(world, racer, ITEM_USE.inkBehindTiles).some((other) => other.progress > racer.progress);
    case 'bubbleShield':
      return othersNear(world, racer, ITEM_USE.bubbleAheadTiles).some(
        (other) => other.progress < racer.progress && inAimCone(racer, aim, other),
      );
    case 'glowLantern':
      return othersNear(world, racer, ITEM_USE.lanternTiles).some((other) => other.progress < racer.progress);
    case 'puffer':
      return pufferHasCoral(world, racer);
    case 'jetFin':
      return clearAhead(world, racer, burstAim(world, racer, aim), ITEM_USE.jetClearTiles);
    case 'cannonball': {
      const style = shotStyleOf(world);
      if (style) return shotRules(style).rivalWants(world, racer, aim);
      return pufferHasCoral(world, racer) || clearAhead(world, racer, aim, ITEM_USE.jetClearTiles);
    }
    case 'homingSquid':
      return pickSquidTarget(world, racer.id, centreOf(racer), null) !== null;
    case 'riptide': {
      const lane = riptideLane(world, racer, aim);
      return (
        lane !== null &&
        Math.max(lane.w, lane.h) >= ITEM_USE.riptideClearTiles * TILE &&
        othersNear(world, racer, ITEM_USE.riptideBehindTiles).some((other) => other.progress > racer.progress)
      );
    }
    case 'undertow':
      return (
        racer.place >= CLAM.undertowMinPlace &&
        undertowSparesHumans(world, racer) &&
        undertowTargets(world, racer).some((other) => other.progress <= racer.progress - ITEM_USE.undertowLeadTiles)
      );
    case 'mimic':
      return world.squids.some(
        (squid) =>
          squid.target?.kind === 'racer' &&
          squid.target.id === racer.id &&
          withinTiles(centreOf(racer), squid, ITEM_USE.mimicSquidTiles),
      );
  }
}

/**
 * The items a leading rival drops on a chaser beyond their own rules: a Mimic, a decoy for the squid
 * the chaser may fire. Ink Sac needs no entry, since its own rule already fires on any racer within
 * 4 tiles behind. A Bubble Shield fired behind is out of scope: it needs `ai/rival.ts` to aim the
 * intent backwards, so a leading rival keeps its shield.
 */
const DEFENSIVE_KINDS: readonly PowerUpKind[] = ['mimic'];

/** True when `racer` leads the race (place 1) with another racer within ITEM_USE.defendBehindTiles behind it. */
function chasedWhileLeading(world: World, racer: Racer): boolean {
  if (racer.place !== 1) return false;
  return othersNear(world, racer, ITEM_USE.defendBehindTiles).some((other) => other.progress > racer.progress);
}

/**
 * Whether an Undertow from `racer` leaves alone every other human slot it may not attack: it pulls
 * everyone ahead of the user, so each such human must not be ahead.
 */
function undertowSparesHumans(world: World, racer: Racer): boolean {
  return world.racers.every(
    (other) =>
      other.id === racer.id ||
      !isHuman(world, other.id) ||
      mayAttack(world, racer.id, other.id) ||
      other.progress >= racer.progress,
  );
}

/** Other racers in play (humans left out where this racer may not attack them) with centres within `tiles` of this one's centre. */
function othersNear(world: World, racer: Racer, tiles: number): Racer[] {
  return activeRacers(world).filter(
    (other) =>
      other.id !== racer.id &&
      mayAttack(world, racer.id, other.id) &&
      withinTiles(centreOf(racer), centreOf(other), tiles),
  );
}

function withinTiles(from: Vec, to: Vec, tiles: number): boolean {
  const reach = tiles * TILE;
  const dx = to.x - from.x;
  const dy = to.y - from.y;
  return dx * dx + dy * dy <= reach * reach;
}

function inAimCone(racer: Racer, aim: Vec, other: Racer): boolean {
  const from = centreOf(racer);
  const to = centreOf(other);
  const lengths = length(to.x - from.x, to.y - from.y) * length(aim.x, aim.y);
  if (lengths === 0) return false;
  return ((to.x - from.x) * aim.x + (to.y - from.y) * aim.y) / lengths >= ITEM_USE.aimConeCos;
}

/** True when a Puffer or Cannonball would open coral just ahead of the racer, as the medium judges it. */
function pufferHasCoral(world: World, racer: Racer): boolean {
  return mediumOf(world).coralAhead(world, tileOf(centreOf(racer)), ITEM_USE.pufferCoralSteps);
}

function clearAhead(world: World, racer: Racer, aim: Vec, tiles: number): boolean {
  if (aim.x === 0 && aim.y === 0) return false;
  const centre = centreOf(racer);
  const reach = tiles * TILE;
  const to = { x: centre.x + aim.x * reach, y: centre.y + aim.y * reach };
  return hasClearSweep(world.level, world.broken, racer.body, to);
}

/** The kinds that open coral in this world: Puffer, and the Cannonball unless its shot style can't. */
function coralBreakers(world: World): readonly PowerUpKind[] {
  const style = shotStyleOf(world);
  return style === null || shotRules(style).breaksCoral
    ? CORAL_BREAKERS
    : CORAL_BREAKERS.filter((kind) => kind !== 'cannonball');
}
