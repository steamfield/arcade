/**
 * Drawing helpers for the 90s background kit: zigzags, squiggles, bolts, pills, dots, half rings,
 * triangles, striped and dotted fills, the sprinkle panel and the checker strip. Each helper clears
 * and redraws one Graphics in the mock's units (the design SVGs), centred on the Graphics origin so
 * the caller can place, rotate and scale it as a whole. Colours come from the palette passed in.
 */
import type Phaser from 'phaser';
import type { Layout } from '../layout.ts';
import type { Palette } from './palette.ts';

type Graphics = Phaser.GameObjects.Graphics;

/** The small decorative shapes scattered around the boards. */
export type SmallKind = 'bolt' | 'zigzag' | 'squiggle' | 'pill' | 'dot' | 'ring';

type Point = readonly [number, number];
type Points = readonly Point[];

const BOLT: Points = [
  [14, 0],
  [30, 0],
  [20, 16],
  [32, 16],
  [6, 44],
  [14, 22],
  [2, 22],
];
const BOLT_CENTRE = { x: 17, y: 22 };
const BOLT_SHADOW = 4;

const ZIGZAG: Points = [
  [0, 8],
  [8, 0],
  [16, 8],
  [24, 0],
  [32, 8],
];
const ZIGZAG_CENTRE = { x: 16, y: 4 };

const SQUIGGLE_CENTRE = { x: 32, y: 10 };
const PILL = { width: 26, height: 7 };
const RING_RADIUS = 30;
const RING_CENTRE = { x: 30, y: 15 };
/** Stroke width of the half ring's mint body; its ink outline is 4 wider. */
const RING_BODY = 14;

/** Where each small shape's centre sits in the mock's local coordinates (its SVG origin is the top left). */
export const SMALL_CENTRE: Record<SmallKind, { x: number; y: number }> = {
  bolt: BOLT_CENTRE,
  zigzag: ZIGZAG_CENTRE,
  squiggle: SQUIGGLE_CENTRE,
  pill: { x: PILL.width / 2, y: PILL.height / 2 },
  dot: { x: 0, y: 0 },
  ring: RING_CENTRE,
};

/** Distance from a small shape's centre to its farthest drawn pixel, in mock units. */
export const SMALL_REACH: Record<SmallKind, number> = {
  bolt: 28,
  zigzag: 20,
  squiggle: 36,
  pill: 17,
  dot: 12,
  ring: 40,
};

/** A hard shadow sits this share of a dot's radius down and right. */
const DOT_SHADOW = 1 / 3;
const DOT_BASE_RADIUS = 10;
const SQUIGGLE_STEPS = 6;
const ARC_STEPS = 24;

/** Redraws one small shape in `colour`, with an ink outline and hard shadow. */
export const drawSmall: Record<SmallKind, (g: Graphics, palette: Palette, colour: number) => void> = {
  bolt: drawBolt,
  zigzag: drawZigzag,
  squiggle: drawSquiggle,
  pill: drawPill,
  dot: drawDot,
  ring: drawHalfRing,
};

/** Adds a closed polygon to the current path. */
function polygonPath(g: Graphics, points: Points, dx = 0, dy = 0): void {
  g.beginPath();
  points.forEach(([x, y], index) => {
    if (index === 0) g.moveTo(x + dx, y + dy);
    else g.lineTo(x + dx, y + dy);
  });
  g.closePath();
}

/** Fills a closed polygon, optionally shifted. */
function fillPolygon(g: Graphics, points: Points, colour: number, dx = 0, dy = 0): void {
  g.fillStyle(colour);
  polygonPath(g, points, dx, dy);
  g.fillPath();
}

/** Strokes a polyline with round caps and joins, which Graphics lines lack. */
function strokeRounded(g: Graphics, points: Points, width: number, colour: number, dx = 0, dy = 0): void {
  g.lineStyle(width, colour).fillStyle(colour);
  let previous: Point | null = null;
  for (const [x, y] of points) {
    if (previous) g.lineBetween(previous[0] + dx, previous[1] + dy, x + dx, y + dy);
    g.fillCircle(x + dx, y + dy, width / 2);
    previous = [x, y];
  }
}

