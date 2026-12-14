/**
 * The attack power-ups that live in the water, drawn from world state each frame: Homing Squids
 * in flight (turned to their heading, swimming), Riptide lanes (a green wash with arrowed streaks
 * scrolling along the lane, over whatever current is under it) and Mimic decoys (the owner's own sprite,
 * a little see-through and cool-tinted so a second look gives it away). What happens to a racer
 * (the squid wrapped round them, the pull lines) is in `powerup-view.ts`. Sprites come from pools
 * that grow only when more are in play than ever before. Under reduced motion squids hold one
 * frame, lane streaks stand still and decoys hold a steady see-through look.
 */
import type Phaser from 'phaser';
import { decoyOf, pickSquidTarget } from '../../logic/hazards/squid-target.ts';
import { selectedItem } from '../../logic/powerups/inventory.ts';
import { riptideLane } from '../../logic/powerups/riptides.ts';
import { centreOf } from '../../logic/racers.ts';
import type { Decoy, Riptide, Squid, World } from '../../logic/types.ts';
import { Frame } from '../art/keys.ts';
import { input } from '../input.ts';
import { localOf } from '../local-racer.ts';
import type { WorldSkin } from '../worlds/types.ts';
import { Layer } from './layers.ts';

/** Draws every squid, lane and decoy in `world`. */
interface AttackView {
  sync(world: World, tick: number): void;
}

const SQUID_FRAME_TICKS = 6;
/** A squid points to the nearest 22.5 degrees, so the pixels stay crisp. */
const SQUID_TURN_STEP = Math.PI / 8;
/** Px a lane's streaks travel along the flow each tick (the tile is 16 px wide, so one lap takes about 11 ticks). */
const LANE_FLOW_PX_PER_TICK = 1.5;
const LANE_TILE_PX = 16;
const LANE_WASH = 0x2cc47a;
const LANE_EDGE = 0xd8ffe8;
const LANE_WASH_ALPHA = 0.16;
const LANE_EDGE_ALPHA = 0.7;
/** A lane fades out over its last this-many ticks. */
const LANE_FADE_TICKS = 30;
const DECOY_TINT = 0xcfe8ff;
const DECOY_ALPHA = { low: 0.72, high: 0.9, steady: 0.8 } as const;
const DECOY_SHIMMER_TICKS = 48;
/** A decoy blinks for its last this-many ticks, every DECOY_BLINK_TICKS, or sits at this alpha when motion is reduced. */
const DECOY_EXPIRY_TICKS = 45;
const DECOY_BLINK_TICKS = 10;
const DECOY_EXPIRING_ALPHA = 0.4;
const DECOY_STROKE_TICKS = 14;

/** One lane's pieces: the wash, two edge lines and the scrolling streaks. */
interface LaneSprites {
  wash: Phaser.GameObjects.Rectangle;
  edges: [Phaser.GameObjects.Rectangle, Phaser.GameObjects.Rectangle];
  flow: Phaser.GameObjects.TileSprite;
}

/** Adds the views for the world's squids, riptides and decoys to `scene`, drawn with `skin`'s attack art and racers. */
export function createAttackView(scene: Phaser.Scene, skin: WorldSkin, reducedMotion: boolean): AttackView {
  const aim = scene.add.graphics().setDepth(Layer.racers - 0.1);
  const squids: Phaser.GameObjects.Image[] = [];
  const lanes: LaneSprites[] = [];
  const decoys: Phaser.GameObjects.Image[] = [];

  return {
    sync(world, tick) {
      previewAim(aim.clear(), world);
      syncPool(squids, world.squids.length, () =>
        scene.add.image(0, 0, skin.objects.attack.homer, Frame.a).setDepth(Layer.racers + 0.4),
      );
      world.squids.forEach((squid, index) => {
        showSquid(squids[index], squid, tick, reducedMotion);
      });

      syncLanes(scene, skin.objects.attack.riptideStreak, lanes, world.riptides.length);
      world.riptides.forEach((riptide, index) => {
        showLane(lanes[index], riptide, tick, reducedMotion);
      });

      syncPool(decoys, world.decoys.length, () =>
        scene.add.image(0, 0, skin.cast.racers.rudy, Frame.a).setDepth(Layer.racers - 0.1),
      );
      world.decoys.forEach((decoy, index) => {
        showDecoy(decoys[index], decoy, world, skin, tick, reducedMotion);
      });
    },
  };
}

