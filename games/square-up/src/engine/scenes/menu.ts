/** The menu screen: the background kit with the runtime's panel over it (title, difficulty, settings). */
import Phaser from 'phaser';
import type { Viewport } from '../layout.ts';
import type { Runtime } from '../runtime.ts';

export class MenuScene extends Phaser.Scene {
  private readonly rt: Runtime;
  constructor(rt: Runtime, _viewport: () => Viewport) {
    super('menu');
    this.rt = rt;
  }
  create() {
    this.rt.entered('menu');
  }
}
