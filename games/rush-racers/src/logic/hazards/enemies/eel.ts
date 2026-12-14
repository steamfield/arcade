/**
 * Eels lunge from a wall on a fixed cycle or when a swimmer approaches a marked hole.
 *
 * Ordinary eels start out of step and repeat the same cycle. A marked eel waits for a swimmer,
 * warns once, then sweeps the lane even if the swimmer turns away. Both are dangerous and
 * vulnerable only during the lunge, and rest in the hole before warning again.
 */
import { TICK_DT } from '@arcade/core';
import { LevelError } from '../../level/parse.ts';
import { cellAt } from '../../level/query.ts';
import { centreOf } from '../../racers.ts';
import { isDowned } from '../../status.ts';
import {
  type Box,
  type Enemy,
  type EnemyMode,
  type Level,
  type Racer,
  TILE,
  type Vec,
  type World,
} from '../../types.ts';
import type { CourseEnemy } from './encounters.ts';
import { EEL } from './tuning.ts';

/** Sides an eel's hole may be on, in the order they are tried, each with the way it lunges from there. */
const HOLES: readonly { wall: Vec; out: Vec }[] = [
  { wall: { x: -1, y: 0 }, out: { x: 1, y: 0 } },
  { wall: { x: 1, y: 0 }, out: { x: -1, y: 0 } },
  { wall: { x: 0, y: -1 }, out: { x: 0, y: 1 } },
  { wall: { x: 0, y: 1 }, out: { x: 0, y: -1 } },
];

const ARRIVAL_SLACK_TICKS = 2;
const HIDDEN_TICKS = EEL.cycleTicks - EEL.telegraphTicks - EEL.lungeTicks;

/**
 * Ticks of start offset per column and per row of an eel's home tile. A column step shifts an eel's
 * start by 37 ticks and a row step by 11; neither shares a factor with EEL.cycleTicks, so eels in a
 * row or a column spread through the cycle, though some nearby diagonal pairs land within a few ticks.
 */
const START_TICKS_PER_COL = 37;
const START_TICKS_PER_ROW = 11;

/**
 * The unit direction an eel at `home` lunges: away from the first rock beside it, trying left, right,
 * above, then below. `createEnemies` calls it once and stores the result as `enemy.out`.
 *
 * @throws {LevelError} With the tile's row and col when no orthogonal neighbour is rock, or when the
 *   EEL.lungeTiles tiles it would lunge across aren't all open water.
 */
export function eelOutward(level: Level, home: Vec): Vec {
  const hole = HOLES.find(({ wall }) => cellAt(level, home.x + wall.x, home.y + wall.y) === 'rock');
  if (!hole) {
    throw new LevelError(
      `Eel at row ${home.y}, col ${home.x} needs rock beside it (left, right, above or below) to hide in`,
      home.y,
      home.x,
    );
  }
  for (let step = 1; step <= EEL.lungeTiles; step++) {
    if (cellAt(level, home.x + hole.out.x * step, home.y + hole.out.y * step) === 'water') continue;
    throw new LevelError(
      `Eel at row ${home.y}, col ${home.x} needs ${EEL.lungeTiles} tiles of open water in front of its hole to lunge into`,
      home.y,
      home.x,
    );
  }
  return hole.out;
}

/**
 * Starts an ambush hidden and ready, or places a rhythmic eel at its tile's cycle offset.
 * An eel that starts in its warning announces its next one.
 */
export function startEel(eel: CourseEnemy): void {
  if (eel.tactic === 'ambush') {
    eel.modeTicks = HIDDEN_TICKS;
    placeEel(eel);
    return;
  }
  const offset = (eel.home.x * START_TICKS_PER_COL + eel.home.y * START_TICKS_PER_ROW) % EEL.cycleTicks;
  if (offset < HIDDEN_TICKS) {
    eel.mode = 'hidden';
    eel.modeTicks = offset;
  } else if (offset < HIDDEN_TICKS + EEL.telegraphTicks) {
    eel.mode = 'windup';
    eel.modeTicks = offset - HIDDEN_TICKS;
  } else {
    eel.mode = 'lunge';
    eel.modeTicks = offset - HIDDEN_TICKS - EEL.telegraphTicks;
  }
  placeEel(eel);
}

