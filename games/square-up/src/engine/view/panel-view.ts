/** Draws a `Panel` as a sticker: title, stats, items and the cursor. One class serves every menu and overlay. */
import type Phaser from 'phaser';
import type { Layout } from '../layout.ts';
import type { Panel } from '../panels.ts';
import type { Palette } from './palette.ts';

export interface PanelViewOptions {
  palette: Palette;
  reducedMotion: boolean;
  /** Called with an item's index when it is tapped or clicked. */
  onPress(index: number): void;
}

/** `screen` fills the canvas (menus), `overlay` covers the board (pause, results), `strip` sits under the HUD and never covers the board (tutorial). */
export type PanelMode = 'screen' | 'overlay' | 'strip';

export class PanelView {
  constructor(_scene: Phaser.Scene, _options: PanelViewOptions) {}
  layout(_layout: Layout, _mode: PanelMode): void {}
  /** Shows `panel`, or hides the view with null. Cheap to call every frame with the same panel. */
  show(_panel: Panel | null): void {}
  destroy(): void {}
}
