/**
 * Effects over a board: the chain callout, cleared cells popping, confetti and dust, and board
 * shake. Everything here is visual state advanced by wall time; nothing reads or writes logic.
 * Game objects are made once and reused, so a busy chain allocates nothing.
 */
import { createRng } from '@arcade/core';
import type Phaser from 'phaser';
import { type Colour, ROWS } from '../../logic/types.ts';
import type { BoardRect } from '../layout.ts';
import type { Palette } from './palette.ts';
import { popStyle } from './pop-text.ts';
import { CLEARING_SQUARE_KEY, CLEARING_TRIANGLE_KEY, confettiKeysFor, DUST_KEY } from './textures.ts';

/** What the effects need to know about where and how to draw. */
export interface FxOptions {
  palette: Palette;
  /** Skip all motion and show only the end state. */
  reducedMotion: boolean;
}

/** Answers whether a board row has nothing in it, for placing the callout over empty space. */
export type RowIsEmpty = (row: number) => boolean;

const MAX_PARTICLES = 150;
const MAX_POPS = 32;
const POP_MS = 180;
const POP_GROWTH = 0.45;
const PARTICLE_MS = 700;
/** Gravity and launch speed in cells per second. */
const GRAVITY = 30;
const LAUNCH_SPEED = 9;
const CONFETTI_PER_POP = 3;
const BOARD_CONFETTI = 90;
const DUST_PER_PUFF = 4;
/** The callout's outer radius in cells at chain 2, growing per step up to `CALLOUT_MAX_CHAIN`. */
const CALLOUT_RADIUS = 1.7;
const CALLOUT_GROWTH = 0.18;
const CALLOUT_MAX_CHAIN = 6;
const CALLOUT_SPIKES = 12;
const CALLOUT_INNER = 0.74;
const CALLOUT_TILT = -0.14;
const CALLOUT_IN_MS = 220;
/** Mock units for the callout's outline and shadow, at a 36 px cell. */
const CALLOUT_LINE = 3 / 36;
const CALLOUT_SHADOW = 4 / 36;
/** Shake: trauma decays per second; the offset is this share of a cell at full trauma. */
const SHAKE_DECAY = 3;
const SHAKE_CELLS = 0.16;

interface Particle {
  image: Phaser.GameObjects.Image;
  vx: number;
  vy: number;
  spin: number;
  age: number;
  life: number;
}

interface Pop {
  image: Phaser.GameObjects.Image;
  age: number;
}

/** The effects layer for one board. */
export class BoardFx {
  private readonly options: FxOptions;
  private readonly rng = createRng(0x9e3779b9);
  private readonly particles: Particle[] = [];
  private readonly pops: Pop[] = [];
  private readonly callout: Phaser.GameObjects.Container;
  private readonly burst: Phaser.GameObjects.Graphics;
  private readonly calloutText: Phaser.GameObjects.Text;
  private rect: BoardRect = { x: 0, y: 0, width: 0, height: 0, cell: 0 };
  private screenWidth = 0;
  private calloutChain = 0;
  private calloutAge = CALLOUT_IN_MS;
  /** The board rectangle the callout was placed for, so a relayout places it again. */
  private calloutRect: BoardRect | null = null;
  /** The chain a `chain.step` event announced, so its callout scales in rather than appearing. */
  private announcedChain = 0;
  private trauma = 0;
  private readonly shake = { x: 0, y: 0 };

  constructor(scene: Phaser.Scene, options: FxOptions) {
    this.options = options;
    for (let i = 0; i < MAX_POPS; i++) {
      this.pops.push({ image: scene.add.image(0, 0, '__DEFAULT').setVisible(false), age: POP_MS });
    }
    for (let i = 0; i < MAX_PARTICLES; i++) {
      const image = scene.add.image(0, 0, '__DEFAULT').setVisible(false);
      this.particles.push({ image, vx: 0, vy: 0, spin: 0, age: 0, life: 0 });
    }
    this.burst = scene.add.graphics();
    this.calloutText = scene.add.text(0, 0, '', popStyle(options.palette, 16, options.palette.paper)).setOrigin(0.5);
    this.callout = scene.add.container(0, 0, [this.burst, this.calloutText]).setVisible(false);
    this.screenWidth = scene.scale.width;
  }

  /** Moves the layer to a board's rectangle. */
  layout(rect: BoardRect): void {
    this.rect = rect;
    this.screenWidth = this.callout.scene.scale.width;
  }

