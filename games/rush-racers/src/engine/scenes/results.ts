/**
 * The results screen, laid out to UI.md: the RESULTS heading, a podium with
 * the top three's portraits and medals, the standings revealed one row every
 * 20 ticks (place, character name, time or TIME UP; the local racer's row in sun with
 * its character's head beside it), then the NEW BEST or BEST NOT SAVED ribbon, and the Race again / Character / Title
 * buttons (Race again / Title after an online race), over the course's own backdrop. While course select is shown (more than one listed
 * course) the course's name sits top left. Motion is timed from the runtime's tick since this
 * screen came up, and holds still under reduced motion (rows still arrive in sequence).
 */
import Phaser from 'phaser';
import { courseOf } from '../../logic/courses/index.ts';
import type { Course } from '../../logic/courses/types.ts';
import type { CharacterId, Racer, RacerId, World } from '../../logic/types.ts';
import { createLabel } from '../art/font.ts';
import { MedalFrame, type MedalFrameKey, UiTex } from '../art/ui/keys.ts';
import type { PanelStyle, UiToneName } from '../art/ui/palette.ts';
import { createPanel, type Panel } from '../art/ui/panel.ts';
import { centreOnStage } from '../centre-on-stage.ts';
import type { RaceOutcome, Runtime } from '../runtime.ts';
import { themeFor } from '../themes/index.ts';
import { type Backdrop, createBackdrop } from '../view/backdrop.ts';
import { highlight } from '../view/highlight.ts';
import { createMenuView, type MenuView } from '../view/menu-view.ts';
import { slideRemaining, standingsRow, TONE_CSS } from '../view/race-text.ts';
import type { CastSkin } from '../worlds/cast-skin.ts';
import { skinFor } from '../worlds/index.ts';
import { RESULTS_COURSE_NAME_AT, RESULTS_HEADING } from './results-layout.ts';

/** UI.md "Results" rects, in game px. */
interface Plinth {
  x: number;
  y: number;
  w: number;
  h: number;
  style: PanelStyle;
  medal: MedalFrameKey;
}
/** First, second and third place, in standings order. Portraits stand 17 px above each plinth's top. */
const PLINTHS: readonly Plinth[] = [
  { x: 140, y: 44, w: 40, h: 32, style: 'accent', medal: MedalFrame.first },
  { x: 96, y: 50, w: 40, h: 26, style: 'raised', medal: MedalFrame.second },
  { x: 184, y: 56, w: 40, h: 20, style: 'raised', medal: MedalFrame.third },
];
const PORTRAIT_RISE = 17;
const PORTRAIT_INSET_X = 12;
const MEDAL_INSET = { x: 14, y: 3 } as const;
const ROWS = { x: 120, y: 77, pitch: 9 } as const;
/** The local racer's 7x7 head on its row, clear of the d-pad zone (x < 108). */
const ROW_HEAD_X = 111;
const RIBBON = { x: 114, y: 113, w: 92, h: 15 } as const;
const MENU = { centreX: 160, top: 129, width: 94, pitch: 15 } as const;

/**
 * UI.md "Motion": a row every 20 ticks, sliding 8 px in from the left over 6; then the ribbon drops 1 px over
 * 10, from y 112 so it never covers the last row's outline (which ends at y 111).
 */
const ROW_EVERY_TICKS = 20;
const ROW_SLIDE = { px: 8, ticks: 6 } as const;
const RIBBON_DROP = { px: 1, ticks: 10 } as const;

/** Results scene. Reads the finished world and `Runtime.lastResult`; the runtime handles its menu input. */
export class ResultsScene extends Phaser.Scene {
  private readonly rt: Runtime;
  private menuView: MenuView | null = null;
  private standings: StandingsView | null = null;
  private ribbon: Ribbon | null = null;
  private backdrop: Backdrop | null = null;
  private enteredAt = 0;
  /** Ticks after entering at which the last standings row has slid into place. */
  private rowsSettleAt = 0;

  constructor(rt: Runtime) {
    super('results');
    this.rt = rt;
  }

  create(): void {
    centreOnStage(this);
    const { world, lastResult, settings } = this.rt;
    if (!world || !lastResult) throw new Error('The results scene started before a race finished');
    const course = courseOf(world);
    this.backdrop = createBackdrop(this, world.level, themeFor(course), { reducedMotion: settings.reducedMotion });
    createLabel(this, RESULTS_HEADING.x, RESULTS_HEADING.y, RESULTS_HEADING.text, {
      size: 'display',
      tone: 'sun',
      outline: true,
      align: 'center',
    });
    if (this.rt.courseSelectShown)
      createLabel(this, RESULTS_COURSE_NAME_AT.x, RESULTS_COURSE_NAME_AT.y, course.name.toUpperCase(), {
        outline: true,
      });
    const moment = highlight(this.rt.events.all(), this.rt.localRacer);
    if (moment) createLabel(this, 198, 9, moment, { tone: 'sun', outline: true });
    const { cast } = skinFor(course);
    const { standings } = lastResult.result;
    for (const [index, plinth] of PLINTHS.entries()) {
      const id = standings[index];
      if (id) addPlinth(this, cast, racerIn(world, id).character, plinth);
    }
    this.standings = createStandings(this, world, standings, course, cast, this.rt.localRacer);
    this.rowsSettleAt = (standings.length - 1) * ROW_EVERY_TICKS + ROW_SLIDE.ticks;
    this.ribbon = createRibbon(this);
    this.menuView = createMenuView(this, MENU, this.rt.resultsOptions);
    this.enteredAt = this.rt.step.tick;
    this.rt.entered('results');
    this.update();
  }

