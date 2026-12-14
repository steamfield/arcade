/** Steering around a loop, with a fast current on the outward leg. */
import { Frame } from '../../art/keys.ts';
import type { Direction } from '../control-glyphs.ts';
import { type PageBuilder, stroke } from './kit.ts';

const LEFT = 126;
const RIGHT = 218;
const TOP = 45;
const BOTTOM = 90;

/** The same distance takes half the time with the current. */
const LEGS = [
  { direction: 'right', x: RIGHT, y: TOP, ticks: 40 },
  { direction: 'down', x: RIGHT, y: BOTTOM, ticks: 40 },
  { direction: 'left', x: LEFT, y: BOTTOM, ticks: 80 },
  { direction: 'up', x: LEFT, y: TOP, ticks: 40 },
] as const;
const PERIOD = LEGS.reduce((sum, leg) => sum + leg.ticks, 0);

function position(tick: number): { x: number; y: number; direction: Direction } {
  let x: number = LEFT;
  let y: number = TOP;
  let t = tick % PERIOD;
  for (const leg of LEGS) {
    if (t < leg.ticks)
      return {
        x: Math.round(x + ((leg.x - x) * t) / leg.ticks),
        y: Math.round(y + ((leg.y - y) * t) / leg.ticks),
        direction: leg.direction,
      };
    t -= leg.ticks;
    x = leg.x;
    y = leg.y;
  }
  throw new Error(`Invalid swim lesson tick ${tick}`);
}

/** Highlights each turn and carries the swimmer along the course's current arrows. */
export const buildMovePage: PageBuilder = (kit) => {
  const arrows = kit.move();
  arrows.setPosition(59, 54 - arrows.height / 2);
  const current = kit.terrain.flowing['current-right'];
  const lane = current && kit.tiles(110, TOP - 8, 124, 16, current.texture, Frame.a);
  const swimmer = kit.sprite(LEFT, TOP, kit.racer, Frame.a, 2);
  const bubbles = Array.from({ length: 3 }, () => kit.sprite(0, 0, kit.skin.objects.enemies.marks, Frame.markBubble));
  if (kit.character === 'gil') {
    kit.words(168, 112, 'GIL GETS MORE LIFT\nON STEEP CLIMBS', { tone: 'sun' });
  } else {
    kit.words(168, 111, 'STEER WITH ARROWS');
    kit.words(168, 124, 'RIDE FOR SPEED', { tone: 'sun' });
  }
  return (tick, still) => {
    const t = still ? 20 : tick;
    const at = position(t);
    lane?.setTilePosition(-Math.floor(t / 2), 0);
    arrows.setPressed(at.direction);
    swimmer
      .setPosition(at.x, at.y)
      .setFlipX(at.direction === 'left')
      .setFrame(stroke(t, still));
    bubbles.forEach((bubble, i) => {
      const behind = position(t + PERIOD - 10 - i * 6);
      bubble.setPosition(behind.x, behind.y - 2 * i).setAlpha(0.9 - i * 0.2);
    });
  };
};