/** Grows `pool` to `count` with `make`, then hides the sprites beyond it; `count` of them are left for the caller to place. */
function syncPool(pool: Phaser.GameObjects.Image[], count: number, make: () => Phaser.GameObjects.Image): void {
  while (pool.length < count) pool.push(make());
  for (let index = count; index < pool.length; index++) pool[index]?.setVisible(false);
}

function showSquid(
  sprite: Phaser.GameObjects.Image | undefined,
  squid: Squid,
  tick: number,
  reducedMotion: boolean,
): void {
  if (!sprite) return;
  const stroke = reducedMotion || Math.floor(tick / SQUID_FRAME_TICKS) % 2 === 0 ? Frame.a : Frame.b;
  sprite
    .setVisible(true)
    .setFrame(stroke)
    .setPosition(Math.round(squid.x), Math.round(squid.y))
    .setFlipX(squid.vx < 0)
    .setRotation(squidRotation(squid.vx, squid.vy));
}

/**
 * The rotation for a squid heading (vx, vy): the sprite points right, and a left-heading squid is
 * flipped (so it is never upside down) and turned the other way. A squid at rest points right.
 */
function squidRotation(vx: number, vy: number): number {
  if (vx === 0 && vy === 0) return 0;
  const angle = vx < 0 ? Math.atan2(-vy, -vx) : Math.atan2(vy, vx);
  return Math.round(angle / SQUID_TURN_STEP) * SQUID_TURN_STEP;
}

/** Makes sure there is one set of lane sprites per riptide in play. */
function syncLanes(scene: Phaser.Scene, streakTexture: string, lanes: LaneSprites[], count: number): void {
  while (lanes.length < count) {
    const rect = (alpha: number, colour: number) =>
      scene.add
        .rectangle(0, 0, 1, 1, colour, alpha)
        .setOrigin(0, 0)
        .setDepth(Layer.objects + 0.1);
    lanes.push({
      wash: rect(LANE_WASH_ALPHA, LANE_WASH),
      edges: [rect(LANE_EDGE_ALPHA, LANE_EDGE), rect(LANE_EDGE_ALPHA, LANE_EDGE)],
      flow: scene.add.tileSprite(0, 0, 1, 1, streakTexture, Frame.a).setDepth(Layer.objects + 0.2),
    });
  }
  for (let index = count; index < lanes.length; index++) hideLane(lanes[index]);
}

function hideLane(lane: LaneSprites | undefined): void {
  if (!lane) return;
  lane.wash.setVisible(false);
  for (const edge of lane.edges) edge.setVisible(false);
  lane.flow.setVisible(false);
}

/**
 * A lane's wash, edge lines (along the flow, on both long sides) and streak tiles. A lane is a
 * box with a flow along one axis; the streak tiles point right and are turned to that axis.
 */
function showLane(lane: LaneSprites | undefined, riptide: Riptide, tick: number, reducedMotion: boolean): void {
  if (!lane) return;
  const alpha = Math.min(1, riptide.ttl / LANE_FADE_TICKS);
  const alongX = Math.abs(riptide.dir.x) >= Math.abs(riptide.dir.y);
  const { x, y, w, h } = riptide;
  lane.wash.setVisible(true).setPosition(x, y).setSize(w, h).setFillStyle(LANE_WASH, LANE_WASH_ALPHA).setAlpha(alpha);
  const [first, second] = lane.edges;
  const edge = alongX ? { w, h: 1 } : { w: 1, h };
  first
    .setVisible(true)
    .setPosition(x, y)
    .setSize(edge.w, edge.h)
    .setAlpha(LANE_EDGE_ALPHA * alpha);
  second
    .setVisible(true)
    .setPosition(alongX ? x : x + w - 1, alongX ? y + h - 1 : y)
    .setSize(edge.w, edge.h)
    .setAlpha(LANE_EDGE_ALPHA * alpha);

  // The streaks point right in the sprite's own space, so a lane along y is the same sprite turned a quarter.
  // Its size is exactly the lane's box, so the pattern is clipped to the lane whatever its alignment.
  const length = alongX ? w : h;
  const breadth = alongX ? h : w;
  const scroll = reducedMotion ? 0 : (tick * LANE_FLOW_PX_PER_TICK) % LANE_TILE_PX;
  lane.flow
    .setVisible(true)
    .setSize(length, breadth)
    .setPosition(x + w / 2, y + h / 2)
    .setRotation(laneRotation(riptide))
    .setAlpha(alpha)
    .setTilePosition(-scroll, 0);
}

