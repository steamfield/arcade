/**
 * Generated textures for board cells and their effects: squares (loose and as either half of a
 * joined pair), triangles, their hard shadows, the ghost, clearing stripes, the grey topped-out
 * cells, the striped shadow tile behind the board, confetti and dust. Each is drawn on a canvas at
 * the device-pixel cell size, with geometry taken from the mocks (a 36 px cell) and scaled.
 *
 * Every cell texture is a square canvas centred on its cell, so a cell image with origin 0.5 sits
 * at the cell's centre whatever padding the outline and shadow need.
 */
import type Phaser from 'phaser';
import type { Colour, Link } from '../../logic/types.ts';
import { paintMark } from './colour-mark.ts';
import { css, greyOf, type Palette } from './palette.ts';

/** Every link a square can have. */
export const LINKS: readonly Link[] = ['none', 'left', 'right', 'up', 'down'];
const COLOURS: readonly Colour[] = ['p', 'y', 'v'];
/** A cell's game colour (for its high-contrast mark) and the fill it is drawn in. */
type Face = { colour: Colour; fill: number };

/** The cell size the mocks are drawn at; mock coordinates below are in these units. */
const MOCK_CELL = 36;
const SQUARE_INSET = 4;
const CORNER = 2;
const OUTLINE = 2;
const TRIANGLE = { apexX: 18, apexY: 5.04, baseY: 30.24, halfBase: 14.04 };
const GHOST_FILL_ALPHA = 0.22;
const GHOST_DASH = 4;
/** High-contrast marks: sized from a square's 28 body and a triangle's width at its centroid (y 21.84). */
const MARK = { square: 28, triangle: 18, triangleY: 21.84, ghostAlpha: 0.6 };
/** Board shadow stripes: ink bands 5 wide every 12, at 45 degrees. */
const PANEL_STRIPE = { period: 12, band: 5 };
/** Clearing stripes: ink bands a third of the period, about four across a cell. */
const CLEAR_STRIPE_PERIOD = 6.75;
const CONFETTI = { square: 9, bar: { long: 14, short: 5 }, outline: 1.5 };
const DUST_RADIUS = 5;

/** Texture keys, looked up from tables so a per-frame caller never builds a string. */
const squareKeys = keyTable((colour, link) => `su-sq-${colour}-${link}`);
const greySquareKeys = keyTable((colour, link) => `su-sqg-${colour}-${link}`);
const squareShadowKeys = Object.fromEntries(LINKS.map((link) => [link, `su-sqs-${link}`])) as Record<Link, string>;
const triangleKeys = colourTable((colour) => `su-tri-${colour}`);
const greyTriangleKeys = colourTable((colour) => `su-trig-${colour}`);
const ghostKeys = colourTable((colour) => `su-ghost-${colour}`);
const confettiKeys = colourTable((colour): [string, string, string] => [
  `su-cf-sq-${colour}`,
  `su-cf-tri-${colour}`,
  `su-cf-bar-${colour}`,
]);

/** The striped ink tile behind the board's shadow panel. */
export const PANEL_STRIPE_KEY = 'su-panel-stripes';
/** The ink silhouette of a triangle, drawn as its hard shadow. */
export const TRIANGLE_SHADOW_KEY = 'su-tris';
/** A clearing square: black-and-white stripes in an ink outline. */
export const CLEARING_SQUARE_KEY = 'su-clr-sq';
/** A clearing triangle. */
export const CLEARING_TRIANGLE_KEY = 'su-clr-tri';
/** A small paper puff with an ink outline. */
export const DUST_KEY = 'su-dust';

/** The texture of a settled or falling square, in colour or greyed out. */
export function squareKey(colour: Colour, link: Link, grey: boolean): string {
  return (grey ? greySquareKeys : squareKeys)[colour][link];
}

/** The ink silhouette drawn as a square's hard shadow. */
export function squareShadowKey(link: Link): string {
  return squareShadowKeys[link];
}

/** The texture of a triangle, in colour or greyed out. */
export function triangleKey(colour: Colour, grey: boolean): string {
  return (grey ? greyTriangleKeys : triangleKeys)[colour];
}

/** The dashed landing outline for one half of the pair in play. */
export function ghostKey(colour: Colour): string {
  return ghostKeys[colour];
}

