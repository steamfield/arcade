/**
 * The play screen: builds the background kit and one board view and HUD per seat for the runtime's
 * match, lays them out for the canvas size, and each frame syncs them and passes on new events.
 */
import Phaser from 'phaser';
import type { Match } from '../../logic/match.ts';
import { computeLayout, type Layout, type Viewport } from '../layout.ts';
import { gameEvents, type Runtime } from '../runtime.ts';
import { HudView } from '../view/hud.ts';
import { KitView } from '../view/kit-view.ts';
import { paletteFor } from '../view/palette.ts';
import { PanelView } from '../view/panel-view.ts';
import { PauseButton } from '../view/pause-button.ts';
import { PlayfieldView } from '../view/playfield-view.ts';
import { ensureCellTextures } from '../view/textures.ts';

/** Reads the canvas size the game is running at. */
export type ViewportSource = () => Viewport;

/** The play scene. It only renders: the runtime owns the match and steps it. */
export class PlayScene extends Phaser.Scene {
  private readonly rt: Runtime;
  private readonly viewport: ViewportSource;
  private boards: PlayfieldView[] = [];
  private huds: HudView[] = [];
  private kit: KitView | null = null;
  private panelView: PanelView | null = null;
  private pauseButton: PauseButton | null = null;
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
    const match = this.rt.match;
    if (!match) return;
    if (match !== this.built) this.build();
    this.relayout(match);
    this.panelView?.show(this.rt.panel);
    const tutorial = this.rt.panel?.id === 'tutorial';
    const drained = this.rt.events.drain(this.eventCursor);
    this.eventCursor = drained.cursor;
    const events = gameEvents(drained.events);
    this.kit?.onEvents(events);
    this.kit?.update(deltaMs);
    match.seats.forEach((pf, seat) => {
      this.boards[seat]?.onEvents(events);
      this.boards[seat]?.sync(pf);
      this.huds[seat]?.setStatsHidden(tutorial);
      this.huds[seat]?.sync(match);
    });
  }

  private build(): void {
    const match = this.rt.match;
    if (!match) throw new Error('PlayScene started without a match: call Runtime.startSolo, not goTo("play")');
    this.teardown();
    const { settings } = this.rt;
    const palette = paletteFor(settings.highContrast);
    const reducedMotion = settings.reducedMotion || window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    this.cameras.main.setBackgroundColor(palette.sky);
    this.kit = new KitView(this, { palette, reducedMotion });
    this.boards = match.seats.map(
      (_, seat) => new PlayfieldView(this, { seat, palette, ghost: settings.ghost, reducedMotion }),
    );
    this.huds = match.seats.map((_, seat) => new HudView(this, { seat, palette, reducedMotion }));
    this.panelView = new PanelView(this, { palette, reducedMotion, onPress: (index) => this.rt.press(index) });
    this.pauseButton = new PauseButton(this, { palette, onPress: () => this.rt.togglePause() });
    this.built = match;
    this.laidOut = null;
    this.eventCursor = this.rt.events.drain(0).cursor;
    this.relayout(match);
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
    const layout: Layout = computeLayout(viewport, match.seats.length === 2 ? 2 : 1);
    const cell = layout.boards[0]?.cell ?? 0;
    ensureCellTextures(this, cell, paletteFor(this.rt.settings.highContrast));
    this.kit?.layout(layout, level);
    layout.boards.forEach((rect, seat) => {
      this.boards[seat]?.layout(rect);
    });
    for (const hud of this.huds) hud.layout(layout);
    this.panelView?.layout(layout, strip ? 'strip' : 'overlay');
    this.pauseButton?.layout(layout);
    this.laidOut = { width: viewport.width, height: viewport.height, level, strip };
  }

  private teardown(): void {
    this.kit?.destroy();
    this.panelView?.destroy();
    this.pauseButton?.destroy();
    this.panelView = null;
    this.pauseButton = null;
    for (const view of [...this.boards, ...this.huds]) view.destroy();
    this.kit = null;
    this.boards = [];
    this.huds = [];
    this.built = null;
  }
}
