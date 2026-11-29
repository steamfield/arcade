/**
 * Drops a sound effect that repeats its event type too quickly, so a held key or a burst of
 * identical events doesn't stack into noise.
 */

/** Seconds within which a repeat of the same event type is dropped. */
export const REPEAT_WINDOW_SECONDS = 0.03;

/** Remembers when each event type last got through. */
export interface SfxGate {
  /** True when an event of `type` at `now` (seconds) may play; records it if so. */
  allow(type: string, now: number): boolean;
}

/** A gate that has let nothing through yet. */
export function createSfxGate(windowSeconds: number = REPEAT_WINDOW_SECONDS): SfxGate {
  const lastAllowed = new Map<string, number>();
  return {
    allow(type, now) {
      const last = lastAllowed.get(type);
      if (last !== undefined && now - last < windowSeconds) return false;
      lastAllowed.set(type, now);
      return true;
    },
  };
}