/** The confetti shapes in one colour. */
export function confettiKeysFor(colour: Colour): readonly string[] {
  return confettiKeys[colour];
}

/** What the textures were last drawn for, per texture manager. */
const drawnFor = new WeakMap<Phaser.Textures.TextureManager, { cell: number; palette: Palette }>();
const canvases = new WeakMap<Phaser.Textures.TextureManager, Map<string, Phaser.Textures.CanvasTexture>>();
/** Counts regenerations, so images can tell their texture's size changed under the same key. */
let generation = 0;

/**
 * How many times the textures have been drawn. When it changes, an image showing one of them must
 * set its texture again to pick up the new size.
 */
export function textureGeneration(): number {
  return generation;
}

/**
 * Makes sure the cell textures exist at this cell size and palette, regenerating them when either
 * changed since the last call.
 *
 * @throws {Error} When a texture key is already taken by a texture this module did not create.
 */
export function ensureCellTextures(scene: Phaser.Scene, cell: number, palette: Palette): void {
  const manager = scene.textures;
  const last = drawnFor.get(manager);
  if (last && last.cell === cell && last.palette === palette) return;
  const u = cell / MOCK_CELL;
  const side = cell + 2 * padding(u);
  for (const colour of COLOURS) {
    const fill = palette.game[colour];
    const face = { colour, fill };
    const grey = { colour, fill: greyOf(fill) };
    for (const link of LINKS) {
      paint(manager, squareKeys[colour][link], side, side, (ctx) => drawSquare(ctx, u, cell, link, face, palette));
      paint(manager, greySquareKeys[colour][link], side, side, (ctx) => drawSquare(ctx, u, cell, link, grey, palette));
    }
    paint(manager, triangleKeys[colour], side, side, (ctx) => drawTriangle(ctx, u, face, palette));
    paint(manager, greyTriangleKeys[colour], side, side, (ctx) => drawTriangle(ctx, u, grey, palette));
    paint(manager, ghostKeys[colour], side, side, (ctx) => drawGhost(ctx, u, cell, face, palette));
    paintConfetti(manager, u, colour, fill, palette);
  }
  for (const link of LINKS) {
    paint(manager, squareShadowKeys[link], side, side, (ctx) => drawSquareShadow(ctx, u, cell, link, palette));
  }
  paint(manager, TRIANGLE_SHADOW_KEY, side, side, (ctx) => drawTriangleShadow(ctx, u, cell, palette));
  paint(manager, CLEARING_SQUARE_KEY, side, side, (ctx) => drawClearing(ctx, u, cell, 'square', palette));
  paint(manager, CLEARING_TRIANGLE_KEY, side, side, (ctx) => drawClearing(ctx, u, cell, 'triangle', palette));
  const tile = Math.max(2, Math.round(PANEL_STRIPE.period * u * Math.SQRT2));
  paint(manager, PANEL_STRIPE_KEY, tile, tile, (ctx) => stripes(ctx, tile, PANEL_STRIPE.band * u, palette.ink));
  const dust = Math.ceil(2 * (DUST_RADIUS + CONFETTI.outline) * u) + 2;
  paint(manager, DUST_KEY, dust, dust, (ctx) => drawDust(ctx, u, dust, palette));
  drawnFor.set(manager, { cell, palette });
  generation++;
}

/** Room around the cell for the outline and the shadow, which are drawn as separate images. */
function padding(u: number): number {
  return Math.ceil(OUTLINE * u) + 1;
}

/** Draws on a canvas texture, creating it on first use and resizing and clearing it after. */
function paint(
  manager: Phaser.Textures.TextureManager,
  key: string,
  width: number,
  height: number,
  draw: (ctx: CanvasRenderingContext2D) => void,
): void {
  let owned = canvases.get(manager);
  if (!owned) {
    owned = new Map();
    canvases.set(manager, owned);
  }
  let texture = owned.get(key);
  if (!texture) {
    const created = manager.createCanvas(key, width, height);
    if (!created) throw new Error(`ensureCellTextures: texture key "${key}" is already in use by another texture`);
    texture = created;
    owned.set(key, texture);
  }
  texture.setSize(width, height);
  const ctx = texture.getContext();
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.clearRect(0, 0, width, height);
  ctx.save();
  draw(ctx);
  ctx.restore();
  texture.refresh();
}

