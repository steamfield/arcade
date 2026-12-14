/**
 * What tests and `arcade see` read about the running game: a small, stable
 * summary for assertions and the CLI (with a `threat` readout of the squid warnings), and a fuller state dump for state.json.
 */
import type { SaveStatus } from '@arcade/save';
import { hashWorld } from '../logic/hash.ts';
import { counterFor } from '../logic/race/counter.ts';
import { bestFor } from '../logic/records.ts';
import { NEW_GAME } from '../logic/save.ts';
import type { World } from '../logic/types.ts';
import { summarize, toAscii } from '../logic/world.ts';
import { mediumIdOf } from '../logic/worlds/index.ts';
import { localOf } from './local-racer.ts';
import { friendsSummary, netSummary } from './online/net-summary.ts';
import type { Runtime } from './runtime.ts';
import { rowText } from './scenes/course.ts';
import { HOW_TO_PLAY_PAGES } from './screens/how-to-play.ts';
import { type Jukebox, selectedTrack } from './screens/jukebox.ts';
import { formatBest, levelBanner, racerName } from './view/race-text.ts';
import { squidHuntingLocal } from './view/threat-math.ts';

/** How much art the game has built. */
export interface ArtSummary {
  /** Phaser texture keys, not counting Phaser's own defaults. */
  textures: number;
  /** World and theme ids whose art is registered, in load order. */
  art: readonly string[];
}

/**
 * Scene, save status, the character slot 1 races as (the select cursor while picking), the
 * course and its medium, the difficulty in force and the world summary of the local racer (with the difficulty the race was built on, the
 * `levelBanner` the countdown shows, null once it ends, and the in-race `hints` showing), plus the menu on
 * menu screens, the best line as shown on the title (for the level now selected) and, after online play ended with a notice, that `onlineNotice`, on course select each row as
 * shown (`courseSelect.rows`: id, name and best time on the level in force) and the cursor's row
 * (`courseSelect.selected`), on select the highlighted racer's name as the card shows it in the course's
 * world (`selectName`), the 1-based page on How to Play, the friends screen (`friends`) on Friends, the sound test on the
 * jukebox screen (`jukebox`, see `jukeboxOf`), the race's `track` during race and results, and the race outcome on results. `local` names the slot the screen follows, and is present only when
 * a `?local=` was accepted (a debug race, never saved). `net` describes the online room and race
 * while a room is open, until the player leaves online play (see `netSummary`). During an online
 * race `course` and `medium` are the race's, which the host picked. `textures` and `art` say how much
 * art is built (see `ArtSummary`).
 *
 * @param sceneRunning Whether Phaser is actually running `rt.scene`. When it isn't, the
 * scene reads 'none', so a runtime that believes in a scene Phaser stopped is visible.
 */
export function debugSummary(
  rt: Runtime,
  saveStatus: SaveStatus,
  sceneRunning: boolean,
  art: ArtSummary,
): Record<string, unknown> {
  const { menu, world } = rt;
  const net = netSummary(rt.flow);
  return {
    scene: sceneRunning ? rt.scene : 'none',
    save: saveStatus,
    character: rt.selectedCharacter,
    course: rt.raceCourse.id,
    medium: mediumIdOf(rt.raceCourse),
    difficulty: rt.settings.difficulty,
    textures: art.textures,
    art: art.art,
    ...(world
      ? {
          ...summarize(world, rt.localRacer),
          raceDifficulty: world.difficulty,
          levelBanner: levelBanner(world),
          threat: threatOf(world),
          hints: rt.hints,
        }
      : {}),
    ...(rt.localSlot === null ? {} : { local: rt.localSlot }),
    ...(menu ? { menu: { options: menu.options, selected: menu.selected } } : {}),
    ...(net ? { net } : {}),
    ...sceneDetails(rt),
  };
}

/** What the squid warnings on the HUD are showing: a squid locked on the local racer, and a squid latched on it. */
function threatOf(world: World) {
  return {
    counter: counterFor(world, localOf(world))?.kind ?? null,
    lockedOn: squidHuntingLocal(world) !== null,
    latched: localOf(world).status.latched > 0,
  };
}

function sceneDetails(rt: Runtime): Record<string, unknown> {
  const best = rt.save ? bestFor(rt.save, rt.course.id, rt.settings.difficulty) : null;
  if (rt.scene === 'title') {
    // Why online play ended, kept after the room is let go of, as the title shows it.
    const notice = rt.online.notice;
    return { best: best ? formatBest(best) : null, ...(notice ? { onlineNotice: notice } : {}) };
  }
  if (rt.scene === 'course') return { courseSelect: courseSelectOf(rt) };
  if (rt.scene === 'select') return { selectName: racerName(rt.selectedCharacter, rt.course).toUpperCase() };
  if (rt.scene === 'friends') return { friends: friendsSummary(rt.online) };
  if (rt.scene === 'howToPlay') return { howToPlay: { page: rt.howToPage + 1, pages: HOW_TO_PLAY_PAGES } };
  if (rt.scene === 'jukebox' && rt.jukebox) return { jukebox: jukeboxOf(rt.jukebox) };
  if (rt.scene === 'race') return { track: rt.raceTrack };
  if (rt.scene !== 'results') return {};
  if (!rt.lastResult) return { track: rt.raceTrack };
  const { result, newBest, saveFailed } = rt.lastResult;
  return { track: rt.raceTrack, result: { place: result.playerPlace, ticks: result.playerTicks, newBest, saveFailed } };
}

/** The sound test: the highlighted song, the playing one, its section sounding (or null) and every listed song in order. */
function jukeboxOf(jukebox: Jukebox) {
  return {
    selected: selectedTrack(jukebox).name,
    playing: jukebox.playing,
    section: jukebox.section,
    tracks: jukebox.tracks.map((track) => track.name),
  };
}

/** Course select's rows as the screen shows them, and the index of the cursor's row. */
function courseSelectOf(rt: Runtime) {
  const save = rt.save ?? NEW_GAME;
  const rows = rt.listedCourses.map((course) => ({ id: course.id, ...rowText(course, save, rt.settings.difficulty) }));
  return { rows, selected: rt.courseCursor };
}

/** Everything in the summary plus racers (with their characters), race state, settings, the save and the course as ASCII. */
export function debugState(
  rt: Runtime,
  saveStatus: SaveStatus,
  sceneRunning: boolean,
  art: ArtSummary,
): Record<string, unknown> {
  const { world } = rt;
  return {
    ...debugSummary(rt, saveStatus, sceneRunning, art),
    save: rt.save,
    saveStatus,
    settings: rt.settings,
    lastResult: rt.lastResult,
    race: world?.race ?? null,
    racers:
      world?.racers.map(({ id, character, body, facing, kickCooldown, place, progress, finished }) => ({
        id,
        character,
        body,
        facing,
        kickCooldown,
        place,
        progress,
        finished,
      })) ?? [],
    ascii: world ? toAscii(world) : null,
    ...(world ? { worldHash: hashWorld(world) } : {}),
  };
}
