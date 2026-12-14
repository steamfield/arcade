import { scenarioKit } from '@arcade/testing';
import type { Action } from '../src/engine/input.ts';
import { COUNTDOWN_TICKS, RACE_LIMIT_TICKS } from '../src/logic/race/standings.ts';
import { NEW_GAME, SAVE_VERSION, type SaveData } from '../src/logic/save.ts';

export const { scenario, hold, tap, wait } = scenarioKit<Action>();

/**
 * A save on Hard, the tuning the routes below were recorded on. A fresh save races on Easy, so a
 * scenario whose route depends on Hard's clam rolls or speeds starts from this save (on the title,
 * where loadState lands) and swims `TITLE_TO_RACE` first. `races: 0` keeps the race seed equal to
 * the scenario's `seed`.
 */
export const HARD_SAVE = {
  version: SAVE_VERSION,
  savedAt: '2026-11-22T00:00:00.000Z',
  data: { ...NEW_GAME, settings: { ...NEW_GAME.settings, difficulty: 'hard' } } satisfies SaveData,
};

/**
 * A save on Hard whose last course is Sunlit Shallows, with a best on each course, so course
 * select opens on Sunlit Shallows with a best on both rows.
 */
export const TWO_COURSE_SAVE = {
  version: SAVE_VERSION,
  savedAt: '2026-11-23T00:00:00.000Z',
  data: {
    bests: {
      'sunlit-shallows': { easy: null, normal: null, hard: { ticks: 5400, place: 1 } },
      'bramble-run': { easy: null, normal: null, hard: { ticks: 6000, place: 2 } },
    },
    lastCourse: 'sunlit-shallows',
    races: 0,
    settings: { muted: false, reducedMotion: null, difficulty: 'hard' },
    character: 'rudy',
  } satisfies SaveData,
};

/**
 * Title Race, then the course the cursor starts on (the course in force) once course select has
 * armed: lands on the select screen's first tick.
 */
export const TITLE_TO_SELECT = [wait(25), tap('fire'), wait(25), tap('fire')];

/** `TITLE_TO_SELECT`, then race as the saved pick once select has armed: lands on the countdown's first tick. */
export const TITLE_TO_RACE = [...TITLE_TO_SELECT, wait(25), tap('fire')];

/**
 * Ticks from the start of a race to a results screen that has been up long enough to take input,
 * for a player who never swims. The race limit ends any race, so this holds whatever the rivals'
 * tuning: the countdown, the limit, the 90 ticks before results show, then 30 more, past the
 * menu's 20 ticks of ignoring fire presses. An idle race usually ends sooner, when the rivals finish.
 */
export const IDLE_TO_RESULTS = COUNTDOWN_TICKS + RACE_LIMIT_TICKS + 90 + 30;

/** Ticks of TOP_ROUTE's last step, a hold right that runs on past the finish, crossed on the step before it. */
export const TOP_ROUTE_LAST_HOLD = 30;

/**
 * Swims the whole course without dashes or items on the default seed (1), from the start of the
 * countdown, riding all four Maelstrom pools and going over the coral gate. Re-recorded after the
 * Jelly Field steering fix with the medium's aim (`Medium.aimFrom`, 3 tiles ahead) bent round
 * hazards by `avoidHazards` and snapped to the eight key directions. After 30 ticks without
 * improving `Medium.distanceAt`, it nudges 45 degrees off the aim for 24 ticks, alternating
 * sides. With the lit cave exit it crosses the finish on tick 9556 from the start of the countdown.
 * `top-route.test.ts` checks it crosses at least 300 ticks before the DNF cutoff.
 *
 * Results come up about 60 ticks after it ends. The route is tied to Sunlit Shallows and the rivals'
 * tuning (they bump and hit the player, and the pace they hold decides when the race would end on
 * its own); reshaping either means re-recording it. It never relies on a rival breaking the gate.
 */
