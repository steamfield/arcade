/** The flight lesson pairs each wing beat with its input and shows how to pop a puff cloud. */
import { Frame } from '../../art/keys.ts';
import type { Direction } from '../control-glyphs.ts';
import { easeOut, type PageBuilder, type PageKit, stroke } from './kit.ts';

const ARROWS_AT = { x: 56, centreY: 54 } as const;
/** Where the flyer crosses the page: its x from and to, and the y of its centre at zero lift. */
const FLIGHT = { fromX: 130, toX: 210, levelY: 51 } as const;
const CAPTION = { x: 168, top: 80 } as const;
/** The reduced-motion caption, in the open sky right of the still flyer. */
const STILL_CAPTION = { x: 210, top: 40 } as const;
const FLAP = 'TAP UP TO FLAP';
const GLIDE = 'HOLD UP TO GLIDE';
const DIVE = 'HOLD DOWN TO DIVE';
const ALL_MOVES = [FLAP, GLIDE, DIVE].join('\n');

/** One beat of the flight: how long it lasts, the arrow lit, the caption, and the lift (px up) it ends at. */
interface Beat {
  ticks: number;
  arrow: Direction;
  caption: string;
  liftTo: number;
}

/**
 * The flight loop: two flaps climb, a glide sinks slowly, a dive drops fast, and flaps climb back to
 * where it started. Between flaps the racer falls a little, as gravity always pulls. Up stays held
 * from the second flap into the glide, since a fresh press of Up always flaps.
 */
const BEATS: readonly Beat[] = [
  { ticks: 6, arrow: 'up', caption: FLAP, liftTo: 8 },
  { ticks: 18, arrow: 'right', caption: FLAP, liftTo: 4 },
  { ticks: 6, arrow: 'up', caption: FLAP, liftTo: 12 },
  { ticks: 80, arrow: 'up', caption: GLIDE, liftTo: 3 },
  { ticks: 36, arrow: 'down', caption: DIVE, liftTo: -12 },
  { ticks: 6, arrow: 'up', caption: FLAP, liftTo: -5 },
  { ticks: 16, arrow: 'right', caption: FLAP, liftTo: -7 },
  { ticks: 6, arrow: 'up', caption: FLAP, liftTo: 1 },
  { ticks: 26, arrow: 'right', caption: FLAP, liftTo: 0 },
];
const FLIGHT_PERIOD = BEATS.reduce((total, beat) => total + beat.ticks, 0);
/** Reduced motion holds the end of the first flap: Up lit and the racer risen. */
const STILL_FLIGHT_TICK = 5;

/** Where the flight is `t` ticks into its loop: the beat playing and the racer's lift in px. */
function flightAt(t: number): { beat: Beat; lift: number } {
  let start = 0;
  let from = 0;
  for (const beat of BEATS) {
    if (t < start + beat.ticks) return { beat, lift: from + ((beat.liftTo - from) * (t - start)) / beat.ticks };
    start += beat.ticks;
    from = beat.liftTo;
  }
  // FLIGHT_PERIOD is the sum of the beats, so only a `t` outside [0, FLIGHT_PERIOD) reaches here.
  throw new Error(`Flight page tick ${t} is past its ${FLIGHT_PERIOD}-tick loop`);
}

const BURST_AT = 42;
const POP_AT = BURST_AT + 4;
const PUFF_X = 220;
const BURST_Y = 107;

/** A horizontal burst through the same breakable tile as in a race. */
function addPuffBurst(kit: PageKit) {
  const pack = kit.skin.objects.itemIcons.jetFin;
  kit.sprite(115, BURST_Y, pack.texture, pack.frame, 2);
  const fire = kit.action('fire');
  fire.setPosition(146 - fire.width / 2, BURST_Y - 8);
  const puff = kit.sprite(PUFF_X, BURST_Y, kit.terrain.tileset, 'coral');
  const pop = kit.sprite(PUFF_X, BURST_Y, kit.skin.objects.enemies.marks, Frame.markPop, 2);
  const flyer = kit.sprite(184, BURST_Y, kit.racer, Frame.a, 2);
  const wake = kit.bar(0, BURST_Y, 10, 2, 0xf6f0dc);
  kit.words(168, 126, 'JET PACK POPS PUFFS', { tone: 'sun' });
  return (tick: number, still: boolean) => {
    const t = still ? BURST_AT + 2 : tick % 135;
    const since = t - BURST_AT;
    const active = since >= 0 && since < 18;
    const x = 184 + Math.round(40 * easeOut(since / 24));
    fire.setHighlighted(active);
    flyer.setFrame(stroke(tick, still)).setX(x);
    wake.setVisible(active && since >= 2).setX(x - 17);
    puff.setVisible(t < POP_AT);
    pop.setVisible(t >= POP_AT && t < POP_AT + 15);
  };
}

/** Shows flapping, gliding and diving above a Jet Pack demonstration. */
export const buildFlightMovePage: PageBuilder = (kit) => {
  const arrows = kit.move();
  arrows.setPosition(ARROWS_AT.x, ARROWS_AT.centreY - arrows.height / 2);
  const flyer = kit.sprite(FLIGHT.fromX, FLIGHT.levelY, kit.racer, Frame.a, 2);
  const caption = kit.words(CAPTION.x, CAPTION.top, FLAP);
  const stillCaption = kit.words(STILL_CAPTION.x, STILL_CAPTION.top, ALL_MOVES);

  const burst = addPuffBurst(kit);

  return (tick, reducedMotion) => {
    const t = reducedMotion ? STILL_FLIGHT_TICK : tick % FLIGHT_PERIOD;
    const { beat, lift } = flightAt(t);
    const x = FLIGHT.fromX + ((FLIGHT.toX - FLIGHT.fromX) * t) / FLIGHT_PERIOD;
    flyer.setPosition(Math.round(x), FLIGHT.levelY - Math.round(lift)).setFrame(stroke(tick, reducedMotion));
    arrows.setPressed(beat.arrow);
    caption.setText(beat.caption).setVisible(!reducedMotion);
    stillCaption.setVisible(reducedMotion);

    burst(tick, reducedMotion);
  };
};