  /** The board's shake offset this frame, in pixels. The returned object is reused. */
  shakeOffset(): Readonly<{ x: number; y: number }> {
    return this.shake;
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
    const { x, y } = this.cellCentre(col, row);
    const pop = this.pops.find((candidate) => candidate.age >= POP_MS);
    if (pop) {
      pop.age = 0;
      pop.image
        .setTexture(triangle ? CLEARING_TRIANGLE_KEY : CLEARING_SQUARE_KEY)
        .setPosition(x, y)
        .setVisible(true);
    }
    this.confetti(x, y, colour, CONFETTI_PER_POP, LAUNCH_SPEED);
  }

  /** Confetti in every colour over the whole board, for a cleared playfield. */
  celebrate(): void {
    if (this.options.reducedMotion) return;
    const { rect } = this;
    const colours: readonly Colour[] = ['p', 'y', 'v'];
    for (let i = 0; i < BOARD_CONFETTI; i++) {
      const x = rect.x + this.rng.next() * rect.width;
      const y = rect.y + this.rng.next() * rect.height * 0.6;
      this.confetti(x, y, colours[i % colours.length] as Colour, 1, LAUNCH_SPEED * 1.4);
    }
  }

  /** A small puff of dust at a point, for a hard landing. */
  dust(x: number, y: number): void {
    if (this.options.reducedMotion) return;
    for (let i = 0; i < DUST_PER_PUFF; i++) {
      const side = i % 2 === 0 ? -1 : 1;
      this.launch(DUST_KEY, x, y, side * (2 + this.rng.next() * 3), -1 - this.rng.next() * 2, 0.4);
    }
  }

  /**
   * Shows the chain callout beside a cleared row, over the board's edge or empty board space,
   * scaling it in when the chain is new.
   */
  showCallout(chain: number, row: number, rowIsEmpty: RowIsEmpty): void {
    // Placed once per chain step and layout: while squares settle the cleared row is gone, and
    // the callout should stay where the line was.
    if (chain === this.calloutChain && this.calloutRect === this.rect) return;
    if (chain !== this.calloutChain) {
      // A callout shown from state alone, as in a frozen capture, appears at full size.
      this.calloutAge = chain === this.announcedChain ? 0 : CALLOUT_IN_MS;
    }
    this.calloutChain = chain;
    this.calloutRect = this.rect;
    this.drawCallout(chain);
    const { x, y } = this.calloutSpot(row, this.calloutRadius(chain), rowIsEmpty);
    this.callout.setPosition(x, y).setVisible(true);
  }

  /** Hides the chain callout. */
  hideCallout(): void {
    this.calloutChain = 0;
    this.calloutRect = null;
    this.callout.setVisible(false);
  }

  /** Advances every effect by real time. */
  update(deltaMs: number): void {
    const dt = deltaMs / 1000;
    this.updatePops(deltaMs);
    this.updateParticles(deltaMs, dt);
    this.calloutAge += deltaMs;
    const grow = this.options.reducedMotion ? 1 : backOut(Math.min(1, this.calloutAge / CALLOUT_IN_MS));
    this.callout.setScale(grow);
    this.trauma = Math.max(0, this.trauma - SHAKE_DECAY * dt);
    const reach = this.rect.cell * SHAKE_CELLS * this.trauma * this.trauma;
    this.shake.x = (this.rng.next() * 2 - 1) * reach;
    this.shake.y = (this.rng.next() * 2 - 1) * reach;
  }

  /** Removes everything the layer created. */
  destroy(): void {
    for (const pop of this.pops) pop.image.destroy();
    for (const particle of this.particles) particle.image.destroy();
    this.callout.destroy();
  }

  private cellCentre(col: number, row: number): { x: number; y: number } {
    const { rect } = this;
    return { x: rect.x + (col + 0.5) * rect.cell, y: rect.y + (row + 0.5) * rect.cell };
  }

  private confetti(x: number, y: number, colour: Colour, count: number, speed: number): void {
    const keys = confettiKeysFor(colour);
    for (let i = 0; i < count; i++) {
      const angle = -Math.PI / 2 + (this.rng.next() - 0.5) * Math.PI * 1.2;
      const v = speed * (0.6 + this.rng.next() * 0.6);
      this.launch(keys[this.rng.int(0, keys.length - 1)] as string, x, y, Math.cos(angle) * v, Math.sin(angle) * v, 1);
    }
  }

