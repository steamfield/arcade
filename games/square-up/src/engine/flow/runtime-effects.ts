/**
 * Carrying out what the flow asked for: the one place a `FlowEffect` becomes a save write, an
 * audio call, a scene switch or a restyle. The runtime hands over its devices as an `EffectTarget`.
 */
import type { Settings } from '../../logic/save.ts';
import type { AudioPort } from '../audio/index.ts';
import type { FlowEffect } from './flow-state.ts';
import type { SceneKey } from './runtime-events.ts';
import type { SaveQueue } from './save-queue.ts';

/** What effects act on. */
export interface EffectTarget {
  readonly saves: SaveQueue;
  readonly audio: AudioPort;
  /** The scene that last finished starting, read when each effect runs. */
  currentScene(): SceneKey;
  /** Switches to `scene`, or restarts it when it is the one showing. */
  goTo(scene: SceneKey): void;
  restyle(settings: Settings): void;
}

/** Carries out one effect. A `show` of the scene already up does nothing unless it asks to restart. */
export function applyEffect(effect: FlowEffect, target: EffectTarget): void {
  switch (effect.type) {
    case 'save':
      void target.saves.write(effect.data);
      break;
    case 'track':
      target.audio.setTrack(effect.track);
      break;
    case 'mute':
      target.audio.setMuted(effect.muted);
      break;
    case 'show':
      if (effect.restart || target.currentScene() !== effect.scene) target.goTo(effect.scene);
      break;
    case 'rebuild':
      target.goTo(target.currentScene());
      break;
    case 'restyle':
      target.restyle(effect.settings);
      break;
  }
}