/** Moves the origin to the cell's top-left inside its padded canvas. */
function toCell(ctx: CanvasRenderingContext2D, u: number): void {
  const pad = padding(u);
  ctx.translate(pad, pad);
}

/** A square's body: inset from its cell, but reaching the cell edge on the side of its partner. */
function squarePath(ctx: CanvasRenderingContext2D, u: number, cell: number, link: Link, grow: number): void {
  const inset = SQUARE_INSET * u;
  const left = (link === 'left' ? 0 : inset) - grow;
  const right = (link === 'right' ? cell : cell - inset) + grow;
  const top = (link === 'up' ? 0 : inset) - grow;
  const bottom = (link === 'down' ? cell : cell - inset) + grow;
  const r = CORNER * u + grow;
  const radii = [
    link === 'left' || link === 'up' ? 0 : r,
    link === 'right' || link === 'up' ? 0 : r,
    link === 'right' || link === 'down' ? 0 : r,
    link === 'left' || link === 'down' ? 0 : r,
  ];
  ctx.beginPath();
  ctx.roundRect(left, top, right - left, bottom - top, radii);
}

function trianglePath(ctx: CanvasRenderingContext2D, u: number): void {
  const { apexX, apexY, baseY, halfBase } = TRIANGLE;
  ctx.beginPath();
  ctx.moveTo(apexX * u, apexY * u);
  ctx.lineTo((apexX + halfBase) * u, baseY * u);
  ctx.lineTo((apexX - halfBase) * u, baseY * u);
  ctx.closePath();
}

function outline(ctx: CanvasRenderingContext2D, u: number, palette: Palette): void {
  ctx.lineWidth = OUTLINE * u;
  ctx.lineJoin = 'round';
  ctx.strokeStyle = css(palette.ink);
  ctx.stroke();
}

// The join line between two halves comes from both halves' outlines meeting on the cell edge, so
// each half strokes its full rectangle and the pair reads as one block with one line across it.
function drawSquare(
  ctx: CanvasRenderingContext2D,
  u: number,
  cell: number,
  link: Link,
  face: Face,
  palette: Palette,
): void {
  toCell(ctx, u);
  squarePath(ctx, u, cell, link, 0);
  ctx.fillStyle = css(face.fill);
  ctx.fill();
  outline(ctx, u, palette);
  paintMark(ctx, palette, face.colour, { x: cell / 2, y: cell / 2 }, MARK.square * u);
}

function drawSquareShadow(ctx: CanvasRenderingContext2D, u: number, cell: number, link: Link, palette: Palette): void {
  toCell(ctx, u);
  squarePath(ctx, u, cell, link, (OUTLINE * u) / 2);
  ctx.fillStyle = css(palette.ink);
  ctx.fill();
}

function drawTriangle(ctx: CanvasRenderingContext2D, u: number, face: Face, palette: Palette): void {
  toCell(ctx, u);
  trianglePath(ctx, u);
  ctx.fillStyle = css(face.fill);
  ctx.fill();
  outline(ctx, u, palette);
  paintMark(ctx, palette, face.colour, { x: TRIANGLE.apexX * u, y: MARK.triangleY * u }, MARK.triangle * u);
}

function drawTriangleShadow(ctx: CanvasRenderingContext2D, u: number, _cell: number, palette: Palette): void {
  toCell(ctx, u);
  trianglePath(ctx, u);
  ctx.fillStyle = css(palette.ink);
  ctx.fill();
  outline(ctx, u, palette);
}

function drawGhost(ctx: CanvasRenderingContext2D, u: number, cell: number, face: Face, palette: Palette): void {
  toCell(ctx, u);
  squarePath(ctx, u, cell, 'none', 0);
  ctx.globalAlpha = GHOST_FILL_ALPHA;
  ctx.fillStyle = css(face.fill);
  ctx.fill();
  ctx.globalAlpha = 1;
  ctx.setLineDash([GHOST_DASH * u, GHOST_DASH * u]);
  outline(ctx, u, palette);
  paintMark(ctx, palette, face.colour, { x: cell / 2, y: cell / 2 }, MARK.square * u, MARK.ghostAlpha);
}

