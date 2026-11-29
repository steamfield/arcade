/** The 90s shapes around the board: placed from the layout, and reacting to clears and chains. */
import type Phaser from 'phaser';
import type { GameEvent } from '../../logic/events.ts';
import type { Layout } from '../layout.ts';
import type { Palette } from './palette.ts';

/** How the kit is set up. */
export interface KitOptions {
  palette: Palette;
  /** Skip all motion. */
  reducedMotion: boolean;
}

/** The background kit for one scene. */
export class KitView {
  constructor(_scene: Phaser.Scene, _options: KitOptions) {}
  /** Places the kit around the boards. `level` picks the ground colour and large shapes. */
  layout(_layout: Layout, _level: number): void {}
  /** Feeds the events drained since the last frame. */
  onEvents(_events: readonly GameEvent[]): void {}
  /** Advances idle motion by real time. */
  update(_deltaMs: number): void {}
  /** Removes everything the kit created. */
  destroy(): void {}
}
