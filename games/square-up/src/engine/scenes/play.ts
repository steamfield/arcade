/**
 * The play screen: builds the background kit and one board view and HUD per seat for the runtime's
 * match, lays them out for the canvas size, and each frame syncs them and passes on new events.
 * Views work in display slots: online the local board is slot 0 (left, large on a phone) whichever
 * seat it holds, so the match and its events are re-indexed by `display-order.ts` before the views
 * see them.
 */
import Phaser from 'phaser';
import type { Match } from '../../logic/match.ts';
import { ONLINE_RIVAL_POSE } from '../capture-stages.ts';
import { onlineBanner } from '../flow/online-step.ts';
import { computeLayout, type Layout, type Viewport } from '../layout.ts';
import { AwayStrip } from '../online/away-strip.ts';
import {
  type DisplayOrder,
  displayedEvents,
  displayedMatch,
  displayOrder,
  inDisplayOrder,
} from '../online/display-order.ts';
import { gameEvents, type Runtime } from '../runtime.ts';
import { HudView } from '../view/hud.ts';
import { KitView } from '../view/kit-view.ts';
import { paletteFor } from '../view/palette.ts';
import { PanelView } from '../view/panel-view.ts';
import { PauseButton } from '../view/pause-button.ts';
import { PlayfieldView } from '../view/playfield-view.ts';
import { ensureCellTextures } from '../view/textures.ts';
import { TrayView } from '../view/tray.ts';
import { VersusHud } from '../view/versus-hud.ts';

/** Reads the canvas size the game is running at. */
export type ViewportSource = () => Viewport;

/** The play scene. It only renders: the runtime owns the match and steps it. */
export class PlayScene extends Phaser.Scene {
  private readonly rt: Runtime;
  private readonly viewport: ViewportSource;
  private boards: PlayfieldView[] = [];
  private huds: HudView[] = [];
  private versusHud: VersusHud | null = null;
  private trays: TrayView | null = null;
  /** Seat 1 is drawn as a miniature (versus on a portrait canvas). */
  private mini = false;
  private kit: KitView | null = null;
  private panelView: PanelView | null = null;
  private pauseButton: PauseButton | null = null;
  private awayStrip: AwayStrip | null = null;
  /** For each display slot, the match seat drawn there. */
  private order: DisplayOrder = [0];
  /** The match the views were built for; a new match (a retry) rebuilds them. */
  private built: Match | null = null;
  private laidOut: { width: number; height: number; level: number; strip: boolean } | null = null;
  private eventCursor = 0;

  constructor(rt: Runtime, viewport: ViewportSource) {
    super('play');
    this.rt = rt;
    this.viewport = viewport;
  }