function drawClearing(
  ctx: CanvasRenderingContext2D,
  u: number,
  cell: number,
  kind: 'square' | 'triangle',
  palette: Palette,
): void {
  const shape = () => (kind === 'square' ? squarePath(ctx, u, cell, 'none', 0) : trianglePath(ctx, u));
  toCell(ctx, u);
  shape();
  ctx.fillStyle = css(palette.paper);
  ctx.fill();
  ctx.save();
  ctx.clip();
  const period = CLEAR_STRIPE_PERIOD * u * Math.SQRT2;
  stripes(ctx, cell, period / Math.SQRT2 / 3, palette.ink, period);
  ctx.restore();
  // The stripes replaced the current path, so trace the shape again for its outline.
  shape();
  outline(ctx, u, palette);
}

/**
 * Ink bands rising to the right across a `size` square. With the default period equal to the size
 * the result tiles seamlessly, since each band leaves one edge where the next tile's band enters.
 */
function stripes(ctx: CanvasRenderingContext2D, size: number, band: number, ink: number, period = size): void {
  ctx.strokeStyle = css(ink);
  ctx.lineWidth = band;
  ctx.beginPath();
  for (let c = -period; c <= 2 * size + period; c += period) {
    ctx.moveTo(c + size, -size);
    ctx.lineTo(c - 2 * size, 2 * size);
  }
  ctx.stroke();
}

function paintConfetti(
  manager: Phaser.Textures.TextureManager,
  u: number,
  colour: Colour,
  fill: number,
  palette: Palette,
): void {
  const [squareKey, triangleKey, barKey] = confettiKeys[colour];
  const edge = CONFETTI.outline * u;
  const side = Math.ceil(CONFETTI.square * u + 2 * edge) + 2;
  const shape = (ctx: CanvasRenderingContext2D, path: () => void) => {
    path();
    ctx.fillStyle = css(fill);
    ctx.fill();
    ctx.lineWidth = edge;
    ctx.lineJoin = 'round';
    ctx.strokeStyle = css(palette.ink);
    ctx.stroke();
  };
  const inner = side / 2 - edge - 1;
  paint(manager, squareKey, side, side, (ctx) =>
    shape(ctx, () => {
      ctx.beginPath();
      ctx.rect(side / 2 - inner, side / 2 - inner, inner * 2, inner * 2);
    }),
  );
  paint(manager, triangleKey, side, side, (ctx) =>
    shape(ctx, () => {
      ctx.beginPath();
      ctx.moveTo(side / 2, side / 2 - inner);
      ctx.lineTo(side / 2 + inner, side / 2 + inner);
      ctx.lineTo(side / 2 - inner, side / 2 + inner);
      ctx.closePath();
    }),
  );
  const barW = Math.ceil(CONFETTI.bar.long * u + 2 * edge) + 2;
  const barH = Math.ceil(CONFETTI.bar.short * u + 2 * edge) + 2;
  paint(manager, barKey, barW, barH, (ctx) =>
    shape(ctx, () => {
      ctx.beginPath();
      ctx.roundRect(edge + 1, edge + 1, barW - 2 * edge - 2, barH - 2 * edge - 2, (barH - 2 * edge - 2) / 2);
    }),
  );
}

function drawDust(ctx: CanvasRenderingContext2D, u: number, size: number, palette: Palette): void {
  ctx.beginPath();
  ctx.arc(size / 2, size / 2, DUST_RADIUS * u, 0, Math.PI * 2);
  ctx.fillStyle = css(palette.paper);
  ctx.fill();
  ctx.lineWidth = CONFETTI.outline * u;
  ctx.strokeStyle = css(palette.ink);
  ctx.stroke();
}

function colourTable<T>(make: (colour: Colour) => T): Record<Colour, T> {
  return { p: make('p'), y: make('y'), v: make('v') };
}

function keyTable(make: (colour: Colour, link: Link) => string): Record<Colour, Record<Link, string>> {
  return colourTable(
    (colour) => Object.fromEntries(LINKS.map((link) => [link, make(colour, link)])) as Record<Link, string>,
  );
}
