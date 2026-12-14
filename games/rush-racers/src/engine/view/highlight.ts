/** The player's best moment since the latest GO. Uses existing events so a rematch starts fresh. */
import type { Stamped } from '@arcade/core';
import { RING } from '../../logic/powerups/tuning.ts';
import type { RacerId } from '../../logic/types.ts';
import type { RuntimeEvent } from '../runtime.ts';

/** One short fact for the podium. Leave the space clear on an uneventful run. */
export function highlight(events: readonly Stamped<RuntimeEvent>[], local: RacerId): string {
  let rings = 0,
    best = 0,
    previous = -Infinity,
    dodges = 0,
    bonks = 0,
    blocks = 0;
  const start = events.findLastIndex((event) => event.type === 'race.started');
  if (start < 0) return '';
  for (const event of events.slice(start)) {
    if (event.type === 'ring.passed' && event.id === local) {
      rings = event.tick - previous <= RING.boostTicks ? rings + 1 : 1;
      previous = event.tick;
      best = Math.max(best, rings);
    }
    if (event.type === 'squid.dodged' && event.id === local) dodges++;
    if (event.type === 'enemy.bonked' && event.by === local) bonks++;
    if (event.type === 'shield.popped' && event.id === local) blocks++;
  }
  if (best >= 3) return `${best} RING STREAK`;
  if (dodges) return dodges + (dodges === 1 ? ' DODGE' : ' DODGES');
  if (bonks) return bonks + (bonks === 1 ? ' BONK' : ' BONKS');
  if (blocks) return blocks + (blocks === 1 ? ' BLOCK' : ' BLOCKS');
  return '';
}
