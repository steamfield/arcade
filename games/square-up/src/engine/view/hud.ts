/** One seat's HUD: level, triangles left, score and the next pair. */
import type Phaser from 'phaser';
import type { Match } from '../../logic/match.ts';
import type { Layout } from '../layout.ts';
import type { Palette } from './palette.ts';

/** How a HUD is set up. */
export interface HudOptions {
  seat: number;
  palette: Palette;
  /** Skip all motion. */
  reducedMotion: boolean;
}

/** The HUD for one seat. */
export class HudView {
  constructor(_scene: Phaser.Scene, _options: HudOptions) {}
  /** Places the HUD from the layout's rectangles for its seat. */
  layout(_layout: Layout): void {}
  /** Shows the seat's current numbers and next pair. Call once per rendered frame. */
  sync(_match: Match): void {}
  /** Removes everything the HUD created. */
  destroy(): void {}
}
