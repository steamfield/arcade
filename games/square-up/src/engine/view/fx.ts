/**
 * Effects over a board: the chain callout, cleared cells popping, confetti and dust (through a
 * `ParticlePool`), and board shake. Everything sits in one layer that follows the board's rectangle
 * and shake, drawn above every board so one board's confetti is never hidden behind another.
 * Everything here is visual state advanced by wall time; nothing reads or writes logic. Game
 * objects are made once and reused, so a busy chain allocates nothing.
 */
import { createRng } from '@arcade/core';
import type Phaser from 'phaser';
import { type Colour, ROWS } from '../../logic/types.ts';
import type { BoardRect } from '../layout.ts';
import { css, type Palette } from './palette.ts';
import { ParticlePool } from './particles.ts';
import { DISPLAY_FONT } from './pop-text.ts';
import { CLEARING_SQUARE_KEY, CLEARING_TRIANGLE_KEY } from './textures.ts';

/** What the effects need to know about where and how to draw. */
export interface FxOptions {
  palette: Palette;
  /** Skip all motion and show only the end state. */
  reducedMotion: boolean;
}

/** Answers whether a board row has nothing in it, for placing the callout over empty space. */
export type RowIsEmpty = (row: number) => boolean;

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
/** The callout's outer radius in cells at chain 2, growing per step up to `CALLOUT_MAX_CHAIN`. */
const CALLOUT_RADIUS = 1.7;
const CALLOUT_GROWTH = 0.18;
const CALLOUT_MAX_CHAIN = 6;
const CALLOUT_SPIKES = 12;
const CALLOUT_INNER = 0.74;
const CALLOUT_TILT = -0.14;
const CALLOUT_IN_MS = 220;
/** Callout lettering size and line spacing as shares of its radius. */
const CALLOUT_TEXT = 0.3;
const CALLOUT_LEADING = -0.06;
/** Mock units for the callout's outline and shadow, at a 36 px cell. */
const CALLOUT_LINE = 3 / 36;
const CALLOUT_SHADOW = 4 / 36;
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
  private readonly callout: Phaser.GameObjects.Container;
  private readonly burst: Phaser.GameObjects.Graphics;
  private readonly calloutText: Phaser.GameObjects.Text;
  private rect: BoardRect = { x: 0, y: 0, width: 0, height: 0, cell: 0 };
  private screenWidth = 0;
  private calloutChain = 0;
  /** The chain or line count the callout is sized for, and the text it shows. */
  private calloutSize = 0;
  private calloutLabel = '';
  private calloutAge = CALLOUT_IN_MS;
  /** The board rectangle the callout was placed for, so a relayout places it again. */
  private calloutRect: BoardRect | null = null;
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
    this.burst = scene.add.graphics();
    this.calloutText = scene.add.text(0, 0, '', calloutStyle(options.palette, 16)).setOrigin(0.5);
    this.callout = scene.add.container(0, 0, [this.burst, this.calloutText]).setVisible(false);
    this.layer.add(this.callout);
    this.screenWidth = scene.scale.width;
  }

  /** Moves the layer to a board's rectangle. */
  layout(rect: BoardRect): void {
    this.rect = rect;
    this.particles.setCell(rect.cell);
    this.screenWidth = this.layer.scene.scale.width;
    this.drawCallout();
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
    this.hideCallout();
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
    const pop = this.pops.find((candidate) => candidate.age >= POP_MS);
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
   * Shows the callout beside a cleared row, over the board's edge or empty board space: the chain
   * from step 2, and "double", "triple" or "mega" once the move has cleared `lines` of 2 or more.
   * It scales in when the chain is new and grows with the chain or the line count.
   */
  showCallout(chain: number, row: number, rowIsEmpty: RowIsEmpty, lines = 0): void {
    const label = calloutLabel(chain, lines);
    if (!label) {
      this.hideCallout();
      return;
    }
    // Placed once per label and layout: while squares settle the cleared row is gone, and the
    // callout should stay where the line was.
    if (label === this.calloutLabel && this.calloutRect === this.rect) return;
    if (chain !== this.calloutChain) {
      // A callout shown from state alone, as in a frozen capture, appears at full size.
      this.calloutAge = chain === this.announcedChain ? 0 : CALLOUT_IN_MS;
    }
    this.calloutChain = chain;
    this.calloutSize = Math.max(chain, lines);
    this.calloutLabel = label;
    this.calloutRect = this.rect;
    this.calloutText.setText(label);
    const radius = this.rect.cell * CALLOUT_RADIUS * calloutGrowth(this.calloutSize);
    const { x, y } = this.calloutSpot(row, radius, rowIsEmpty);
    this.callout.setPosition(x, y).setVisible(true);
  }

  /** Hides the callout. */
  hideCallout(): void {
    this.calloutChain = 0;
    this.calloutSize = 0;
    this.calloutLabel = '';
    this.calloutRect = null;
    this.callout.setVisible(false);
  }

  /** Advances every effect by real time and moves the layer with the board and its shake. */
  update(deltaMs: number): void {
    const dt = deltaMs / 1000;
    this.updatePops(deltaMs);
    this.particles.update(deltaMs);
    this.calloutAge += deltaMs;
    const grow = this.options.reducedMotion ? 1 : backOut(Math.min(1, this.calloutAge / CALLOUT_IN_MS));
    this.callout.setScale(grow * calloutGrowth(this.calloutSize));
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

  private updatePops(deltaMs: number): void {
    for (const pop of this.pops) {
      if (pop.age >= POP_MS) continue;
      pop.age += deltaMs;
      const t = Math.min(1, pop.age / POP_MS);
      pop.image.setScale(1 + POP_GROWTH * t).setAlpha(1 - t);
      if (t >= 1) pop.image.setVisible(false);
    }
  }

  /**
   * Where the callout's centre goes, in board pixels: just outside the board beside the row when
   * the screen has room on the left or right, otherwise over the nearest run of empty rows above
   * it, otherwise the top.
   */
  private calloutSpot(row: number, radius: number, rowIsEmpty: RowIsEmpty): { x: number; y: number } {
    const { rect } = this;
    const rowY = (row + 0.5) * rect.cell;
    const gap = rect.cell * 0.15;
    if (rect.x >= 2 * radius + gap) return { x: -radius - gap, y: rowY };
    if (this.screenWidth - (rect.x + rect.width) >= 2 * radius + gap) return { x: rect.width + radius + gap, y: rowY };
    const rowsNeeded = Math.ceil((2 * radius) / rect.cell);
    let run = 0;
    for (let r = Math.min(row, ROWS) - 1; r >= 0; r--) {
      run = rowIsEmpty(r) ? run + 1 : 0;
      if (run >= rowsNeeded) return { x: rect.width / 2, y: (r + rowsNeeded / 2) * rect.cell };
    }
    return { x: rect.width / 2, y: radius };
  }

  /**
   * Draws the chain 2 callout for the current cell size: the starburst and its lettering style.
   * Later chain steps only change the text and scale the whole callout up.
   */
  private drawCallout(): void {
    const { palette } = this.options;
    const radius = this.rect.cell * CALLOUT_RADIUS;
    const line = this.rect.cell * CALLOUT_LINE;
    const shadow = this.rect.cell * CALLOUT_SHADOW;
    this.burst.clear();
    this.burst.fillStyle(palette.ink);
    starPath(this.burst, radius, shadow);
    this.burst.fillPath();
    this.burst.fillStyle(palette.game.y).lineStyle(line, palette.ink);
    starPath(this.burst, radius, 0);
    this.burst.fillPath().strokePath();
    // The spacing setter would re-rasterise the text, so set it quietly before the one style update.
    this.calloutText.lineSpacing = radius * CALLOUT_LEADING;
    this.calloutText.setStyle(calloutStyle(palette, radius * CALLOUT_TEXT));
    this.callout.setRotation(CALLOUT_TILT);
  }
}

/** How much bigger the callout is drawn for a chain step (or line count) than for 2, capped at `CALLOUT_MAX_CHAIN`. */
function calloutGrowth(size: number): number {
  return 1 + CALLOUT_GROWTH * Math.max(0, Math.min(size, CALLOUT_MAX_CHAIN) - 2);
}

/** The combo word for a move's line count: "double", "triple", then "mega" from 4. */
const COMBO_WORDS = ['double', 'triple', 'mega'] as const;

/** The callout's text: "chain" and "x2" from chain step 2, then the combo word, or '' for neither. */
export function calloutLabel(chain: number, lines: number): string {
  const parts = chain >= 2 ? ['chain', `x${chain}`] : [];
  if (lines >= 2) parts.push(COMBO_WORDS[Math.min(lines, 4) - 2] as string);
  return parts.join('\n');
}

/** The callout's lettering, as in the mock: plain ink display face, centred, no outline or shadow. */
function calloutStyle(palette: Palette, sizePx: number): Phaser.Types.GameObjects.Text.TextStyle {
  return { fontFamily: DISPLAY_FONT, fontSize: `${Math.round(sizePx)}px`, color: css(palette.ink), align: 'center' };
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