/** Samples a quadratic curve, leaving out the start point. */
function quadraticPoints(from: Point, control: Point, to: Point, steps: number): Point[] {
  const points: Point[] = [];
  for (let step = 1; step <= steps; step++) {
    const t = step / steps;
    const u = 1 - t;
    points.push([
      u * u * from[0] + 2 * u * t * control[0] + t * t * to[0],
      u * u * from[1] + 2 * u * t * control[1] + t * t * to[1],
    ]);
  }
  return points;
}

/** The squiggle's centre line: four alternating humps, each one quadratic curve. */
function squigglePoints(): Point[] {
  const points: Point[] = [[0, 10]];
  for (let hump = 0; hump < 4; hump++) {
    const x = hump * 16;
    const lift = hump % 2 === 0 ? -6 : 26;
    points.push(...quadraticPoints([x, 10], [x + 8, lift], [x + 16, 10], SQUIGGLE_STEPS));
  }
  return points;
}

function drawBolt(g: Graphics, palette: Palette, colour: number): void {
  g.clear().translateCanvas(-BOLT_CENTRE.x, -BOLT_CENTRE.y);
  fillPolygon(g, BOLT, palette.ink, BOLT_SHADOW, BOLT_SHADOW);
  fillPolygon(g, BOLT, colour);
  g.lineStyle(2, palette.ink);
  polygonPath(g, BOLT);
  g.strokePath();
}

function drawZigzag(g: Graphics, palette: Palette, colour: number): void {
  g.clear().translateCanvas(-ZIGZAG_CENTRE.x, -ZIGZAG_CENTRE.y);
  strokeRounded(g, ZIGZAG, 7, palette.ink, 2.5, 2.5);
  strokeRounded(g, ZIGZAG, 7, palette.ink);
  strokeRounded(g, ZIGZAG, 5, colour);
}

function drawSquiggle(g: Graphics, palette: Palette, colour: number): void {
  const centreLine = squigglePoints();
  g.clear().translateCanvas(-SQUIGGLE_CENTRE.x, -SQUIGGLE_CENTRE.y);
  strokeRounded(g, centreLine, 10, palette.ink, 3, 3);
  strokeRounded(g, centreLine, 10, palette.ink);
  strokeRounded(g, centreLine, 6, colour);
}

function drawPill(g: Graphics, palette: Palette, colour: number): void {
  const { width, height } = PILL;
  g.clear().translateCanvas(-width / 2, -height / 2);
  g.fillStyle(palette.ink).fillRoundedRect(2.5, 2.5, width, height, height / 2);
  g.fillRoundedRect(-0.75, -0.75, width + 1.5, height + 1.5, height / 2 + 0.75);
  g.fillStyle(colour).fillRoundedRect(0.75, 0.75, width - 1.5, height - 1.5, height / 2 - 0.75);
}

function drawDot(g: Graphics, palette: Palette, colour: number): void {
  const shadow = DOT_BASE_RADIUS * DOT_SHADOW;
  g.clear().fillStyle(palette.ink).fillCircle(shadow, shadow, DOT_BASE_RADIUS);
  g.fillCircle(0, 0, DOT_BASE_RADIUS + 0.75);
  g.fillStyle(colour).fillCircle(0, 0, DOT_BASE_RADIUS - 0.75);
}

function drawHalfRing(g: Graphics, palette: Palette, colour: number): void {
  const arc = (dx: number, dy: number, width: number, stroke: number): void => {
    g.lineStyle(width, stroke).beginPath();
    for (let step = 0; step <= ARC_STEPS; step++) {
      const angle = Math.PI + (Math.PI * step) / ARC_STEPS;
      const x = RING_RADIUS + Math.cos(angle) * RING_RADIUS + dx;
      const y = RING_RADIUS + Math.sin(angle) * RING_RADIUS + dy;
      if (step === 0) g.moveTo(x, y);
      else g.lineTo(x, y);
    }
    g.strokePath();
  };
  g.clear().translateCanvas(-RING_CENTRE.x, -RING_CENTRE.y);
  arc(4, 4, RING_BODY + 4, palette.ink);
  arc(0, 0, RING_BODY + 4, palette.ink);
  arc(0, 0, RING_BODY, colour);
}

