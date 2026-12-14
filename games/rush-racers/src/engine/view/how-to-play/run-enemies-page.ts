/** On foot a racer can bounce off a beetle or burst straight into it with Rocket Boots. */
import { Frame } from '../../art/keys.ts';
import { easeOut, type PageBuilder, type PageKit, stroke } from './kit.ts';
import { addFloor, FLOOR_Y, type Jump, liftAt, racerCentreY } from './run-kit.ts';

const RACER_X = { start: 140, landing: 190 } as const;
/** The beetle starts out on the right and stops where the racer lands. */
const BEETLE_START_X = 222;
const BURST_TICKS = 16;
const BONK_GAP = 22;
const BEETLE_HALF_HEIGHT = 8;
const JUMP: Jump = { startTick: 64, holdTicks: 14, airTicks: 36, peakPx: 30 };
// Make contact when the runner's feet reach the shell, before it reaches the ground.
const CONTACT_AT = JUMP.startTick + JUMP.airTicks - 6;
const BOUNCE: Jump = { startTick: CONTACT_AT - 6, holdTicks: 0, airTicks: 32, peakPx: 27 };
const POP_TICKS = 14;
const ACORN = { risePx: 16, ticks: 40 } as const;
const PERIOD = 180;
const CAPTION_X = 168;

/** How far through its jump the racer is, 0 before it starts and 1 at contact. */
function jumpProgress(tick: number): number {
  return Math.min(1, Math.max(0, (tick - JUMP.startTick) / (CONTACT_AT - JUMP.startTick)));
}

function addRunner(kit: PageKit) {
  const wake = kit.bar(0, racerCentreY(0), 11, 2, 0xf6f0dc);
  const racer = kit.sprite(RACER_X.start, racerCentreY(0), kit.racer, Frame.a, 2);
  const boots = kit.skin.objects.itemIcons.jetFin;
  const icon = kit.sprite(60, 55, boots.texture, boots.frame, 2);
  const fire = kit.action('fire');
  fire.setPosition(92 - fire.width / 2, 47);
  return (t: number, burst: boolean, reducedMotion: boolean) => {
    icon.setVisible(burst || reducedMotion);
    const charging = burst && t >= CONTACT_AT - BURST_TICKS && t < CONTACT_AT;
    fire.setVisible(burst || reducedMotion).setHighlighted(charging);
    const progress = burst ? easeOut((t - CONTACT_AT + BURST_TICKS) / BURST_TICKS) : jumpProgress(t);
    const racerX = RACER_X.start + (RACER_X.landing - RACER_X.start) * progress;
    wake.setVisible(charging).setX(Math.round(racerX) - 23);
    const lift = liftAt(t < CONTACT_AT ? JUMP : BOUNCE, t);
    racer.setPosition(Math.round(racerX), racerCentreY(burst ? 0 : lift)).setFrame(stroke(t, reducedMotion));
  };
}

/** Alternate a stomp with an item bonk at the same spot on the course. */
export const buildRunEnemiesPage: PageBuilder = (kit) => {
  const { objects } = kit.skin;
  addFloor(kit);
  const beetleY = FLOOR_Y - BEETLE_HALF_HEIGHT;
  const beetle = kit.sprite(BEETLE_START_X, beetleY, objects.enemies.bodies.crab, Frame.a, 2);
  const ring = kit.sprite(RACER_X.landing, beetleY, objects.enemies.marks, Frame.markPop, 2);
  const acorn = kit.sprite(RACER_X.landing, beetleY, objects.pickups.pearl, Frame.a, 2);
  const runner = addRunner(kit);
  kit.words(CAPTION_X, FLOOR_Y + 10, objects.text.enemyCaptions.crab);
  kit.words(CAPTION_X, FLOOR_Y + 22, 'LAND ON ITS BACK', { tone: 'sun' });
  kit.words(CAPTION_X, FLOOR_Y + 34, 'ROCKET BOOTS BONK');

  return (tick, reducedMotion) => {
    // Reduced motion holds the stomp: the racer about to land, the boots beside it.
    const burst = !reducedMotion && tick % (2 * PERIOD) >= PERIOD;
    const t = reducedMotion ? CONTACT_AT - 4 : tick % PERIOD;
    runner(t, burst, reducedMotion);
    const bonked = t >= CONTACT_AT;
    const since = t - CONTACT_AT;
    const contactX = RACER_X.landing + (burst ? BONK_GAP : 0);
    const beetleX = BEETLE_START_X + (contactX - BEETLE_START_X) * easeOut(t / CONTACT_AT);
    beetle.setVisible(!bonked).setX(Math.round(beetleX)).setFrame(stroke(tick, reducedMotion));
    ring.setX(contactX).setVisible(bonked && since < POP_TICKS);
    acorn
      .setX(contactX)
      .setVisible(bonked && since < ACORN.ticks)
      .setY(Math.round(beetleY - ACORN.risePx * easeOut(since / ACORN.ticks)));
  };
};
