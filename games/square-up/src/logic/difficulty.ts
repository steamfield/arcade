/** The named difficulty ladder: each name is a start level and a speed. */
import type { Speed } from './types.ts';

/** A start level (0 to 20) and a speed: one seat's handicap. */
export interface Handicap {
  level: number;
  speed: Speed;
}

/** A rung of the ladder. */
export interface Difficulty extends Handicap {
  id: DifficultyId;
  name: string;
}

/** The ladder's ids, easiest first. */
export const DIFFICULTY_IDS = ['chill', 'fresh', 'fly', 'rad', 'wicked', 'gnarly'] as const;

/** One of the six named difficulties. */
export type DifficultyId = (typeof DIFFICULTY_IDS)[number];

/** The ladder, easiest first. */
export const DIFFICULTIES: readonly Difficulty[] = [
  { id: 'chill', name: 'Chill', level: 1, speed: 'low' },
  { id: 'fresh', name: 'Fresh', level: 4, speed: 'low' },
  { id: 'fly', name: 'Fly', level: 7, speed: 'medium' },
  { id: 'rad', name: 'Rad', level: 10, speed: 'medium' },
  { id: 'wicked', name: 'Wicked', level: 14, speed: 'high' },
  { id: 'gnarly', name: 'Gnarly', level: 18, speed: 'high' },
];

/** The highest start level a seat can pick. */
export const MAX_LEVEL = 20;

const SPEED_RANK: Record<Speed, number> = { low: 0, medium: 1, high: 2 };

/**
 * The named difficulty with this id.
 *
 * @throws {Error} When the id is not on the ladder.
 */
export function difficulty(id: string): Difficulty {
  const found = DIFFICULTIES.find((rung) => rung.id === id);
  if (!found) throw new Error(`difficulty: unknown id "${id}"`);
  return found;
}

/**
 * One step harder, for Even it out: the first rung that is above this handicap in level or speed
 * and below it in neither. Above the top rung the level rises by 2 up to `MAX_LEVEL` at high speed.
 */
export function stepUp(handicap: Handicap): Handicap {
  const harder = DIFFICULTIES.find(
    (rung) =>
      rung.level >= handicap.level &&
      SPEED_RANK[rung.speed] >= SPEED_RANK[handicap.speed] &&
      (rung.level > handicap.level || rung.speed !== handicap.speed),
  );
  if (harder) return { level: harder.level, speed: harder.speed };
  return { level: Math.min(handicap.level + 2, MAX_LEVEL), speed: 'high' };
}
