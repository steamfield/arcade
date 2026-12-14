/** What players see as they turn the lessons and follow the controls. */

import { configureLogging, type LogEntry } from '@arcade/core';
import { afterEach, describe, expect, it } from 'vitest';
import { WORLDS } from '../../../logic/worlds/index.ts';
import { HOW_TO_PLAY_PAGES } from '../../screens/how-to-play.ts';
import { THEMES } from '../../themes/index.ts';
import { SKINS } from '../../worlds/index.ts';
import { MEDIUM_PAGES, mediumPagesFor, pageSpecsFor } from './index.ts';
import type { PageKit } from './kit.ts';

/** The headings a medium's pages show, in order, for a world's skin on a keyboard. */
function headingsFor(medium: string, world: keyof typeof SKINS): string[] {
  return pageSpecsFor(medium).map((page) => page.heading(false, SKINS[world]));
}

/** A label that remembers its text and whether it is showing, as the player would read it. */
interface RecordedLabel {
  text: string;
  visible: boolean;
}

function recordLabel(labels: RecordedLabel[], text: string) {
  const recorded = { text, visible: true };
  labels.push(recorded);
  const label = {
    setText(next: string) {
      recorded.text = next;
      return label;
    },
    setVisible(visible: boolean) {
      recorded.visible = visible;
      return label;
    },
    setOffset: () => label,
  };
  return label;
}

/** Records the captions and button highlights each lesson draws without starting Phaser. */
function recordingKit(world: keyof typeof SKINS, touch = false, character: 'rudy' | 'gil' = 'rudy') {
  const buttons: { action: string; lit: boolean }[] = [];
  const labels: RecordedLabel[] = [];
  const inert: object = new Proxy(
    {},
    { get: (_target, key) => (key === 'width' || key === 'height' ? 0 : () => inert) },
  );
  const kit = {
    touch,
    world: WORLDS[world],
    terrain: THEMES.sky.terrain,
    skin: SKINS[world],
    character,
    racer: SKINS[world].cast.racers[character],
    sprite: () => inert,
    icon: () => inert,
    action(action: string) {
      const button = { action, lit: false };
      buttons.push(button);
      const glyph = {
        width: 15,
        height: 15,
        setVisible: () => glyph,
        setPosition: () => glyph,
        setHighlighted(lit: boolean) {
          button.lit = lit;
          return glyph;
        },
      };
      return glyph;
    },
    move: () => inert,
    tiles: () => inert,
    bar: () => inert,
    well: () => {},
    setVisible: () => {},
    words: (_x: number, _top: number, text: string) => recordLabel(labels, text),
  };
  const words = () => labels.filter((label) => label.visible).map((label) => label.text);
  return { kit: kit as unknown as PageKit, words, buttons };
}

/** The words a medium's move page shows at `tick`, joined into one string. */
function moveWordsShown(medium: 'flight' | 'drift', tick: number, reducedMotion: boolean): string {
  const { kit, words } = recordingKit(medium === 'flight' ? 'cloudreach' : 'farside');
  MEDIUM_PAGES[medium].move.build(kit)(tick, reducedMotion);
  return words().join('\n');
}

afterEach(() => configureLogging(() => {}));

