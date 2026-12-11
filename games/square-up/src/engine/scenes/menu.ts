/**
 * The menu screen: the background kit with the runtime's panel over it (title, difficulty,
 * settings, versus setup, and versus online's first panel and room), and on the title panel the
 * Square Up logo in the space the panel reserves for it.
 */
import Phaser from 'phaser';
import { computeLayout, type Viewport } from '../layout.ts';
import type { Runtime } from '../runtime.ts';
import { KitView } from '../view/kit-view.ts';
import { Logo } from '../view/logo.ts';
import { paletteFor } from '../view/palette.ts';
import { PanelView } from '../view/panel-view.ts';

export class MenuScene extends Phaser.Scene {
  private readonly rt: Runtime;
  private readonly viewport: () => Viewport;
  private kit: KitView | null = null;
  private panelView: PanelView | null = null;
  private logo: Logo | null = null;
  private laidOut: { width: number; height: number } | null = null;

  constructor(rt: Runtime, viewport: () => Viewport) {
    super('menu');
    this.rt = rt;
    this.viewport = viewport;
  }

  create() {
    const { settings } = this.rt;
    const palette = paletteFor(settings.highContrast);
    const reducedMotion = settings.reducedMotion || window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    this.cameras.main.setBackgroundColor(palette.sky);
    this.kit = new KitView(this, { palette, reducedMotion, hudPanel: false });
    this.panelView = new PanelView(this, {
      palette,
      reducedMotion,
      onPress: (index, panel) => this.rt.press(index, panel),
    });
    this.logo = new Logo(this, palette);
    this.laidOut = null;
    this.relayout();
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => this.teardown());
    this.rt.entered('menu');
  }

  override update(_time: number, deltaMs: number) {
    this.relayout();
    this.kit?.update(deltaMs);
    this.panelView?.show(this.rt.panel);
    const title = this.rt.panel?.id === 'title';
    this.logo?.place(title ? (this.panelView?.headerArea ?? null) : null);
  }

  /** Lays the kit and panel out again when the canvas size changed. */
  private relayout(): void {
    const viewport = this.viewport();
    const last = this.laidOut;
    if (last?.width === viewport.width && last.height === viewport.height) return;
    const layout = computeLayout(viewport, 1);
    this.kit?.layout(layout, 0);
    this.panelView?.layout(layout, 'screen');
    this.laidOut = { width: viewport.width, height: viewport.height };
  }

  private teardown(): void {
    this.kit?.destroy();
    this.panelView?.destroy();
    this.logo?.destroy();
    this.kit = null;
    this.panelView = null;
    this.logo = null;
  }
}
