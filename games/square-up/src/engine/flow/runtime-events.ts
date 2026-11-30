/**
 * What goes in the runtime's event log: the logic's events and the few the engine adds (a scene
 * started, a save written or failed), and how to pick the logic's back out for the audio and views.
 */
import type { GameEvent } from '../../logic/events.ts';

/** Phaser scene keys, one per screen. */
export type SceneKey = 'boot' | 'menu' | 'play';

/** Events the engine adds on top of the logic's. */
export type EngineEvent =
  | { type: 'scene.started'; scene: SceneKey }
  | { type: 'save.written' }
  | { type: 'save.failed'; reason: string };

/** Everything that can appear in the runtime's event log. */
export type RuntimeEvent = GameEvent | EngineEvent;

/** Engine event types, which the audio and views skip. */
const ENGINE_EVENT_TYPES: ReadonlySet<string> = new Set(['scene.started', 'save.written', 'save.failed']);

/** The events the logic emitted, in order, leaving out the ones the engine added. */
export function gameEvents(events: readonly RuntimeEvent[]): GameEvent[] {
  return events.filter((event): event is GameEvent => !ENGINE_EVENT_TYPES.has(event.type));
}
