/**
 * The numbers a solo run's results show that the playfield doesn't keep: triangles cleared, the
 * longest chain and the time played, for the current level and for the whole run. They are
 * counted from drained logic events and from ticks played, so pauses never count.
 */
import type { GameEvent } from '../../logic/events.ts';

/** Counts over one stretch of play. */
export interface Tally {
  triangles: number;
  /** The longest chain, in steps. */
  bestChain: number;
  /** Ticks played, pauses left out. */
  ticks: number;
}

/** The tallies for the level in play and for the run so far. */
export interface RunStats {
  level: Tally;
  run: Tally;
}

function emptyTally(): Tally {
  return { triangles: 0, bestChain: 0, ticks: 0 };
}

/** Stats for a run that has not started playing yet. */
export function createRunStats(): RunStats {
  return { level: emptyTally(), run: emptyTally() };
}

/** Starts counting a new level; the run's tally carries on. */
export function startLevelStats(stats: RunStats): void {
  stats.level = emptyTally();
}

/** Counts one tick of play. */
export function countTick(stats: RunStats): void {
  stats.level.ticks += 1;
  stats.run.ticks += 1;
}

/** Folds this tick's logic events into both tallies. */
export function countEvents(stats: RunStats, events: readonly GameEvent[]): void {
  for (const event of events) {
    // move.settled carries the move's triangle total, so a cell in two crossing lines counts once.
    if (event.type === 'move.settled') addTriangles(stats, event.triangles);
    if (event.type === 'line.cleared') raiseChain(stats, event.chain);
  }
}

function addTriangles(stats: RunStats, triangles: number): void {
  stats.level.triangles += triangles;
  stats.run.triangles += triangles;
}

function raiseChain(stats: RunStats, chain: number): void {
  stats.level.bestChain = Math.max(stats.level.bestChain, chain);
  stats.run.bestChain = Math.max(stats.run.bestChain, chain);
}
