/**
 * The callout beside a board: an ink-shadowed yellow starburst reading "chain x2" from chain step 2
 * and naming a move's combo ("double", "triple", "mega") once it has cleared two or more lines. When
 * both apply the chain is the headline and the combo word sits under it in smaller type. Visual
 * state only, advanced by wall time; it reads nothing from logic.
 */
import type Phaser from 'phaser';
import { ROWS } from '../../logic/types.ts';
import type { BoardRect } from '../layout.ts';
import { css, type Palette } from './palette.ts';
import { DISPLAY_FONT } from './pop-text.ts';

/** Answers whether a board row has nothing in it, for placing the callout over empty space. */
export type RowIsEmpty = (row: number) => boolean;

/** What a callout reads: a headline and an optional smaller line under it. */
export interface CalloutLabel {
  main: string;
  sub: string;
}

/** The outer radius in cells at size 2, growing per step up to `MAX_SIZE`. */
const RADIUS = 1.7;
const GROWTH = 0.18;
const MAX_SIZE = 6;
const SPIKES = 12;
const INNER = 0.74;
const TILT = -0.14;
const IN_MS = 220;
/** Lettering size and line spacing as shares of the radius; the combo word under a chain is smaller. */
const TEXT = 0.3;
const SUB_TEXT = 0.2;
const LEADING = -0.06;
/** Mock units for the outline and shadow, at a 36 px cell. */
const LINE = 3 / 36;
const SHADOW = 4 / 36;
/** The combo word for a move's line count: "double", "triple", then "mega" from 4. */
const COMBO_WORDS = ['double', 'triple', 'mega'] as const;

/**
 * The callout's text: "chain" over "x2" from chain step 2 with the combo word as the smaller line,
 * or the combo word alone as the headline. Null when neither applies.
 */
export function calloutLabel(chain: number, lines: number): CalloutLabel | null {
  const word = lines >= 2 ? (COMBO_WORDS[Math.min(lines, 4) - 2] as string) : '';
  if (chain >= 2) return { main: `chain\nx${chain}`, sub: word };
  return word ? { main: word, sub: '' } : null;
}

/**
 * Which side of a board the callout goes, given the room it needs (`reach` pixels out from the
 * board's edge): the side away from the screen's centre first, so a right-hand board's callout
 * stays off the column between the boards, then the other side. Null when neither side has room.
 */
export function calloutSide(
  board: { x: number; width: number },
  screenWidth: number,
  reach: number,
): 'left' | 'right' | null {
  const roomLeft = board.x >= reach;
  const roomRight = screenWidth - (board.x + board.width) >= reach;
  const rightOfCentre = board.x + board.width / 2 > screenWidth / 2;
  if (rightOfCentre) return roomRight ? 'right' : roomLeft ? 'left' : null;
  return roomLeft ? 'left' : roomRight ? 'right' : null;
}

/** One board's callout. Positions are in board pixels inside the effects layer. */
export class Callout {
  private readonly palette: Palette;
  private readonly reducedMotion: boolean;
  private readonly container: Phaser.GameObjects.Container;
  private readonly burst: Phaser.GameObjects.Graphics;
  private readonly main: Phaser.GameObjects.Text;
  private readonly sub: Phaser.GameObjects.Text;
  private rect: BoardRect = { x: 0, y: 0, width: 0, height: 0, cell: 0 };
  private screenWidth = 0;
  private chain = 0;
  /** The chain or line count the callout is sized for, and the text it shows. */
  private size = 0;
  private shown = '';
  private age = IN_MS;
  /**
   * True once the callout has been hidden on a frame since the last reset. Live play hides it every
   * frame before a clear, while a frozen stage shows it from its first frame, so this tells them apart.
   */
  private hiddenSinceReset = false;
  /** The board rectangle the callout was placed for, so a relayout places it again. */
  private placedFor: BoardRect | null = null;

  constructor(scene: Phaser.Scene, layer: Phaser.GameObjects.Container, palette: Palette, reducedMotion: boolean) {
    this.palette = palette;
    this.reducedMotion = reducedMotion;
    this.burst = scene.add.graphics();
    this.main = scene.add.text(0, 0, '', textStyle(palette, 16)).setOrigin(0.5);
    this.sub = scene.add.text(0, 0, '', textStyle(palette, 12)).setOrigin(0.5);
    this.container = scene.add.container(0, 0, [this.burst, this.main, this.sub]).setVisible(false);
    layer.add(this.container);
  }

  /** Redraws the starburst and lettering for a board's cell size. */
  layout(rect: BoardRect, screenWidth: number): void {
    this.rect = rect;
    this.screenWidth = screenWidth;
    const radius = rect.cell * RADIUS;
    const line = rect.cell * LINE;
    this.burst.clear();
    this.burst.fillStyle(this.palette.ink);
    starPath(this.burst, radius, rect.cell * SHADOW);
    this.burst.fillPath();
    this.burst.fillStyle(this.palette.game.y).lineStyle(line, this.palette.ink);
    starPath(this.burst, radius, 0);
    this.burst.fillPath().strokePath();
    // The spacing setter would re-rasterise the text, so set it quietly before the one style update.
    this.main.lineSpacing = radius * LEADING;
    this.main.setStyle(textStyle(this.palette, radius * TEXT));
    this.sub.setStyle(textStyle(this.palette, radius * SUB_TEXT));
    this.container.setRotation(TILT);
    this.placeText();
  }

