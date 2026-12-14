/** Timed defense. The HUD and the pilots see the same opportunity that the input resolves. */
import { TICK_DT } from '@arcade/core';
import { dodgeTicks } from '../difficulty-level.ts';
import { mediumOf } from '../media/index.ts';
import { SQUID, UNDERTOW } from '../powerups/tuning.ts';
import { centreOf } from '../racers.ts';
import type { Racer, Squid, World } from '../types.ts';

/** Remaining fraction of the approach warning, zero when a press can evade the shot. */
type Counter = { kind: 'dodge' | 'incoming'; squid: Squid; remaining: number } | { kind: 'shake' | 'resist' };

/** Prefer the nearest ready dodge over any warning. Ignore receding shots. */
function incoming(world: World, racer: Racer, lead: number): Counter | null {
  const at = centreOf(racer);
  let closest: Squid | null = null;
  let best = Number.POSITIVE_INFINITY;
  let remaining = 0;
  for (const squid of world.squids) {
    if (squid.target?.kind !== 'racer' || squid.target.id !== racer.id) continue;
    const x = at.x - squid.x,
      y = at.y - squid.y;
    const approach = x * (squid.vx - racer.body.vx) + y * (squid.vy - racer.body.vy);
    const distance = Math.sqrt(x * x + y * y);
    if (approach <= 0) continue;
    const closing = approach / distance;
    const range = (dodgeTicks(world) * Math.max(SQUID.speed, closing) + lead * closing) * TICK_DT;
    const warning = closing * 18 * TICK_DT;
    if (distance > range + warning) continue;
    const ready = distance <= range;
    const alreadyReady = closest !== null && remaining === 0;
    if (alreadyReady && !ready) continue;
    if (alreadyReady === ready && distance >= best) continue;
    closest = squid;
    best = distance;
    remaining = Math.max(0, (distance - range) / warning);
  }
  return closest ? { kind: remaining === 0 ? 'dodge' : 'incoming', squid: closest, remaining } : null;
}

/** The current B action. Only the display may look ahead by the online input delay. */
export function counterFor(world: World, racer: Racer, lead = 0): Counter | null {
  const { stunned, trapped, fallen, latched, undertow } = racer.status;
  if (stunned || trapped || fallen || racer.finished || racer.kickCooldown > 0) return null;
  const rules = mediumOf(world).kickRules;
  const threat = rules.dodgesSquid && world.squids.length ? incoming(world, racer, lead) : null;
  if (threat?.kind === 'dodge') return threat;
  if (latched && rules.shakesLatch) return { kind: 'shake' };
  if (undertow && rules.countersUndertow && !racer.resistedPull) return { kind: 'resist' };
  return threat;
}

/** Answer exactly one threat before movement, without changing speed, immunity or collision rules. */
export function counter(world: World, racer: Racer): void {
  const action = counterFor(world, racer);
  if (!action) return;
  racer.kickCooldown = action.kind === 'incoming' ? 25 : 19;
  switch (action.kind) {
    case 'dodge':
      action.squid.target = null;
      action.squid.dodgedBy = racer.id;
      world.events.emit({ type: 'squid.dodged', id: racer.id });
      break;
    case 'shake':
      racer.status.latched = Math.max(0, racer.status.latched - SQUID.ticksPerKick);
      if (!racer.status.latched) world.events.emit({ type: 'racer.shaken', id: racer.id });
      break;
    case 'resist':
      racer.resistedPull = true;
      racer.status.undertow = Math.max(0, racer.status.undertow - UNDERTOW.kickCutTicks);
      break;
  }
}
