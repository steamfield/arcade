/**
 * Effects over a board: the callout (`callout.ts`), cleared cells popping, confetti and dust
 * (through a `ParticlePool`), and board shake. Everything sits in one layer that follows the board's
 * rectangle and shake, drawn above every board so one board's confetti is never hidden behind
 * another. Everything here is visual state advanced by wall time; nothing reads or writes logic.
 * Game objects are made once and reused, so a busy chain allocates nothing.
 */
import { createRng } from '@arcade/core';
import type Phaser from 'phaser';
import type { Colour } from '../../logic/types.ts';
import type { BoardRect } from '../layout.ts';
import { Callout, type RowIsEmpty } from './callout.ts';
import type { Palette } from './palette.ts';
import { ParticlePool } from './particles.ts';
import { CLEARING_SQUARE_KEY, CLEARING_TRIANGLE_KEY } from './textures.ts';

export type { RowIsEmpty } from './callout.ts';

/** What the effects need to know about where and how to draw. */
export interface FxOptions {
  palette: Palette;
  /** Skip all motion and show only the end state. */
  reducedMotion: boolean;
}

/** The effects layer's depth: above every board's cells, below the pair in play. */
export const FX_DEPTH = 20;

const MAX_POPS = 32;
const POP_MS = 180;
const POP_GROWTH = 0.45;
/** Confetti launch speed in cells per second. */
const LAUNCH_SPEED = 9;
const CONFETTI_PER_POP = 3;
const BOARD_CONFETTI = 90;
const COLOURS: readonly Colour[] = ['p', 'y', 'v'];
/** Shake: trauma decays per second; the offset is this share of a cell at full trauma. */
const SHAKE_DECAY = 3;
const SHAKE_CELLS = 0.16;

interface Pop {
  image: Phaser.GameObjects.Image;
  age: number;
}

/** The effects layer for one board. Positions passed in are in board pixels. */
export class BoardFx {
  private readonly options: FxOptions;
  private readonly rng = createRng(0x9e3779b9);
  private readonly layer: Phaser.GameObjects.Container;
  private readonly particles: ParticlePool;
  private readonly pops: Pop[] = [];
  private readonly callout: Callout;
  private rect: BoardRect = { x: 0, y: 0, width: 0, height: 0, cell: 0 };
  /** The chain a `chain.step` event announced, so its callout scales in rather than appearing. */
  private announcedChain = 0;
  private trauma = 0;
  private readonly shake = { x: 0, y: 0 };

  constructor(scene: Phaser.Scene, options: FxOptions) {
    this.options = options;
    this.layer = scene.add.container(0, 0).setDepth(FX_DEPTH);
    for (let i = 0; i < MAX_POPS; i++) {
      const image = scene.add.image(0, 0, '__DEFAULT').setVisible(false);
      this.layer.add(image);
      this.pops.push({ image, age: POP_MS });
    }
    this.particles = new ParticlePool(scene, this.layer);
    this.callout = new Callout(scene, this.layer, options.palette, options.reducedMotion);
  }

  /** Moves the layer to a board's rectangle. */
  layout(rect: BoardRect): void {
    this.rect = rect;
    this.particles.setCell(rect.cell);
    this.callout.layout(rect, this.layer.scene.scale.width);
  }

  /** The board's shake offset this frame, in pixels. The returned object is reused. */
  shakeOffset(): Readonly<{ x: number; y: number }> {
    return this.shake;
  }

  /** Stops every effect at once: no shake, no callout, no pops or particles in flight. */
  reset(): void {
    this.trauma = 0;
    this.shake.x = 0;
    this.shake.y = 0;
    this.announcedChain = 0;
    this.callout.reset();
    for (const pop of this.pops) {
      pop.age = POP_MS;
      pop.image.setVisible(false);
    }
    this.particles.reset();
  }

  /**
   * Answers a chain step: its callout will scale in when shown, and chains of three or more add
   * shake.
   */
  chainStep(chain: number): void {
    this.announcedChain = chain;
    if (this.options.reducedMotion || chain < 3) return;
    this.trauma = Math.min(1, this.trauma + 0.35 + 0.1 * (chain - 3));
  }

  /** Pops a cleared cell outward and throws a few confetti shapes in its colour. */
  popCell(col: number, row: number, colour: Colour, triangle: boolean): void {
    if (this.options.reducedMotion) return;
    const x = (col + 0.5) * this.rect.cell;
    const y = (row + 0.5) * this.rect.cell;
    const pop = this.freePop();
    if (pop) {
      pop.age = 0;
      pop.image
        .setTexture(triangle ? CLEARING_TRIANGLE_KEY : CLEARING_SQUARE_KEY)
        .setPosition(x, y)
        .setVisible(true);
    }
    this.particles.confetti(x, y, colour, CONFETTI_PER_POP, LAUNCH_SPEED);
  }

  /** Confetti in every colour over the whole board, for a cleared playfield. */
  celebrate(): void {
    if (this.options.reducedMotion) return;
    const { width, height } = this.rect;
    for (let i = 0; i < BOARD_CONFETTI; i++) {
      const x = this.rng.next() * width;
      const y = this.rng.next() * height * 0.6;
      this.particles.confetti(x, y, COLOURS[i % COLOURS.length] as Colour, 1, LAUNCH_SPEED * 1.4);
    }
  }

  /** A small puff of dust at a point in board pixels, for a hard landing. */
  dust(x: number, y: number): void {
    if (this.options.reducedMotion) return;
    this.particles.dust(x, y);
  }

  /**
   * Shows the callout beside a cleared row for a chain of 2 or more, or a move that has cleared
   * `lines` of 2 or more; see `calloutLabel` for the wording.
   */
  showCallout(chain: number, lines: number, row: number, rowIsEmpty: RowIsEmpty): void {
    this.callout.show(chain, lines, row, rowIsEmpty, this.announcedChain);
  }

  /** Hides the callout. */
  hideCallout(): void {
    this.callout.hide();
  }

  /** Advances every effect by real time and moves the layer with the board and its shake. */
  update(deltaMs: number): void {
    const dt = deltaMs / 1000;
    this.updatePops(deltaMs);
    this.particles.update(deltaMs);
    this.callout.update(deltaMs);
    this.trauma = Math.max(0, this.trauma - SHAKE_DECAY * dt);
    const reach = this.rect.cell * SHAKE_CELLS * this.trauma * this.trauma;
    this.shake.x = reach === 0 ? 0 : (this.rng.next() * 2 - 1) * reach;
    this.shake.y = reach === 0 ? 0 : (this.rng.next() * 2 - 1) * reach;
    this.layer.setPosition(this.rect.x + this.shake.x, this.rect.y + this.shake.y);
  }

  /** Removes everything the layer created. */
  destroy(): void {
    this.particles.destroy();
    this.layer.destroy();
  }

  /** A pop that has finished, or undefined when all are showing. An index loop, so a clear allocates nothing. */
  private freePop(): Pop | undefined {
    for (let i = 0; i < this.pops.length; i++) {
      const pop = this.pops[i];
      if (pop && pop.age >= POP_MS) return pop;
    }
    return undefined;
  }

  private updatePops(deltaMs: number): void {
    for (const pop of this.pops) {
      if (pop.age >= POP_MS) continue;
      pop.age += deltaMs;
      const t = Math.min(1, pop.age / POP_MS);
      pop.image.setScale(1 + POP_GROWTH * t).setAlpha(1 - t);
      if (t >= 1) pop.image.setVisible(false);
    }
  }
}