/** A large triangle given by its three corners, with a hard shadow down and right. */
export function drawTriangle(g: Graphics, palette: Palette, colour: number, corners: Points, shadow: number): void {
  g.clear();
  fillPolygon(g, corners, palette.ink, shadow, shadow);
  fillPolygon(g, corners, colour);
}

/** A flat disc with a hard shadow down and right. */
export function drawDisc(g: Graphics, palette: Palette, colour: number, radius: number, shadow: number): void {
  g.clear().fillStyle(palette.ink).fillCircle(shadow, shadow, radius);
  g.fillStyle(colour).fillCircle(0, 0, radius);
}

/**
 * A disc of diagonal stripes (running up and to the right) with the ground showing between them.
 * Each stripe is the part of the disc between two parallel chords.
 */
export function drawStripedDisc(g: Graphics, colour: number, radius: number, period: number, width: number): void {
  g.clear().fillStyle(colour);
  for (let start = -radius; start < radius; start += period) {
    const near = Math.acos(Math.max(-1, Math.min(1, start / radius)));
    const far = Math.acos(Math.max(-1, Math.min(1, Math.min(start + width, radius) / radius)));
    g.beginPath();
    for (let step = 0; step <= ARC_STEPS / 4; step++)
      pushStripeEdge(g, radius, near + ((far - near) * step) / (ARC_STEPS / 4), step === 0);
    for (let step = ARC_STEPS / 4; step >= 0; step--)
      pushStripeEdge(g, radius, -(near + ((far - near) * step) / (ARC_STEPS / 4)), false);
    g.closePath().fillPath();
  }
}

/** Adds the circle point at `angle` from the stripes' normal (down and right) to the open path. */
function pushStripeEdge(g: Graphics, radius: number, angle: number, first: boolean): void {
  const normal = Math.PI / 4;
  const x = Math.cos(normal + angle) * radius;
  const y = Math.sin(normal + angle) * radius;
  if (first) g.moveTo(x, y);
  else g.lineTo(x, y);
}

/** A rectangle of offset yellow-on-ink dots, the "dotted" fill of the mocks. */
export function drawDotPatch(g: Graphics, palette: Palette, yellow: number, width: number, height: number): void {
  const tile = 12;
  g.clear().translateCanvas(-width / 2, -height / 2);
  for (let y = 0; y + tile <= height; y += tile) {
    for (let x = 0; x + tile <= width; x += tile) {
      g.fillStyle(palette.ink).fillCircle(x + 7, y + 7, 3.4);
      g.fillStyle(yellow).fillCircle(x + 5.5, y + 5.5, 3.4);
    }
  }
}

/** Short ink strokes of the sprinkle tile; each is a line or one quadratic curve. */
const SPRINKLES: readonly Points[] = [
  [
    [6, 10],
    [16, 15],
  ],
  [[34, 6], ...quadraticPoints([34, 6], [39, 12], [34, 18], 4)],
  [
    [46, 30],
    [37, 37],
  ],
  [[10, 34], ...quadraticPoints([10, 34], [17, 30], [22, 36], 4)],
  [
    [26, 46],
    [36, 50],
  ],
  [
    [48, 50],
    [50, 41],
  ],
];
const SPRINKLE_TILE = 56;
const SPRINKLE_WIDTH = 3.5;

/** A paper card with a hard shadow, ink border and sprinkle strokes, `width` by `height` mock units. */
export function drawSprinklePanel(g: Graphics, palette: Palette, width: number, height: number): void {
  const shadow = 8;
  g.clear().translateCanvas(-width / 2, -height / 2);
  g.fillStyle(palette.ink).fillRect(shadow, shadow, width, height);
  g.fillStyle(palette.paper).fillRect(0, 0, width, height);
  for (let ty = 0; ty < height; ty += SPRINKLE_TILE) {
    for (let tx = 0; tx < width; tx += SPRINKLE_TILE) drawSprinkleTile(g, palette, tx, ty, width, height);
  }
  g.lineStyle(3, palette.ink).strokeRect(0, 0, width, height);
}

