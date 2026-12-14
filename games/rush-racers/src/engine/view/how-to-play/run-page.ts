/** The running lesson contrasts a short tap with a held jump. */
import { Frame } from '../../art/keys.ts';
import type { Direction } from '../control-glyphs.ts';
import { type PageBuilder, stroke } from './kit.ts';
import { addFloor, FLOOR_Y, type Jump, liftAt, racerCentreY } from './run-kit.ts';

const CAPTION_X = 168;
const ARROWS_AT = { x: 56, centreY: 54 } as const;
/** A quick tap makes the short hop; holding Up longer makes the tall jump. */
const HOP: Jump = { startTick: 50, holdTicks: 6, airTicks: 24, peakPx: 12 };
const TALL_JUMP: Jump = { startTick: 130, holdTicks: 20, airTicks: 40, peakPx: 28 };
const RUN = { period: 240, fromX: 130, toX: 210 } as const;

/** Whether Up is held at `tick` for `jump`. */
function holdsUp(jump: Jump, tick: number): boolean {
  return tick >= jump.startTick && tick < jump.startTick + jump.holdTicks;
}

/** The arrow lit `tick` ticks into the run loop: Up while it is held, else right. */
function arrowAt(tick: number): Direction {
  return holdsUp(HOP, tick) || holdsUp(TALL_JUMP, tick) ? 'up' : 'right';
}

/** Builds the run move page: running, a tap and a hold of Up. */
export const buildRunMovePage: PageBuilder = (kit) => {
  const arrows = kit.move();
  arrows.setPosition(ARROWS_AT.x, ARROWS_AT.centreY - arrows.height / 2);
  addFloor(kit);
  const runner = kit.sprite(RUN.fromX, racerCentreY(0), kit.racer, Frame.a, 2);
  kit.words(CAPTION_X, FLOOR_Y + 11, 'TAP UP TO HOP');
  kit.words(CAPTION_X, FLOOR_Y + 24, 'HOLD TO JUMP HIGH', { tone: 'sun' });

  return (tick, reducedMotion) => {
    // Reduced motion holds one still picture: the tall jump at its peak, Up held.
    const t = reducedMotion ? TALL_JUMP.startTick + TALL_JUMP.airTicks / 2 : tick % RUN.period;
    const x = RUN.fromX + ((RUN.toX - RUN.fromX) * t) / RUN.period;
    const lift = liftAt(HOP, t) + liftAt(TALL_JUMP, t);
    runner.setPosition(Math.round(x), racerCentreY(lift)).setFrame(stroke(tick, reducedMotion));
    arrows.setPressed(reducedMotion ? 'up' : arrowAt(t));
  };
};
