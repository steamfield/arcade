/**
 * What a course is: a level plus the world (and so the movement style), look and song it races with, and any course
 * tuning. Ids are plain strings so test courses can register alongside shipped ones; the unions
 * below name the shipped ones. The engine maps theme and song ids to art and music, never the reverse.
 */
import type { CatchUpBounds } from '../difficulty-level.ts';
import type { MediumTuning } from '../media/types.ts';
import type { Difficulty, Enemy, LevelDef, PowerUpKind, Vec } from '../types.ts';
import type { ShippedWorldId } from '../worlds/types.ts';

/** Shipped courses. Grows with each course: 'kelp-forest', 'thunderhead-pass', ... */
export type ShippedCourseId =
  | 'sunlit-shallows'
  | 'bramble-run'
  | 'thunderhead-pass'
  | 'slingshot-alley'
  | 'run-test'
  | 'sky-test'
  | 'drift-test'
  | 'reef-test';
/** Shipped movement styles. */
export type ShippedMediumId = 'swim' | 'run' | 'flight' | 'drift';
/** Looks the engine draws a course with. */
export type ThemeId = 'ocean' | 'forest' | 'sky' | 'space';
/** Songs the engine can play for a race, by the soundtrack's names. */
export type SongId = 'race' | 'thornwood' | 'cloudreach' | 'farside';

/**
 * A course as data. `World` is the type of its world id: any string by default, so tests and previews
 * can race in worlds they register; `ShippedCourse` narrows it for the shipped data.
 */
export interface Course<World extends string = string> {
  /** Stable id: saves, `?course=` and the registry key. */
  id: string;
  /** Shown on course select and results. */
  name: string;
  level: LevelDef;
  /** A key of `WORLDS` (or a world registered for tests); the course is raced in that world's medium. */
  world: World;
  theme: ThemeId;
  song: SongId;
  /** False: reachable only by `?course=` and tests; never written to `lastCourse` and never given a best. */
  listed: boolean;
  /** The mean expert finish on Hard, in ticks. Difficulty bars derive from it. */
  parTicks: number;
  /** Target time for the chasing pack on Normal and Hard. Defaults to par until tuned. */
  rivalPaceTicks?: number;
  /** Course overrides of the medium's numbers. */
  tuning?: CourseTuning;
  /**
   * Per-level overrides of the rivals' catch-up bounds, merged field by field onto that level's own
   * bounds (`rivalCatchUpFor`). A level the course doesn't name keeps the table's bounds.
   */
  catchUp?: Partial<Record<Difficulty, Partial<CatchUpBounds>>>;
  /**
   * The course's named zones, in course order, which the race screen calls out as the player reaches
   * each one. Engine-facing data: logic never reads it and it is not part of any hash. Leave out for none.
   */
  sections?: readonly CourseSection[];
  /** Speed in px/s for chasers on courses with high cruise speeds. */
  pursuitSpeed?: number;
  /** Marked enemies and their attacks, in tile coordinates. */
  encounters?: readonly (Vec & { tactic: NonNullable<Enemy['tactic']> })[];
  /** Visible, one-charge pickups. Unlike a mystery box, each is available once per racer. */
  supplies?: readonly { x: number; y: number; kind: PowerUpKind }[];
}

/**
 * A named zone of a course, running from `fromCol` to the next section's start (or the level's end).
 * A course lists them sorted by `fromCol`, the first at column 0. Names are upper case and at most
 * 18 characters, which is what fits the race's callout in the text face.
 */
export interface CourseSection {
  /** The level column the zone starts at. */
  fromCol: number;
  name: string;
}

/**
 * A course's overrides of its medium's numbers. Difficulty multipliers (`MediumTuning.byDifficulty`)
 * belong to the medium alone, so a course can't carry them.
 */
export type CourseTuning = Partial<Omit<MediumTuning, 'byDifficulty'>>;

/** A shipped course: it must be raced in a shipped world, so naming one that doesn't exist fails to compile. */
export type ShippedCourse = Course<ShippedWorldId>;
