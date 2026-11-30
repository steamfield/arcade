/**
 * The picks on the versus setup panel: which versus, each seat's difficulty, the cpu's skill and
 * Even it out. Picks last for the session and are never saved. Pure.
 */
import { BOT_SKILLS } from '../../logic/bot.ts';
import { DIFFICULTY_IDS, type DifficultyId, difficulty, type Handicap } from '../../logic/difficulty.ts';
import type { SeatInfo } from '../seats.ts';

/** Versus against the cpu, or two people on one keyboard. */
export type VersusKind = 'cpu' | 'local';

/** Everything the setup panel lets the player change. */
export interface VersusPicks {
  kind: VersusKind;
  /** Seat 0's and seat 1's difficulty. Versus cpu uses the first for both seats. */
  levels: [DifficultyId, DifficultyId];
  /** The cpu's skill, 1 (weakest) to `BOT_SKILLS.length`. */
  skill: number;
  evenItOut: boolean;
  /**
   * Versus cpu with a bot on seat 0 too, one skill below `skill` (both at skill 1 when `skill` is
   * 1): the landing page's footage (`?mode=demo`).
   */
  demo?: boolean;
}

/** The setup rows that hold a pick, by item id. */
export type PickRow = 'level' | 'level2' | 'skill' | 'evenItOut';

/** The skill a first setup starts on: the middle of the ladder. */
export const DEFAULT_SKILL = 3;

/** First picks of a session: both seats at `id`, middle skill, Even it out on. */
export function defaultPicks(kind: VersusKind, id: DifficultyId): VersusPicks {
  return { kind, levels: [id, id], skill: DEFAULT_SKILL, evenItOut: true };
}

/** True when `skill` is one of the bot's skills. */
export function isSkill(skill: number): boolean {
  return Number.isInteger(skill) && skill >= 1 && skill <= BOT_SKILLS.length;
}

/** `value` moved one step in `direction` through `count` values from `from`, wrapping. */
function wrap(value: number, direction: -1 | 1, from: number, count: number): number {
  return ((value - from + direction + count) % count) + from;
}

/** The difficulty one step from `id` in `direction`, wrapping at either end of the six. */
export function stepDifficulty(id: DifficultyId, direction: -1 | 1): DifficultyId {
  const index = wrap(DIFFICULTY_IDS.indexOf(id), direction, 0, DIFFICULTY_IDS.length);
  return DIFFICULTY_IDS[index] as DifficultyId;
}

/** The picks with `row` moved one step in `direction`, wrapping at either end. */
export function cyclePick(picks: VersusPicks, row: PickRow, direction: -1 | 1): VersusPicks {
  const [first, second] = picks.levels;
  switch (row) {
    case 'level':
      return { ...picks, levels: [stepDifficulty(first, direction), second] };
    case 'level2':
      return { ...picks, levels: [first, stepDifficulty(second, direction)] };
    case 'skill':
      return { ...picks, skill: wrap(picks.skill, direction, 1, BOT_SKILLS.length) };
    case 'evenItOut':
      return { ...picks, evenItOut: !picks.evenItOut };
  }
}

/** Each seat's starting handicap: the cpu plays at your difficulty, so skill is its only lever. */
export function versusHandicaps(picks: VersusPicks): Handicap[] {
  const [first, second] = picks.levels;
  return [first, picks.kind === 'cpu' ? first : second].map((id) => {
    const { level, speed } = difficulty(id);
    return { level, speed };
  });
}

/** Who sits at each board for `kind`; a demo has the cpu on both, so no seat is "you". */
export function versusSeats(kind: VersusKind, demo = false): readonly SeatInfo[] {
  if (demo) {
    return [
      { name: 'cpu 1', kind: 'cpu' },
      { name: 'cpu 2', kind: 'cpu' },
    ];
  }
  return kind === 'cpu'
    ? [
        { name: 'you', kind: 'human' },
        { name: 'cpu', kind: 'cpu' },
      ]
    : [
        { name: 'player 1', kind: 'human' },
        { name: 'player 2', kind: 'human' },
      ];
}