  /**
   * Shows the callout beside a cleared row, over the board's edge or empty board space. It scales
   * in when it appears after having been hidden (a live clear, combo words included) or when
   * `chain` is the step just announced, and appears at full size otherwise, as on a frozen stage.
   */
  show(chain: number, lines: number, row: number, rowIsEmpty: RowIsEmpty, announcedChain: number): void {
    const label = calloutLabel(chain, lines);
    if (!label) {
      this.hide();
      return;
    }
    const text = `${label.main}|${label.sub}`;
    // Placed once per label and layout: while squares settle the cleared row is gone, and the
    // callout should stay where the line was.
    if (text === this.shown && this.placedFor === this.rect) return;
    const appearing = this.shown === '';
    if (appearing && this.hiddenSinceReset) this.age = 0;
    else if (chain !== this.chain) this.age = chain === announcedChain ? 0 : IN_MS;
    this.chain = chain;
    this.size = Math.max(chain, lines);
    this.shown = text;
    this.placedFor = this.rect;
    this.main.setText(label.main);
    this.sub.setText(label.sub);
    this.placeText();
    const { x, y } = this.spot(row, this.rect.cell * RADIUS * growth(this.size), rowIsEmpty);
    this.container.setPosition(x, y).setVisible(true);
  }

  /** Hides the callout; the next one to appear scales in. */
  hide(): void {
    this.hiddenSinceReset = true;
    this.clear();
  }

  /** Hides the callout for a new playfield; until it has been hidden on a frame, one appears at full size. */
  reset(): void {
    this.hiddenSinceReset = false;
    this.clear();
  }

  private clear(): void {
    this.chain = 0;
    this.size = 0;
    this.shown = '';
    this.placedFor = null;
    this.container.setVisible(false);
  }

  /** Advances the scale-in by real time. */
  update(deltaMs: number): void {
    this.age += deltaMs;
    const grow = this.reducedMotion ? 1 : backOut(Math.min(1, this.age / IN_MS));
    this.container.setScale(grow * growth(this.size));
  }

  /** Centres the headline, nudged up to make room for the smaller line under it when there is one. */
  private placeText(): void {
    const hasSub = this.sub.text !== '';
    const shift = hasSub ? this.sub.height / 2 : 0;
    this.main.setPosition(0, -shift);
    this.sub.setPosition(0, this.main.height / 2 - shift + this.sub.height * 0.3).setVisible(hasSub);
  }

  /**
   * Where the callout's centre goes, in board pixels: just outside the board beside the row when
   * the screen has room on a side (see `calloutSide`), otherwise over the nearest run of empty rows
   * above it, otherwise the top.
   */
  private spot(row: number, radius: number, rowIsEmpty: RowIsEmpty): { x: number; y: number } {
    const { rect } = this;
    const rowY = (row + 0.5) * rect.cell;
    const gap = rect.cell * 0.15;
    const side = calloutSide(rect, this.screenWidth, 2 * radius + gap);
    if (side === 'left') return { x: -radius - gap, y: rowY };
    if (side === 'right') return { x: rect.width + radius + gap, y: rowY };
    const rowsNeeded = Math.ceil((2 * radius) / rect.cell);
    let run = 0;
    for (let r = Math.min(row, ROWS) - 1; r >= 0; r--) {
      run = rowIsEmpty(r) ? run + 1 : 0;
      if (run >= rowsNeeded) return { x: rect.width / 2, y: (r + rowsNeeded / 2) * rect.cell };
    }
    return { x: rect.width / 2, y: radius };
  }
}

/** How much bigger the callout is drawn than at size 2, capped at `MAX_SIZE`. */
function growth(size: number): number {
  return 1 + GROWTH * Math.max(0, Math.min(size, MAX_SIZE) - 2);
}

/** The callout's lettering, as in the mock: plain ink display face, centred, no outline or shadow. */
function textStyle(palette: Palette, sizePx: number): Phaser.Types.GameObjects.Text.TextStyle {
  return { fontFamily: DISPLAY_FONT, fontSize: `${Math.round(sizePx)}px`, color: css(palette.ink), align: 'center' };
}

/** Traces a starburst centred on the origin, shifted down and right by `offset`. */
function starPath(graphics: Phaser.GameObjects.Graphics, radius: number, offset: number): void {
  graphics.beginPath();
  for (let i = 0; i < SPIKES * 2; i++) {
    const r = i % 2 === 0 ? radius : radius * INNER;
    const angle = (i / (SPIKES * 2)) * Math.PI * 2;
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