/** Only predict forward swimmers who can still see the entire warning before crossing. */
function approaching(eel: Enemy, racers: readonly Racer[], warning: number): boolean {
  const peak = warning + EEL.lungeTicks / 2;
  for (const racer of racers) {
    const { vx, vy } = racer.body;
    if (vx <= 0 || isDowned(racer)) continue;
    const centre = centreOf(racer);
    if (centre.x >= eel.at.x - (racer.body.w + EEL.size) / 2) continue;
    // Aim for the far edge of the head. Both lines lose speed as they leave the current.
    const arrival = (eel.at.x + EEL.size / 2 - centre.x) / (vx * TICK_DT);
    if (arrival < peak - ARRIVAL_SLACK_TICKS || arrival > peak) continue;
    const depth = (centre.y + vy * peak * TICK_DT - eel.at.y) * eel.out.y;
    if (depth >= -EEL.size / 2 && depth <= EEL.lungeTiles * TILE + EEL.size / 2) return true;
  }
  return false;
}

/**
 * One eel's tick through its cycle. Emits `enemy.telegraphed` as the warning starts.
 *
 * @param index The eel's place in `world.enemies`, for events.
 */
export function stepEel(world: World, eel: CourseEnemy, index: number, racers: readonly Racer[]): void {
  const ambush = eel.tactic === 'ambush';
  const warning = ambush && world.difficulty === 'easy' ? EEL.easyWarning : EEL.telegraphTicks;
  eel.modeTicks += 1;
  if (eel.mode === 'hidden') {
    if (eel.modeTicks < HIDDEN_TICKS || (ambush && !approaching(eel, racers, warning))) return;
    enter(eel, 'windup');
    world.events.emit({ type: 'enemy.telegraphed', index, kind: 'eel' });
  } else if (eel.mode === 'windup' && eel.modeTicks >= warning) {
    enter(eel, 'lunge');
  } else if (eel.mode === 'lunge' && eel.modeTicks >= EEL.lungeTicks) {
    enter(eel, 'hidden');
  }
  placeEel(eel);
}

/**
 * Where the eel's centre is: its home tile centre, pushed out along `enemy.out` by a triangle that
 * peaks at EEL.lungeTiles halfway through the lunge.
 */
function placeEel(eel: Enemy): void {
  const { out } = eel;
  const half = EEL.lungeTicks / 2;
  const reach = eel.mode === 'lunge' ? (EEL.lungeTiles * TILE * (half - Math.abs(eel.modeTicks - half))) / half : 0;
  eel.at = { x: (eel.home.x + 0.5) * TILE + out.x * reach, y: (eel.home.y + 0.5) * TILE + out.y * reach };
  eel.facing = out.x < 0 ? -1 : 1;
}

/** The tile span an eel can reach from home, as a box in world px: what a rival steers clear of. */
export function eelReachBox(eel: Enemy): Box {
  const size = EEL.size;
  const { out } = eel;
  const cx = (eel.home.x + 0.5) * TILE;
  const cy = (eel.home.y + 0.5) * TILE;
  const ex = cx + out.x * EEL.lungeTiles * TILE;
  const ey = cy + out.y * EEL.lungeTiles * TILE;
  const x = Math.min(cx, ex) - size / 2;
  const y = Math.min(cy, ey) - size / 2;
  return { x, y, w: Math.abs(ex - cx) + size, h: Math.abs(ey - cy) + size };
}

function enter(eel: Enemy, mode: EnemyMode): void {
  eel.mode = mode;
  eel.modeTicks = 0;
}
