/** Effects over a board: chain callouts, pops, squash and shake. Visual state only. */
import type Phaser from 'phaser';
import type { BoardRect } from '../layout.ts';
import type { Palette } from './palette.ts';

/** What the effects need to know about where and how to draw. */
export interface FxOptions {
  palette: Palette;
  /** Skip all motion and show only the end state. */
  reducedMotion: boolean;
}

/** The effects layer for one board. */
export class BoardFx {
  constructor(_scene: Phaser.Scene, _options: FxOptions) {}
  /** Moves the layer to a board's rectangle. */
  layout(_rect: BoardRect): void {}
  /** Removes everything the layer created. */
  destroy(): void {}
}
