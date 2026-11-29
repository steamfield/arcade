/**
 * The round paper pause button at the top-left of touch layouts: an ink border, a hard shadow and
 * two ink bars. Its tap area is at least 44 CSS pixels across.
 */
import type Phaser from 'phaser';
import type { Layout } from '../layout.ts';
import type { Palette } from './palette.ts';

export interface PauseButtonOptions {
  palette: Palette;
  /** Called when the button is tapped. */
  onPress(): void;
}

const DEPTH = 25;
const MARGIN = 10;
const RADIUS = 20;
const HIT_RADIUS = 24;
const SHADOW = 3;
const BORDER = 3;

export class PauseButton {
  private readonly options: PauseButtonOptions;
  private readonly face: Phaser.GameObjects.Graphics;
  private readonly zone: Phaser.GameObjects.Zone;

  constructor(scene: Phaser.Scene, options: PauseButtonOptions) {
    this.options = options;
    this.face = scene.add.graphics().setDepth(DEPTH);
    this.zone = scene.add.zone(0, 0, 1, 1).setDepth(DEPTH).setInteractive({ useHandCursor: true });
    this.zone.on('pointerdown', () => options.onPress());
  }

  /** Places the button at the top-left, sized for the canvas's pixel ratio; hidden unless the layout is touch. */
  layout(layout: Layout): void {
    const { palette } = this.options;
    const unit = layout.viewport.pixelRatio;
    const visible = layout.viewport.touch;
    this.face.setVisible(visible);
    if (this.zone.input) this.zone.input.enabled = visible;
    if (!visible) return;
    const radius = RADIUS * unit;
    const centre = { x: (MARGIN + RADIUS) * unit, y: (MARGIN + RADIUS) * unit };
    const shadow = SHADOW * unit;
    this.face.clear();
    this.face.fillStyle(palette.ink).fillCircle(centre.x + shadow, centre.y + shadow, radius);
    this.face.fillStyle(palette.paper).fillCircle(centre.x, centre.y, radius);
    this.face.lineStyle(BORDER * unit, palette.ink).strokeCircle(centre.x, centre.y, radius);
    const bar = { width: 5 * unit, height: 16 * unit };
    this.face.fillStyle(palette.ink);
    for (const offset of [-5.5, 5.5]) {
      this.face.fillRect(centre.x + offset * unit - bar.width / 2, centre.y - bar.height / 2, bar.width, bar.height);
    }
    this.zone.setPosition(centre.x, centre.y).setSize(HIT_RADIUS * 2 * unit, HIT_RADIUS * 2 * unit);
  }

  destroy(): void {
    this.face.destroy();
    this.zone.destroy();
  }
}