  create() {
    this.build();
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => this.teardown());
    this.rt.entered('play');
  }

  override update(_time: number, deltaMs: number) {
    const live = this.rt.match;
    if (!live) return;
    if (live !== this.built) this.build();
    const match = displayedMatch(live, this.order);
    this.relayout(match);
    const rivalPair =
      this.rt.stage === 'onlineRival' ? ONLINE_RIVAL_POSE : (this.rt.online?.client?.view.session?.rivalPair ?? null);
    this.panelView?.show(this.rt.panel);
    this.awayStrip?.show(onlineBanner(this.rt.online));
    const tutorial = this.rt.panel?.id === 'tutorial';
    const drained = this.rt.events.drain(this.eventCursor);
    this.eventCursor = drained.cursor;
    const events = displayedEvents(gameEvents(drained.events), this.order);
    this.kit?.onEvents(events);
    this.kit?.update(deltaMs);
    this.trays?.onEvents(events);
    match.seats.forEach((pf, seat) => {
      if (!(this.mini && seat === 1)) this.boards[seat]?.onEvents(events);
      this.boards[seat]?.sync(pf, rivalPair);
      this.huds[seat]?.setStatsHidden(tutorial);
      this.huds[seat]?.sync(match);
    });
    this.trays?.sync(match);
    this.versusHud?.sync(match, rivalPair);
  }

  private build(): void {
    const match = this.rt.match;
    if (!match)
      throw new Error(
        'PlayScene started without a match: start a run, versus or the tutorial through the flow, not goTo("play")',
      );
    this.teardown();
    const { settings } = this.rt;
    const palette = paletteFor(settings.highContrast);
    const reducedMotion = settings.reducedMotion || window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    this.cameras.main.setBackgroundColor(palette.sky);
    this.kit = new KitView(this, { palette, reducedMotion });
    const versus = match.seats.length === 2;
    const { width, height } = this.viewport();
    this.mini = versus && height > width;
    this.order = displayOrder(this.rt.seats);
    this.boards = match.seats.map((_, seat) => {
      const mini = this.mini && seat === 1;
      return new PlayfieldView(this, { seat, palette, ghost: settings.ghost && !mini, reducedMotion, mini });
    });
    if (versus) {
      const seats = inDisplayOrder(this.rt.seats, this.order);
      const humans = seats.flatMap((info, seat) => (info.kind === 'human' ? [seat] : []));
      this.versusHud = new VersusHud(this, { palette, reducedMotion, seats });
      this.trays = new TrayView(this, {
        palette,
        reducedMotion,
        seats: humans.length > 0 ? humans : [0],
        names: seats,
      });
    } else {
      this.huds = match.seats.map((_, seat) => new HudView(this, { seat, palette, reducedMotion }));
    }
    this.panelView = new PanelView(this, {
      palette,
      reducedMotion,
      onPress: (index, panel) => this.rt.press(index, panel),
    });
    this.pauseButton = new PauseButton(this, { palette, onPress: () => this.rt.togglePause() });
    this.awayStrip = new AwayStrip(this, palette);
    this.built = match;
    this.laidOut = null;
    this.eventCursor = this.rt.events.drain(0).cursor;
    this.relayout(displayedMatch(match, this.order));
  }

  /** Lays everything out again when the canvas size or the level changed. */
  private relayout(match: Match): void {
    const viewport = this.viewport();
    const level = match.handicaps[0]?.level ?? 0;
    const strip = this.rt.panel?.id === 'tutorial';
    const last = this.laidOut;
    if (
      last?.width === viewport.width &&
      last.height === viewport.height &&
      last.level === level &&
      last.strip === strip
    ) {
      return;
    }
    if (match.seats.length === 2 && this.mini !== viewport.height > viewport.width) {
      this.build();
      return;
    }
    const layout: Layout = computeLayout(viewport, match.seats.length === 2 ? 2 : 1, {
      trays: this.trays?.count === 2 ? 2 : 1,
    });
    const cell = layout.boards[0]?.cell ?? 0;
    ensureCellTextures(this, cell, paletteFor(this.rt.settings.highContrast));
    this.kit?.layout(layout, level);
    layout.boards.forEach((rect, seat) => {
      this.boards[seat]?.layout(rect, cell);
    });
    for (const hud of this.huds) hud.layout(layout);
    this.versusHud?.layout(layout);
    this.trays?.layout(layout);
    this.panelView?.layout(layout, strip ? 'strip' : 'overlay');
    this.pauseButton?.layout(layout);
    this.awayStrip?.layout(layout);
    this.laidOut = { width: viewport.width, height: viewport.height, level, strip };
  }

  private teardown(): void {
    this.kit?.destroy();
    this.panelView?.destroy();
    this.pauseButton?.destroy();
    this.awayStrip?.destroy();
    this.panelView = null;
    this.pauseButton = null;
    this.awayStrip = null;
    for (const view of [...this.boards, ...this.huds]) view.destroy();
    this.versusHud?.destroy();
    this.trays?.destroy();
    this.versusHud = null;
    this.trays = null;
    this.kit = null;
    this.boards = [];
    this.huds = [];
    this.built = null;
  }
}
