/** The burst lesson shows the tell, the number of hits and the reward for each enemy. */

import { CRAB, EEL, SHARK } from '../../../logic/hazards/enemies/tuning.ts';
import type { EnemyKind } from '../../../logic/types.ts';
import { Frame } from '../../art/keys.ts';
import { UiColour } from '../../art/ui/palette.ts';
import { easeOut, type PageBuilder, type PageKit, stroke } from './kit.ts';

const Y = 51;
const START_X = 129;
const TARGET_X = 202;
const FIRST = 54;
const SECOND = 111;
const CONTACT = 12;
const PERIOD = 175;
const ENEMIES = ['crab', 'shark', 'eel'] as const;

function addBurst(kit: PageKit) {
  const { texture, frame } = kit.skin.objects.itemIcons.jetFin;
  kit.sprite(47, Y, texture, frame, 2);
  const fire = kit.action('fire');
  fire.setPosition(88 - fire.width / 2, Y - 8);
  const wake = [-5, 0, 5].map((dy) => kit.bar(0, Y + dy, dy === 0 ? 16 : 10, 1, UiColour.foam));
  const racer = kit.sprite(START_X, Y, kit.racer, Frame.a, 2);
  return (since: number, strokeFrame: string) => {
    const push = easeOut(since / CONTACT) - easeOut((since - CONTACT) / 36);
    const x = START_X + Math.round(53 * push);
    const active = since >= 0 && since < CONTACT + 4;
    fire.setHighlighted(active);
    for (const line of wake) line.setVisible(active && since > 1).setX(x - 24);
    racer.setX(x).setFrame(strokeFrame);
  };
}

function addShark(kit: PageKit) {
  const { bodies, marks } = kit.skin.objects.enemies;
  const shark = kit.sprite(0, Y, bodies.shark, Frame.a, 2).setFlipX(true);
  const alert = kit.sprite(235, Y - 20, marks, Frame.markAlert, 2);
  const dizzy = kit.sprite(TARGET_X + 10, Y - 20, marks, Frame.markStar, 2);
  return (shown: boolean, t: number, frame: string) => {
    const charged = easeOut((t - 32) / 22);
    const dazed = t >= FIRST + CONTACT && t < SECOND;
    shark
      .setVisible(shown)
      .setX(TARGET_X + Math.round(33 * (1 - charged)))
      .setFrame(dazed ? Frame.enemyStagger : t >= 12 ? Frame.enemyBite : frame);
    alert.setVisible(shown && t >= 12 && t < 32);
    dizzy.setVisible(shown && dazed);
  };
}

function addEel(kit: PageKit) {
  const { bodies, marks, eelBody } = kit.skin.objects.enemies;
  const holeX = TARGET_X + 48;
  const hole = kit.sprite(holeX, Y, marks, Frame.markHole, 2);
  const body = [1, 2].map(() => kit.sprite(holeX, Y, eelBody, Frame.a, 2).setFlipX(true));
  const head = kit.sprite(holeX, Y, bodies.eel, Frame.a, 2).setFlipX(true);
  return (shown: boolean, t: number, frame: string) => {
    hole.setVisible(shown).setFrame(t >= 12 && t < 35 ? Frame.markEyes : Frame.markHole);
    const reach = Math.round(48 * easeOut((t - 35) / 16));
    const x = holeX - reach;
    const out = shown && reach > 0 && t < FIRST + CONTACT;
    head.setVisible(out).setX(x).setFrame(frame);
    body.forEach((segment, i) => {
      const segmentX = x + 16 * (i + 1);
      segment.setVisible(out && segmentX < holeX).setX(segmentX);
    });
  };
}

function addEnemies(kit: PageKit) {
  const { enemies, pickups } = kit.skin.objects;
  const crab = kit.sprite(TARGET_X, Y, enemies.bodies.crab, Frame.a, 2);
  const shark = addShark(kit);
  const eel = addEel(kit);
  const pop = kit.sprite(TARGET_X, Y, enemies.marks, Frame.markPop, 2);
  const prize = kit.sprite(TARGET_X, Y, pickups.pearl, Frame.a, 2);
  return (kind: EnemyKind, t: number, frame: string) => {
    const age = t - (kind === 'shark' ? SECOND : FIRST) - CONTACT;
    crab
      .setVisible(kind === 'crab' && age < 0)
      .setX(TARGET_X + Math.round(22 * (1 - easeOut(t / FIRST))))
      .setFrame(frame);
    shark(kind === 'shark' && age < 0, t, frame);
    eel(kind === 'eel', t, frame);
    pop.setVisible(age >= 0 && age < 16);
    prize.setVisible(age >= 0).setY(Y - Math.round(16 * easeOut(age / 34)));
  };
}

/** Keeps all three enemy tips visible while the matching encounter plays above them. */
export const buildEnemiesPage: PageBuilder = (kit) => {
  const burst = addBurst(kit);
  const encounter = addEnemies(kit);
  kit.words(168, 76, `FIRE ${kit.world.items.jetFin.toUpperCase()}`, { tone: 'sun' });
  const counts = { crab: CRAB.hp, shark: SHARK.hp, eel: EEL.hp };
  const rows = ENEMIES.map((kind, i) => {
    const y = 94 + 14 * i;
    const caption = kit.skin.objects.text.enemyCaptions[kind];
    kit.words(130, y, caption, { align: 'left' });
    kit.words(223, y, `X${counts[kind]}`, { align: 'right', tone: 'sun' });
    return kit.sprite(114, y + 3, kit.skin.objects.enemies.bodies[kind], Frame.a);
  });
  return (tick, still) => {
    const t = still ? FIRST + CONTACT + 1 : tick % PERIOD;
    const kind = still ? 'shark' : (ENEMIES[Math.floor(tick / PERIOD) % ENEMIES.length] ?? 'crab');
    const frame = stroke(tick, still);
    const since = t - (kind === 'shark' && t >= SECOND ? SECOND : FIRST);
    burst(since, frame);
    encounter(kind, t, frame);
    rows.forEach((row, i) => {
      row.setAlpha(still || ENEMIES[i] === kind ? 1 : 0.5);
    });
  };
};
