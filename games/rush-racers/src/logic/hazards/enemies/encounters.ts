/** Course-authored enemy tactics, resolved once when the level's enemies are built. */
import { COURSES, levelOf } from '../../courses/index.ts';
import type { ShippedCourse } from '../../courses/types.ts';
import type { Enemy, Level, Vec } from '../../types.ts';

type Tactic = 'ambush' | 'intercept' | 'pursuit';
type Encounter = Vec & { tactic: Tactic };

/** Extra encounters placed on enemy tiles in a course definition. */
export interface EncounterCourse extends ShippedCourse {
  encounters?: readonly Encounter[];
}

/** Only enemies on marked tiles carry a tactic. */
export type CourseEnemy = Enemy & { tactic?: Tactic };

/** Finds a shipped course's authored placements using the registry's cached parsed level. */
export function encountersFor(level: Level): readonly Encounter[] {
  const courses: readonly EncounterCourse[] = Object.values(COURSES);
  for (const course of courses) {
    if (course.encounters && course.level.name === level.name && levelOf(course) === level) return course.encounters;
  }
  return [];
}