/**
 * Paints the sprinkle card once, at `scale`, onto a new canvas texture under `key`, so it can be
 * shown as an image instead of a Graphics rebuilt every frame. `originX` and `originY` put the
 * image's origin at the card's centre, which is where `drawSprinklePanel` puts the Graphics origin.
 */
export function bakeSprinklePanel(
  scene: Phaser.Scene,
  key: string,
  palette: Palette,
  width: number,
  height: number,
  scale: number,
): { texture: Phaser.Textures.CanvasTexture; originX: number; originY: number } {
  // The border's outer half reaches 1.5 past the card; the shadow 8 past its bottom right; 2 pixels spare.
  const before = 1.5 * scale + 2;
  const textureWidth = Math.ceil(before + (width + 8) * scale + 2);
  const textureHeight = Math.ceil(before + (height + 8) * scale + 2);
  const texture = scene.textures.createCanvas(key, textureWidth, textureHeight);
  if (!texture) throw new Error(`bakeSprinklePanel: the texture manager refused ${key}`);
  const centreX = before + (width / 2) * scale;
  const centreY = before + (height / 2) * scale;
  const brush = scene.make.graphics({}, false).setPosition(centreX, centreY).setScale(scale);
  drawSprinklePanel(brush, palette, width, height);
  brush.generateTexture(texture.getCanvas(), textureWidth, textureHeight);
  brush.destroy();
  texture.refresh();
  return { texture, originX: centreX / textureWidth, originY: centreY / textureHeight };
}

/** Draws one tile's strokes, skipping any stroke that would leave the card. */
function drawSprinkleTile(g: Graphics, palette: Palette, tx: number, ty: number, width: number, height: number): void {
  for (const stroke of SPRINKLES) {
    const inside = stroke.every(([x, y]) => tx + x < width && ty + y < height);
    if (inside) strokeRounded(g, stroke, SPRINKLE_WIDTH, palette.ink, tx, ty);
  }
}

/** The checker strip along the bottom edge: `rows` rows of ink and paper squares of `square` pixels. */
export function drawCheckerStrip(
  g: Graphics,
  palette: Palette,
  y: number,
  width: number,
  square: number,
  rows: number,
): void {
  g.clear()
    .fillStyle(palette.paper)
    .fillRect(0, y, width, square * rows)
    .fillStyle(palette.ink);
  for (let row = 0; row < rows; row++) {
    for (let col = row % 2; col * square < width; col += 2) g.fillRect(col * square, y + row * square, square, square);
  }
}

/** True when the layout is a lone landscape board with the HUD in a panel beside it. */
export function hasHudPanel(layout: Layout): boolean {
  return !layout.portrait && layout.boards.length === 1;
}

/**
 * Adds a paper card to `g` (which the caller clears): an ink hard shadow, the paper face and an ink
 * border, turned `degrees` about the card's centre. Cards and key caps share it.
 */
export function drawCard(
  g: Graphics,
  palette: Palette,
  rect: { x: number; y: number; width: number; height: number },
  degrees: number,
  shadow: number,
  border: number,
): void {
  const centreX = rect.x + rect.width / 2;
  const centreY = rect.y + rect.height / 2;
  const turn = (degrees * Math.PI) / 180;
  const halfWidth = rect.width / 2;
  const halfHeight = rect.height / 2;
  const corners: Points = [
    [-halfWidth, -halfHeight],
    [halfWidth, -halfHeight],
    [halfWidth, halfHeight],
    [-halfWidth, halfHeight],
  ];
  const turned = (shift: number): Points =>
    corners.map(([x, y]) => [
      centreX + shift + x * Math.cos(turn) - y * Math.sin(turn),
      centreY + shift + x * Math.sin(turn) + y * Math.cos(turn),
    ]);
  fillPolygon(g, turned(shadow), palette.ink);
  fillPolygon(g, turned(0), palette.paper);
  g.lineStyle(border, palette.ink);
  polygonPath(g, turned(0));
  g.strokePath();
}
