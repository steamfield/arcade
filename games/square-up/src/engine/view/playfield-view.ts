/**
 * Draws one playfield inside a board rectangle and animates it from that seat's events. A scene
 * makes one per seat, so a second board or a mini view is another instance.
 */
import type Phaser from 'phaser';
import type { GameEvent } from '../../logic/events.ts';
import { cellAt } from '../../logic/grid.ts';
import type { Playfield } from '../../logic/playfield.ts';
import { COLS, ROWS } from '../../logic/types.ts';
import type { BoardRect } from '../layout.ts';
import type { Palette } from './palette.ts';

/** How a playfield view is set up. */
export interface PlayfieldViewOptions {
  seat: number;
  palette: Palette;
  /** Draw the landing outline for the pair in play. */
  ghost: boolean;
  /** Skip all motion and show only the end state. */
  reducedMotion: boolean;
}

/** One board on screen. */
export class PlayfieldView {
  private readonly graphics: Phaser.GameObjects.Graphics;
  private rect: BoardRect = { x: 0, y: 0, width: 0, height: 0, cell: 0 };
  private readonly options: PlayfieldViewOptions;

  constructor(scene: Phaser.Scene, options: PlayfieldViewOptions) {
    this.options = options;
    this.graphics = scene.add.graphics();
  }

  /** Moves and resizes the board. */
  layout(rect: BoardRect): void {
    this.rect = rect;
  }

  /** Redraws from the playfield. Call once per rendered frame. */
  sync(pf: Playfield): void {
    const { graphics, rect } = this;
    const { palette } = this.options;
    graphics.clear().fillStyle(palette.paper).fillRect(rect.x, rect.y, rect.width, rect.height);
    for (let row = 0; row < ROWS; row++) {
      for (let col = 0; col < COLS; col++) {
        const cell = cellAt(pf.grid, col, row);
        if (cell) this.block(col, row, palette.game[cell.colour], cell.kind === 'triangle');
      }
    }
    graphics.lineStyle(3, palette.ink).strokeRect(rect.x, rect.y, rect.width, rect.height);
  }

  /** Feeds the events drained since the last frame; the view picks out its own seat's. */
  onEvents(_events: readonly GameEvent[]): void {}

  /** Removes everything the view created. */
  destroy(): void {
    this.graphics.destroy();
  }

  private block(col: number, row: number, colour: number, triangle: boolean): void {
    const { graphics, rect } = this;
    const x = rect.x + col * rect.cell;
    const y = rect.y + row * rect.cell;
    graphics.fillStyle(colour);
    if (triangle) graphics.fillTriangle(x, y + rect.cell, x + rect.cell / 2, y, x + rect.cell, y + rect.cell);
    else graphics.fillRect(x + 1, y + 1, rect.cell - 2, rect.cell - 2);
  }
}
