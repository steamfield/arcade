/** A tap on cue breaks a lock. Later beats show how to shorten a latch or a pull. */
import { Frame } from '../../art/keys.ts';
import { IconFrame } from '../../art/ui/keys.ts';
import { UiColour } from '../../art/ui/palette.ts';
import { easeOut, type PageBuilder, type PageKit, stroke } from './kit.ts';

const RACER_X = 195;
const Y = 57;
const BEAT = 135;
const LATCH_AT = 32;
const READY = 55;
const PRESS = READY + 12;
const RELEASE = PRESS + 12;
const FREE_AT = PRESS + 25;
const WAIT = 'WAIT FOR THE CUE';
const DODGE = 'TAP TO DODGE';
const SHAKE = 'SHAKE LOOSE';

/** The marker closes on the racer. Only the small gold outline invites a tap. */
function addCue(kit: PageKit) {
  const outline = kit.bar(RACER_X, Y, 40, 32, UiColour.sun).setFillStyle();
  const arrow = kit.icon(RACER_X - 26, Y, IconFrame.warnArrow).setFlipX(true);
  return (t: number, closing: boolean, x: number) => {
    const size = 1 + 0.4 * Math.max(0, 1 - t / READY);
    outline
      .setX(x)
      .setVisible(t < RELEASE)
      .setScale(size)
      .setStrokeStyle(2, t < READY ? UiColour.foam : UiColour.sun);
    arrow.setVisible(closing && t < READY - 14).setX(RACER_X - Math.round(size * 24));
  };
}

/** The racer stays on course while a dodged shot loses its line and sails underneath. */
function addThreats(kit: PageKit) {
  const { attack, itemIcons } = kit.skin.objects;
  const racer = kit.sprite(RACER_X, Y, kit.racer, Frame.a, 2);
  const shot = kit.sprite(0, Y, attack.homer, Frame.a, 2);
  const lines = kit.sprite(0, Y, attack.undertowStreak, Frame.a, 2);
  const pull = kit.sprite(107, Y, itemIcons.undertow.texture, itemIcons.undertow.frame, 2);
  return (beat: number, t: number, still: boolean) => {
    const frame = stroke(t, still);
    const latched = beat === 1 && t >= LATCH_AT;
    const pulled = beat === 2;
    const freed = t >= FREE_AT;
    const drag = pulled ? Math.round(24 * (easeOut(t / PRESS) - easeOut((t - FREE_AT) / 40))) : 0;
    const shake = latched && t >= PRESS && t < RELEASE ? (t % 6 < 3 ? 2 : -2) : 0;
    const x = RACER_X - drag + shake;
    racer.setX(x).setFrame(frame);
    pull.setVisible(pulled);
    lines
      .setVisible(pulled && !freed)
      .setX(x - 30)
      .setFrame(frame);
    const miss = easeOut((t - PRESS) / 18);
    const approach = beat === 0 ? 105 + 0.8 * t + 1.8 * Math.max(0, t - PRESS) : 105 + 2.5 * t;
    shot
      .setVisible(!pulled && (latched ? !freed : approach < 269))
      .setFrame(latched ? Frame.squidLatched : frame)
      .setPosition(latched ? x : Math.round(approach), latched ? Y - 4 : Y + Math.round(22 * miss));
    return x;
  };
}

/** Shows a fresh press for each threat, omitting pulls where Headwind replaces them. */
export const buildDodgePage: PageBuilder = (kit) => {
  const moves = [DODGE, SHAKE];
  if (kit.world.itemTwists?.undertow !== 'headwind') moves.push(`SHORTEN ${kit.world.items.undertow.toUpperCase()}`);
  const threats = addThreats(kit);
  const cue = addCue(kit);
  const button = kit.action('dash', 2);
  button.setPosition(43, 39);
  kit.words(58, 26, kit.touch ? 'TAP B ONCE' : 'X OR SHIFT');
  const homer = kit.skin.objects.text.attackCaptions.homingSquid;
  const threat = kit.words(RACER_X, 24, '');
  const wait = kit.words(168, 96, WAIT);
  const outcome = kit.words(168, 96, '', { tone: 'sun' });
  const labels = moves.map((move, i) => kit.words(168, 91 + i * 15, move, { tone: 'sun' }));
  return (tick, still) => {
    const beat = still ? 0 : Math.floor(tick / BEAT) % moves.length;
    const t = still ? PRESS : tick % BEAT;
    const x = threats(beat, t, still);
    cue(t, beat === 0, x);
    button.setHighlighted(t >= PRESS && t < RELEASE);
    const closing = beat === 0 || (beat === 1 && t < LATCH_AT);
    threat
      .setText(closing ? `${homer} CLOSING IN` : beat === 1 ? `${homer} LATCHED ON` : 'PULLED BACK')
      .setVisible(t < RELEASE);
    wait.setVisible(t < READY);
    outcome.setText(beat === 0 ? 'DODGED!' : beat === 1 ? 'SHORTER LATCH!' : 'SHORTER PULL!').setVisible(t >= RELEASE);
    labels.forEach((label, i) => {
      label.setVisible(still || (i === beat && t >= READY && t < RELEASE)).setOffset(0, still ? 0 : 5 - i * 15);
    });
  };
};