  override update(): void {
    const { reducedMotion } = this.rt.settings;
    const tick = this.rt.step.tick;
    const age = tick - this.enteredAt;
    this.backdrop?.update(tick);
    this.standings?.sync(age, reducedMotion);
    // A save can fail after this screen is up, so the ribbon follows the outcome every frame.
    const note = this.rt.lastResult ? ribbonNote(this.rt.lastResult) : null;
    this.ribbon?.sync(note, age - this.rowsSettleAt, reducedMotion);
    this.menuView?.sync(this.rt.menu, tick, reducedMotion);
  }
}

/** The racer in slot `id`. Standings only list the world's own racers, so a miss is a bug. */
function racerIn(world: World, id: RacerId): Racer {
  const racer = world.racers.find((candidate) => candidate.id === id);
  if (!racer) throw new Error(`Standings list '${id}', but the race has no such racer`);
  return racer;
}

/** A podium place: its plinth, the character's portrait standing on it, and the medal on its face. */
function addPlinth(scene: Phaser.Scene, cast: CastSkin, character: CharacterId, plinth: Plinth): void {
  const { texture, frame } = cast.portraits[character];
  createPanel(scene, plinth.x, plinth.y, plinth.w, plinth.h, plinth.style);
  scene.add.image(plinth.x + PORTRAIT_INSET_X, plinth.y - PORTRAIT_RISE, texture, frame).setOrigin(0, 0);
  scene.add.image(plinth.x + MEDAL_INSET.x, plinth.y + MEDAL_INSET.y, UiTex.medals, plinth.medal).setOrigin(0, 0);
}

/** The standings rows, revealed in order. */
interface StandingsView {
  /** `age` is ticks since the screen came up. */
  sync(age: number, reducedMotion: boolean): void;
}

/**
 * One outlined label per row, in sun for the local racer (`local`, the slot the screen follows) and
 * foam for the others. The local racer's row also gets
 * its character's 7x7 head beside it once the row has settled. The head never moves, so the only cursor fin
 * on screen is the menu's.
 */
function createStandings(
  scene: Phaser.Scene,
  world: World,
  standings: readonly RacerId[],
  course: Course,
  cast: CastSkin,
  local: RacerId,
): StandingsView {
  const { heads } = cast;
  // The clock stops with the last human. A trailing rival still on course did not time out.
  const trailing = world.race.endsWhen === 'player' && world.humans.every((id) => racerIn(world, id).finished);
  const rows = standings.map((id, index) => {
    const racer = racerIn(world, id);
    const y = ROWS.y + index * ROWS.pitch;
    const label = createLabel(
      scene,
      ROWS.x,
      y,
      standingsRow(racer, index + 1, course, trailing ? 'behind' : 'timeout'),
      {
        tone: id === local ? 'sun' : 'foam',
        outline: true,
      },
    ).setVisible(false);
    const head =
      id === local
        ? scene.add
            .image(ROW_HEAD_X, y, heads[racer.character].texture, heads[racer.character].frame)
            .setOrigin(0, 0)
            .setVisible(false)
        : null;
    return { label, head };
  });
  return {
    sync(age, reducedMotion) {
      for (let index = 0; index < rows.length; index++) {
        const row = rows[index];
        if (!row) continue;
        const rowAge = age - index * ROW_EVERY_TICKS;
        const shown = rowAge >= 0;
        const still = slideRemaining(rowAge, ROW_SLIDE.px, ROW_SLIDE.ticks, reducedMotion);
        row.label.setVisible(shown).setOffset(-still, 0);
        // The head waits for its row to settle, so the sliding text never runs over it.
        row.head?.setVisible(shown && still === 0);
      }
    },
  };
}

/** What the ribbon can say. */
interface RibbonNote {
  text: string;
  tone: UiToneName;
}
const NOT_SAVED: RibbonNote = { text: 'BEST NOT SAVED', tone: 'coral' };
const NEW_BEST: RibbonNote = { text: 'NEW BEST', tone: 'sun' };

/** What the ribbon says, if anything. A failed save wins: the best shown would be gone on reload. */
function ribbonNote(outcome: RaceOutcome): RibbonNote | null {
  if (outcome.saveFailed) return NOT_SAVED;
  return outcome.newBest ? NEW_BEST : null;
}

/** The ribbon under the standings: an inset readout, so it never reads as a selected button. */
interface Ribbon {
  /** `age` is ticks since the last row settled; the ribbon waits until then, then drops in. */
  sync(note: RibbonNote | null, age: number, reducedMotion: boolean): void;
}

/**
 * One label that drops with `setOffset`. Kit panels are placed when created, so the drop keeps a
 * panel per offset it reaches (two at most) and shows only the current one.
 */
function createRibbon(scene: Phaser.Scene): Ribbon {
  const { x, y, w, h } = RIBBON;
  const panels = new Map<number, Panel>();
  const panelAt = (dy: number) => {
    let panel = panels.get(dy);
    if (!panel) {
      panel = createPanel(scene, x, y - dy, w, h, 'inset');
      panels.set(dy, panel);
    }
    return panel;
  };
  panelAt(0).setVisible(false);
  // Depth 1 keeps the text over panels made later in the drop.
  const label = createLabel(scene, x + w / 2, y + Math.floor(h / 2), '', { align: 'center', depth: 1 });
  return {
    sync(note, age, reducedMotion) {
      const dy = note && age >= 0 ? slideRemaining(age, RIBBON_DROP.px, RIBBON_DROP.ticks, reducedMotion) : null;
      for (const [offset, panel] of panels) panel.setVisible(offset === dy);
      label.setVisible(dy !== null);
      if (dy === null || !note) return;
      panelAt(dy).setVisible(true);
      label.setOffset(0, -dy).setColor(TONE_CSS[note.tone]).setText(note.text);
    },
  };
}