  /** Starts a free particle; when all are live the launch is dropped, which caps the count. */
  private launch(key: string, x: number, y: number, vx: number, vy: number, lifeShare: number): void {
    const particle = this.particles.find((candidate) => candidate.age >= candidate.life);
    if (!particle) return;
    particle.vx = vx * this.rect.cell;
    particle.vy = vy * this.rect.cell;
    particle.spin = (this.rng.next() - 0.5) * 12;
    particle.age = 0;
    particle.life = PARTICLE_MS * lifeShare * (0.7 + this.rng.next() * 0.6);
    particle.image
      .setTexture(key)
      .setPosition(x, y)
      .setRotation(this.rng.next() * Math.PI)
      .setAlpha(1);
    particle.image.setVisible(true);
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

  private updateParticles(deltaMs: number, dt: number): void {
    const gravity = GRAVITY * this.rect.cell;
    for (const particle of this.particles) {
      if (particle.age >= particle.life) continue;
      particle.age += deltaMs;
      particle.vy += gravity * dt;
      const { image } = particle;
      image.setPosition(image.x + particle.vx * dt, image.y + particle.vy * dt);
      image.setRotation(image.rotation + particle.spin * dt);
      const left = 1 - particle.age / particle.life;
      image.setAlpha(Math.min(1, left * 3));
      if (left <= 0) image.setVisible(false);
    }
  }

  private calloutRadius(chain: number): number {
    const steps = Math.min(chain, CALLOUT_MAX_CHAIN) - 2;
    return this.rect.cell * CALLOUT_RADIUS * (1 + CALLOUT_GROWTH * Math.max(0, steps));
  }

  /**
   * Where the callout's centre goes: just outside the board beside the row when there is room on
   * the left or right, otherwise over the nearest run of empty rows above it, otherwise the top.
   */
  private calloutSpot(row: number, radius: number, rowIsEmpty: RowIsEmpty): { x: number; y: number } {
    const { rect } = this;
    const rowY = rect.y + (row + 0.5) * rect.cell;
    const gap = rect.cell * 0.15;
    if (rect.x >= 2 * radius + gap) return { x: rect.x - radius - gap, y: rowY };
    const right = rect.x + rect.width;
    if (this.screenWidth - right >= 2 * radius + gap) return { x: right + radius + gap, y: rowY };
    const rowsNeeded = Math.ceil((2 * radius) / rect.cell);
    let run = 0;
    for (let r = Math.min(row, ROWS) - 1; r >= 0; r--) {
      run = rowIsEmpty(r) ? run + 1 : 0;
      if (run >= rowsNeeded) return { x: rect.x + rect.width / 2, y: rect.y + (r + rowsNeeded / 2) * rect.cell };
    }
    return { x: rect.x + rect.width / 2, y: rect.y + radius };
  }

  private drawCallout(chain: number): void {
    const { palette } = this.options;
    const radius = this.calloutRadius(chain);
    const line = this.rect.cell * CALLOUT_LINE;
    const shadow = this.rect.cell * CALLOUT_SHADOW;
    this.burst.clear();
    this.burst.fillStyle(palette.ink);
    starPath(this.burst, radius, shadow);
    this.burst.fillPath();
    this.burst.fillStyle(palette.game.y).lineStyle(line, palette.ink);
    starPath(this.burst, radius, 0);
    this.burst.fillPath().strokePath();
    this.calloutText
      .setStyle(popStyle(palette, radius * 0.3, palette.paper))
      .setText(`chain\nx${chain}`)
      .setAlign('center')
      .setLineSpacing(-radius * 0.06);
    this.callout.setRotation(CALLOUT_TILT);
  }
}

/** Traces a starburst centred on the origin, shifted down and right by `offset`. */
function starPath(graphics: Phaser.GameObjects.Graphics, radius: number, offset: number): void {
  graphics.beginPath();
  for (let i = 0; i < CALLOUT_SPIKES * 2; i++) {
    const r = i % 2 === 0 ? radius : radius * CALLOUT_INNER;
    const angle = (i / (CALLOUT_SPIKES * 2)) * Math.PI * 2;
    const x = offset + Math.cos(angle) * r;
    const y = offset + Math.sin(angle) * r;
    if (i === 0) graphics.moveTo(x, y);
    else graphics.lineTo(x, y);
  }
  graphics.closePath();
}

/** An ease that overshoots a little before settling, for the callout popping in. */
function backOut(t: number): number {
  const s = 1.70158;
  const p = t - 1;
  return p * p * ((s + 1) * p + s) + 1;
}
