/** A marked single-use item on the racing line. Everyone gets their own chance at it. */
import { courseOf } from '../courses/index.ts';
import { gainItem } from '../powerups/inventory.ts';
import { centreOf } from '../racers.ts';
import { type Racer, TILE, type World } from '../types.ts';

/** Collect a supply within a tile of its centre. A full pocket or duplicate leaves the pickup available. */
export function collectSupplies(world: World, racers: readonly Racer[]): void {
  const supplies = courseOf(world).supplies;
  if (!supplies) return;
  for (const racer of racers) {
    const at = centreOf(racer);
    for (const [index, supply] of supplies.entries()) {
      const dx = at.x - (supply.x + 0.5) * TILE;
      if (Math.abs(dx) > TILE || racer.claimedSupplies?.has(index)) continue;
      const dy = at.y - (supply.y + 0.5) * TILE;
      if (dx * dx + dy * dy > TILE * TILE) continue;
      if (gainItem(world, racer, supply.kind, 1)) {
        racer.claimedSupplies ??= new Set();
        racer.claimedSupplies.add(index);
      }
    }
  }
}