export const TOP_ROUTE = [
  wait(181),
  hold(['right', 'down'], 42),
  hold('right', 120),
  hold(['right', 'down'], 10),
  hold('right', 131),
  hold(['right', 'up'], 9),
  hold('up', 31),
  hold(['left', 'up'], 9),
  hold(['left', 'down'], 9),
  hold('up', 6),
  hold(['right', 'up'], 6),
  hold('right', 1),
  hold(['left', 'up'], 2),
  hold('right', 1),
  hold(['left', 'up'], 1),
  hold(['right', 'up'], 3),
  hold('right', 6),
  hold(['right', 'up'], 10),
  hold('up', 6),
  hold(['left', 'up'], 20),
  hold(['left', 'down'], 4),
  hold('left', 1),
  hold('up', 5),
  hold(['right', 'up'], 4),
  hold('right', 7),
  hold(['right', 'down'], 13),
  hold('right', 6),
  hold(['right', 'up'], 24),
  hold('right', 6),
  hold(['right', 'down'], 1),
  hold('down', 6),
  hold(['right', 'down'], 17),
  hold('right', 6),
  hold(['right', 'up'], 20),
  hold('right', 4),
  hold(['right', 'down'], 38),
  hold('down', 59),
  hold('right', 367),
  hold(['right', 'up'], 2),
  hold('right', 5),
  hold(['right', 'up'], 7),
  hold('right', 2),
  hold(['right', 'up'], 7),
  hold('right', 8),
  hold(['right', 'up'], 1),
  hold('right', 13),
  hold(['right', 'up'], 19),
  hold('right', 13),
  hold(['right', 'up'], 27),
  hold('right', 6),
  hold(['right', 'up'], 6),
  hold('right', 279),
  hold(['right', 'down'], 24),
  hold('right', 136),
  hold(['right', 'up'], 52),
  hold('right', 67),
  hold(['right', 'up'], 8),
  hold('right', 502),
  hold(['right', 'down'], 123),
  hold('right', 28),
  hold(['right', 'down'], 7),
  hold('right', 241),
  hold(['right', 'up'], 31),
  hold('right', 75),
  hold(['right', 'up'], 8),
  hold('right', 55),
  hold(['right', 'up'], 6),
  hold('up', 20),
  hold('right', 5),
  hold('down', 4),
  hold('up', 2),
  hold('down', 4),
  hold('right', 160),
  hold(['right', 'down'], 4),
  hold('right', 63),
  hold(['right', 'up'], 42),
  hold('down', 3),
  hold(['right', 'up'], 1),
  hold('up', 3),
  hold(['right', 'up'], 2),
  hold(['left', 'down'], 3),
  hold('down', 6),
  hold(['right', 'down'], 15),
  hold('right', 71),
  hold(['right', 'down'], 43),
  hold('right', 76),
  hold(['right', 'up'], 12),
  hold('up', 25),
  hold(['right', 'up'], 16),
  hold('right', 12),
  hold(['right', 'down'], 25),
  hold('right', 103),
  hold(['right', 'down'], 6),
  hold('right', 73),
  hold(['right', 'up'], 37),
  hold('right', 1),
  hold(['right', 'up'], 10),
  hold('right', 26),
  hold(['right', 'down'], 39),
  hold('right', 22),
  hold(['right', 'down'], 52),
  hold('right', 52),
  hold(['right', 'down'], 2),
  hold('right', 8),
  hold(['right', 'down'], 3),
  hold('right', 9),
  hold(['right', 'down'], 2),
  hold('right', 87),
  hold(['right', 'down'], 40),
  hold('up', 7),
  hold('right', 81),
  hold(['right', 'down'], 3),
  hold(['right', 'up'], 15),
  hold('right', 37),
  hold(['right', 'down'], 1),
  hold('right', 1),
  hold('up', 1),
  hold(['right', 'down'], 2),
  hold('up', 1),
  hold(['right', 'down'], 5),
  hold('up', 1),
  hold('right', 3),
  hold(['right', 'down'], 1),
  hold('right', 2),
  hold(['right', 'down'], 2),
  hold('down', 9),
  hold('right', 707),
  hold(['right', 'up'], 30),
  hold('right', 1),
  hold(['right', 'up'], 15),
  hold('up', 6),
  hold('down', 1),
  hold('right', 702),
  hold(['right', 'up'], 28),
  hold('right', 34),
  hold(['right', 'down'], 3),
  hold('right', 2),
  hold(['right', 'down'], 5),
  hold('right', 5),
  hold(['right', 'down'], 2),
  hold('right', 210),
  hold(['right', 'up'], 31),
  hold('right', 28),
  hold(['right', 'down'], 101),
  hold('right', 1),
  hold(['right', 'down'], 1),
  hold('right', 18),
  hold(['right', 'up'], 3),
  hold('right', 1),
  hold(['right', 'up'], 54),
  hold('right', 196),
  hold(['right', 'up'], 58),
  hold('right', 3),
  hold(['right', 'up'], 2),
  hold('right', 32),
  hold(['right', 'down'], 27),
  hold('down', 18),
  hold(['right', 'down'], 11),
  hold('right', 95),
  hold(['right', 'up'], 1),
  hold('right', 479),
  hold(['right', 'up'], 3),
  hold('right', 604),
  hold(['right', 'up'], 56),
  hold('right', 178),
  hold(['right', 'up'], 33),
  hold('up', 17),
  hold(['right', 'up'], 2),
  hold('right', 30),
  hold(['right', 'down'], 1),
  hold('right', 8),
  hold(['right', 'down'], 4),
  hold('right', 321),
  hold(['right', 'down'], 61),
  hold('down', 6),
  hold(['left', 'down'], 1),
  hold(['right', 'down'], 19),
  hold('right', 205),
  hold(['right', 'down'], 8),
  hold(['right', 'up'], 1),
  hold(['right', 'down'], 5),
  hold(['right', 'up'], 27),
  hold('right', 8),
  hold('down', 7),
  hold('right', 3),
  hold(['right', 'up'], 10),
  hold('right', 31),
  hold(['right', 'down'], 6),
  hold('right', 135),
  hold(['right', 'down'], 5),
  hold('right', 5),
  hold(['right', 'down'], 6),
  hold('right', 51),
  hold('down', 1),
  hold('right', 38),
  hold(['right', 'up'], 25),
  hold('right', 2),
  hold(['right', 'down'], 10),
  hold('down', 9),
  hold(['right', 'down'], 4),
  hold('right', 44),
  hold(['right', 'up'], 14),
  hold('right', 39),
  hold(['right', 'down'], 73),
  hold('right', 66),
  hold(['right', 'down'], 1),
  hold(['right', 'up'], 1),
  hold('up', 3),
  hold('right', 147),
  hold('right', TOP_ROUTE_LAST_HOLD),
];
