/** The gold frame picks the item. Fire spends one charge, then swap moves the frame. */
import { CHARGES } from '../../../logic/powerups/charges.ts';
import { Frame } from '../../art/keys.ts';
import { IconFrame } from '../../art/ui/keys.ts';
import { UiColour } from '../../art/ui/palette.ts';
import { easeOut, type PageBuilder, type PageKit, stroke } from './kit.ts';

const HELD = ['jetFin', 'puffer', 'inkSac'] as const;
const Y = 52;
const RACER_X = 211;
const SHOT_TICKS = 145;
const FIRE_AT = 36;
const SWAP_AT = 108;
const PRESS_TICKS = 16;
const BURST_TICKS = 24;

function slotX(index: number): number {
  return 64 + 28 * index;
}

function addInventory(kit: PageKit) {
  kit.well(47, Y - 15, 90, 30);
  const digits = HELD.map((kind, i) => {
    const { texture, frame } = kit.skin.objects.itemIcons[kind];
    kit.sprite(slotX(i), Y, texture, frame, 2);
    return kit.words(slotX(i) + 12, Y + 1, '', { align: 'right' });
  });
  const frame = kit.bar(0, Y, 24, 24, UiColour.sun).setFillStyle().setStrokeStyle(2, UiColour.sun);
  const item = kit.words(168, 78, '', { tone: 'sun', size: 'display' });
  const speed = kit.words(168, 95, 'FIRE FOR SPEED');
  return (selected: number, spent: number) => {
    frame.setX(slotX(selected));
    digits.forEach((digit, i) => {
      digit.setText(String(CHARGES[HELD[i] ?? 'jetFin'] - Number(i < spent)));
    });
    const kind = HELD[selected] ?? 'jetFin';
    item.setText(kit.world.items[kind].toUpperCase());
    speed.setVisible(kind === 'jetFin');
  };
}

function addShot(kit: PageKit) {
  const fire = kit.action('fire');
  fire.setPosition(165 - fire.width / 2, Y - 8);
  const flash = kit.icon(RACER_X, Y, IconFrame.fire, 4);
  const wake = [-5, 0, 5].map((dy) => kit.bar(0, Y + dy, dy === 0 ? 16 : 10, 1, UiColour.foam));
  const racer = kit.sprite(RACER_X, Y, kit.racer, Frame.a, 2);
  const effect = kit.sprite(RACER_X, Y - 20, kit.skin.objects.itemTextures.puffer, Frame.a);
  return (index: number, since: number, frame: string) => {
    const kind = HELD[index] ?? 'jetFin';
    const firing = since >= 0 && since < PRESS_TICKS;
    const burst = kind === 'jetFin' && since > 2 && since < BURST_TICKS;
    const x = RACER_X + (kind === 'jetFin' ? Math.round(44 * easeOut(since / BURST_TICKS)) : 0);
    fire.setHighlighted(firing);
    flash.setX(x).setVisible(firing);
    racer.setX(x).setFrame(frame);
    for (const line of wake) line.setVisible(burst).setX(x - 25);
    effect
      .setTexture(kit.skin.objects.itemTextures[kind], Frame.a)
      .setVisible(kind !== 'jetFin' && since >= 0 && since < 50);
  };
}

/** Demonstrates a burst, then fires the other slots in order without spending the fins again. */
export const buildFirePage: PageBuilder = (kit) => {
  const inventory = addInventory(kit);
  const shot = addShot(kit);
  const swap = kit.action('next');
  swap.setPosition(136, 112);
  kit.words(160, 116, 'SWAP', { tone: 'sun', align: 'left' });
  return (tick, still) => {
    const index = still ? 0 : Math.floor(tick / SHOT_TICKS) % HELD.length;
    const t = still ? FIRE_AT + 12 : tick % SHOT_TICKS;
    const selected = t < SWAP_AT ? index : (index + 1) % HELD.length;
    inventory(selected, index + Number(t >= FIRE_AT));
    shot(index, t - FIRE_AT, stroke(tick, still));
    swap.setHighlighted(t >= SWAP_AT && t < SWAP_AT + PRESS_TICKS);
  };
};
