/** Compact action labels in the inventory, including the world's variants. */
import { pickSquidTarget } from '../../logic/hazards/squid-target.ts';
import { shotStyleOf } from '../../logic/powerups/cannonball/index.ts';
import { selectedItem, selectedSlot } from '../../logic/powerups/inventory.ts';
import { twistStyleOf } from '../../logic/powerups/twists/index.ts';
import { undertowTargets } from '../../logic/powerups/undertow.ts';
import { canFire } from '../../logic/powerups/use.ts';
import { centreOf } from '../../logic/racers.ts';
import type { Racer, Vec, World } from '../../logic/types.ts';

/** What the selected item would do now. A shield still protects while the throw is unavailable. */
export function itemAction(world: World, racer: Racer, move?: Vec): string {
  const kind = selectedItem(racer)?.kind;
  if (!kind) return '';
  if (racer.status.stunned || racer.status.trapped || racer.status.fallen || racer.useCooldown) return 'WAIT';
  if (kind === 'riptide' && !canFire(world, racer, selectedSlot(racer), move)) return 'BLOCK';
  if (!canFire(world, racer, selectedSlot(racer), move))
    return kind === 'undertow' || kind === 'cannonball' ? 'HOLD' : 'WAIT';
  switch (kind) {
    case 'jetFin':
      return 'BURST';
    case 'bubbleShield':
      return 'THROW';
    case 'homingSquid':
      return pickSquidTarget(world, racer.id, centreOf(racer), null) ? 'LOCK' : 'SHOOT';
    case 'inkSac':
      return twistStyleOf(world, kind) === 'mudPie' ? 'LOB' : 'DROP';
    case 'glowLantern':
      return 'FLASH';
    case 'mimic':
      return 'DECOY';
    case 'cannonball':
      return shotStyleOf(world) ? 'SHOOT' : 'RAM';
    case 'undertow':
      return twistStyleOf(world, kind) === 'headwind' ? 'BLOW' : 'PULL' + undertowTargets(world, racer).length;
    case 'puffer':
      return 'SMASH';
    case 'riptide':
      return 'LANE';
  }
}