describe("How to Play's pages per medium", () => {
  it('teaches movement, then item bursts, then timed defense on the reef', () => {
    expect(headingsFor('swim', 'reef')).toEqual([
      'RIDE THE CURRENT',
      'OPEN CLAMS',
      'SPACE FIRES ONE',
      'GRAB PEARLS',
      'BURST TO BONK',
      'ATTACKS',
      'TIME YOUR DODGE',
    ]);
  });

  it.each([
    ['reef', 'JET FINS'],
    ['thornwood', 'ROCKET BOOTS'],
    ['cloudreach', 'JET PACK'],
    ['farside', 'ION THRUSTERS'],
  ] as const)('shows the selected %s item firing for speed', (world, item) => {
    const { kit, words, buttons } = recordingKit(world, true);
    const page = pageSpecsFor(WORLDS[world].medium)[2];
    expect(page?.heading(true, kit.skin)).toBe('A FIRES ONE');
    page?.build(kit)(0, true);
    expect(buttons).toEqual([
      { action: 'fire', lit: true },
      { action: 'next', lit: false },
    ]);
    expect(words().filter((text) => !/^\d$/.test(text))).toEqual([item, 'FIRE FOR SPEED', 'SWAP']);
  });

  it.each([
    ['reef', false, 'X OR SHIFT', 'SQUID', 'SHORTEN UNDERTOW'],
    ['farside', true, 'TAP B ONCE', 'PROBE', 'SHORTEN TRACTOR BEAM'],
    ['cloudreach', true, 'TAP B ONCE', 'HOMING GULL', null],
  ] as const)('waits for the cue and taps once per threat in %s', (world, touch, key, homer, pull) => {
    const { kit, words, buttons } = recordingKit(world, touch);
    const animate = pageSpecsFor(WORLDS[world].medium)[6]?.build(kit);
    const at = (tick: number, still = false) => {
      animate?.(tick, still);
      return {
        words: words(),
        pressed: buttons.filter((b) => b.lit).map((b) => b.action),
      };
    };
    const incoming = `${homer} CLOSING IN`;
    expect(at(0)).toEqual({ words: [key, incoming, 'WAIT FOR THE CUE'], pressed: [] });
    const prompts: string[] = [];
    let held = false;
    for (let t = 0; t < (pull ? 405 : 270); t++) {
      const { words: caption, pressed } = at(t);
      const lit = pressed.includes('dash');
      if (lit && !held) prompts.push(caption.join(' '));
      held = lit;
    }
    const moves = ['TAP TO DODGE', 'SHAKE LOOSE', ...(pull ? [pull] : [])];
    expect(prompts).toEqual([
      `${key} ${incoming} TAP TO DODGE`,
      `${key} ${homer} LATCHED ON SHAKE LOOSE`,
      ...(pull ? [`${key} PULLED BACK ${pull}`] : []),
    ]);
    expect(at(0, true)).toEqual({ words: [key, incoming, ...moves], pressed: ['dash'] });
  });

  it.each([
    ['reef', 'GIL GETS MORE LIFT', 'ON STEEP CLIMBS'],
    ['farside', 'ZIB STEERS BETTER', 'STEEP UP OR DOWN'],
  ] as const)('shows the steep steering bonus in %s', (world, first, second) => {
    const { kit, words } = recordingKit(world, false, 'gil');
    pageSpecsFor(WORLDS[world].medium)[0]?.build(kit)(0, true);
    expect(words()).toContain(`${first}\n${second}`);
  });

  it('counters moving headwind with a Jet Stream', () => {
    const { kit, words } = recordingKit('cloudreach');
    pageSpecsFor('flight')[5]?.build(kit)(0, true);
    expect(words()).toEqual(['HOMING GULL', 'JET STREAM', 'HEADWIND', 'MIRAGE', 'JET STREAM BEATS', 'HEADWIND']);
  });

  it('keeps B for the menu on foot and teaches both bee defenses', () => {
    const { kit, words, buttons } = recordingKit('thornwood', true);
    for (const page of pageSpecsFor('run')) page.build(kit)(0, true);
    expect(buttons.map((button) => button.action)).not.toContain('dash');
    expect(words()).toEqual(
      expect.arrayContaining(['B IS BACK ONLY', 'HOLD A SAP SHIELD', 'OR FIRE COPYCAT', 'ROCKET BOOTS BONK']),
    );
  });

  it('teaches running, bumping crates from below and stomping on a run course, in Thornwood words', () => {
    const headings = headingsFor('run', 'thornwood');
    expect(headings[0]).toBe('RUN AND JUMP');
    expect(headings[1]).toBe('HIT CRATES');
    expect(headings[3]).toBe('GRAB ACORNS');
    expect(headings[4]).toBe('JUMP TO STOMP');
  });

  it('shows a shield stopping the bee on a run course, on the same page count', () => {
    const headings = headingsFor('run', 'thornwood');
    expect(headings[6]).toBe('SHIELD STOPS THE BEE');
    expect(headings).toHaveLength(HOW_TO_PLAY_PAGES);
  });

  it('teaches flapping, gliding and diving on a flight course with its own move page, in Cloudreach words, on the same page count', () => {
    const headings = headingsFor('flight', 'cloudreach');
    expect(headings[0]).toMatch(/FLAP/);
    expect(headings[1]).toBe('BALLOON POP');
    expect(headings[3]).toBe('FEATHERS');
    expect(headings).toHaveLength(HOW_TO_PLAY_PAGES);
  });

  it('names one flight move at a time while animating, and all three on the still page under reduced motion', () => {
    expect(moveWordsShown('flight', 0, false)).toBe('TAP UP TO FLAP\nJET PACK POPS PUFFS');
    expect(moveWordsShown('flight', 0, true).split('\n')).toEqual([
      'TAP UP TO FLAP',
      'HOLD UP TO GLIDE',
      'HOLD DOWN TO DIVE',
      'JET PACK POPS PUFFS',
    ]);
  });

  it('teaches thrust, drifting and braking on a drift course with its own move page, in Farside words, on the same page count', () => {
    const headings = headingsFor('drift', 'farside');
    expect(headings[0]).toBe('THRUST AND DRIFT');
    expect(headings[1]).toBe('SUPPLY PODS');
    expect(headings[3]).toBe('STARDUST');
    expect(headings).toHaveLength(HOW_TO_PLAY_PAGES);
  });

  it('names one drift move at a time while animating, and all five on the still page under reduced motion', () => {
    const moves = [
      'HOLD TO BURN',
      'LET GO TO DRIFT',
      'BURN BACK TO BRAKE',
      'PLANETS PULL YOU IN',
      'BLACK HOLES SWALLOW YOU',
    ];
    const shownOverALoop = new Set(Array.from({ length: 900 }, (_, tick) => moveWordsShown('drift', tick, false)));

    expect(moveWordsShown('drift', 0, false)).toBe('HOLD TO BURN');
    expect([...shownOverALoop].sort()).toEqual([...moves].sort());
    expect(moveWordsShown('drift', 0, true).split('\n')).toEqual(moves);
  });

  it("falls back to swim's pages for a medium that hasn't shipped, warning once per medium", () => {
    const warnings: string[] = [];
    configureLogging((entry: LogEntry) => {
      if (entry.level === 'warn') warnings.push(entry.message);
    });
    expect(mediumPagesFor('glide')).toBe(MEDIUM_PAGES.swim);
    expect(mediumPagesFor('glide')).toBe(MEDIUM_PAGES.swim);
    expect(mediumPagesFor('toString')).toBe(MEDIUM_PAGES.swim);
    expect(warnings).toEqual([
      "How to Play has no pages for medium 'glide': showing swim's",
      "How to Play has no pages for medium 'toString': showing swim's",
    ]);
  });
});