/** The tile rotation that points its streaks along the lane's flow: right, down, left or up. */
function laneRotation(riptide: Pick<Riptide, 'dir'>): number {
  const { x, y } = riptide.dir;
  if (Math.abs(x) >= Math.abs(y)) return x >= 0 ? 0 : Math.PI;
  return y >= 0 ? Math.PI / 2 : -Math.PI / 2;
}

/** The owner's sprite, see-through and cool-tinted, shimmering; it blinks as it is about to expire. */
function showDecoy(
  sprite: Phaser.GameObjects.Image | undefined,
  decoy: Decoy,
  world: World,
  skin: WorldSkin,
  tick: number,
  reducedMotion: boolean,
): void {
  if (!sprite) return;
  const owner = world.racers.find((racer) => racer.id === decoy.owner);
  if (!owner) return;
  sprite
    .setVisible(true)
    .setTexture(skin.cast.racers[owner.character], Math.floor(tick / DECOY_STROKE_TICKS) % 2 === 0 ? Frame.a : Frame.b)
    .setPosition(Math.round(decoy.x), Math.round(decoy.y))
    .setFlipX(decoy.vx === 0 ? sprite.flipX : decoy.vx < 0)
    .setTint(DECOY_TINT)
    .setAlpha(decoyAlpha(decoy.ttl, tick, reducedMotion));
}

/** A decoy's opacity: a slow shimmer, blinking over its last ticks; steady under reduced motion. */
function decoyAlpha(ttl: number, tick: number, reducedMotion: boolean): number {
  const expiring = ttl <= DECOY_EXPIRY_TICKS;
  if (reducedMotion) return expiring ? DECOY_EXPIRING_ALPHA : DECOY_ALPHA.steady;
  if (expiring && Math.floor(tick / DECOY_BLINK_TICKS) % 2 === 1) return DECOY_EXPIRING_ALPHA;
  const wave = (Math.sin((tick / DECOY_SHIMMER_TICKS) * Math.PI * 2) + 1) / 2;
  return DECOY_ALPHA.low + (DECOY_ALPHA.high - DECOY_ALPHA.low) * wave;
}

/** Telegraph a clipped lane or mark the current lock. A decoy gets the same brackets as a racer. */
function previewAim(graphics: Phaser.GameObjects.Graphics, world: World): void {
  const local = localOf(world);
  if (
    world.race.phase !== 'racing' ||
    local.finished ||
    local.useCooldown ||
    local.status.fallen ||
    local.status.stunned ||
    local.status.trapped
  )
    return;
  const kind = selectedItem(local)?.kind;
  if (kind === 'riptide') {
    const lane = riptideLane(world, local, input.vector('move'));
    if (!lane) return;
    const origin = centreOf(local);
    const { x, y } = lane.dir;
    const length = x ? lane.w : lane.h;
    graphics.fillStyle(LANE_EDGE, 0.85);
    for (let i = 14; i < length - 5; i += 8)
      graphics.fillRect(Math.round(origin.x + x * i) - 1, Math.round(origin.y + y * i) - 1, 2, 2);
    for (let i = -3; i <= 3; i++) {
      const reach = length - 2 - Math.abs(i);
      graphics.fillRect(Math.round(origin.x + x * reach + y * i), Math.round(origin.y + y * reach + x * i), 2, 2);
    }
  } else if (kind === 'homingSquid') {
    const lock = pickSquidTarget(world, local.id, centreOf(local), null);
    if (!lock) return;
    const racer = lock.kind === 'racer' ? world.racers.find((r) => r.id === lock.id) : null;
    const at = lock.kind === 'decoy' ? decoyOf(world, lock.owner) : racer && centreOf(racer);
    if (!at) return;
    graphics.fillStyle(0xffdf72, 1);
    for (const dx of [-1, 1])
      for (const dy of [-1, 1]) {
        const x = Math.round(at.x) + dx * 10,
          y = Math.round(at.y) + dy * 10;
        graphics.fillRect(x - (dx > 0 ? 3 : 0), y, 4, 1).fillRect(x, y - (dy > 0 ? 3 : 0), 1, 4);
      }
  }
}
