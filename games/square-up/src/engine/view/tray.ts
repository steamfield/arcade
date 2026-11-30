/**
 * The incoming-junk tray of a versus match: a paper card titled "incoming for <name>" holding one
 * square per junk square on its way to that seat, oldest batch first. A new batch pops in with a
 * small overshoot, and when the junk lands the tray's squares fly up into the board. Both motions
 * are skipped under reduced motion. The tray only reads the match; the squares are flat vector
 * shapes in the board's colours.
 */
import type Phaser from 'phaser';
import type { GameEvent } from '../../logic/events.ts';
import type { Match } from '../../logic/match.ts';
import type { Colour } from '../../logic/types.ts';
import type { Layout, Rect } from '../layout.ts';
import type { SeatInfo } from '../seats.ts';
import { drawCard } from './kit-shapes.ts';
import type { Palette } from './palette.ts';
import { labelStyle, popStyle } from './pop-text.ts';

/** How a tray set is built. */
export interface TrayOptions {
  palette: Palette;
  /** Skip the pop-in and the flight. */
  reducedMotion: boolean;
  /** The seats whose incoming junk is shown, one tray each, top to bottom. */
  seats: readonly number[];
  /** Names for the titles, by seat. */
  names: readonly SeatInfo[];
}

type Graphics = Phaser.GameObjects.Graphics;
type Text = Phaser.GameObjects.Text;

const CARD_DEPTH = 10;
const SQUARE_DEPTH = 12;
const FLIGHT_DEPTH = 22;
const POP_MS = 240;
const FLIGHT_MS = 380;
const CARD_TILT = 1;
/** Square size, gap and card padding as shares of the card's width. */
const BIG_SQUARE = 0.2;
const SMALL_SQUARE = 0.13;
const GAP = 0.044;
const PADDING = 0.078;

/** Where one square goes inside the card, as its centre and side. */
interface Slot {
  x: number;
  y: number;
  size: number;
}

/** One tray: the card, its title and the squares it currently shows. */
interface Tray {
  seat: number;
  rect: Rect;
  card: Graphics;
  title: Text;
  more: Text;
  /** The title's height after wrapping and fitting, so squares sit under it. */
  titleHeight: number;
  squares: Graphics[];
  slots: Slot[];
  /** The colours the squares show, as one string like "vpp", to skip redrawing an unchanged tray. */
  shown: string;
}

/** Draws every incoming tray for a versus match. */
export class TrayView {
  private readonly scene: Phaser.Scene;
  private readonly options: TrayOptions;
  private readonly trays: Tray[];
  private readonly flyers = new Set<Graphics>();
  /** Squares just queued per seat, to pop in when the tray next redraws. */
  private readonly popping = new Map<number, number>();
  private layoutNow: Layout | null = null;

  constructor(scene: Phaser.Scene, options: TrayOptions) {
    this.scene = scene;
    this.options = options;
    this.trays = options.seats.map((seat) => ({
      seat,
      rect: { x: 0, y: 0, width: 0, height: 0 },
      card: scene.add.graphics().setDepth(CARD_DEPTH),
      title: scene.add.text(0, 0, '').setDepth(SQUARE_DEPTH).setOrigin(0.5, 0),
      more: scene.add.text(0, 0, '').setDepth(SQUARE_DEPTH).setOrigin(0.5),
      titleHeight: 0,
      squares: [],
      slots: [],
      shown: '',
    }));
  }

  /** How many trays are shown. */
  get count(): number {
    return this.trays.length;
  }

  /** Places each tray in the layout's tray rectangles and draws its card and title. */
  layout(layout: Layout): void {
    const slots = layout.versus;
    if (!slots) return;
    this.layoutNow = layout;
    const { palette, names } = this.options;
    this.trays.forEach((tray, index) => {
      const rect = slots.trays[index];
      if (!rect) return;
      tray.rect = rect;
      tray.shown = '';
      tray.card.clear();
      drawCard(tray.card, palette, rect, CARD_TILT, rect.width * 0.044, Math.max(2, rect.width * 0.017));
      const name = names[tray.seat]?.name ?? '';
      const inner = rect.width * (1 - 2 * PADDING);
      // A phone column is too narrow for one line at a readable size, so the title wraps instead of shrinking.
      tray.title
        .setStyle({ ...labelStyle(palette, slots.labelPx), wordWrap: { width: inner }, align: 'center' })
        .setText(`incoming for ${name}`)
        .setScale(1);
      if (!layout.portrait) fitWidth(tray.title, inner);
      tray.titleHeight = tray.title.height * tray.title.scaleY;
      tray.title.setPosition(rect.x + rect.width / 2, rect.y + rect.width * PADDING * 0.85);
      tray.more.setStyle(popStyle(palette, rect.width * 0.12, palette.paper));
    });
  }

  /** Starts the pop-in for new batches and the flight for dropped ones. Call before `sync`. */
  onEvents(events: readonly GameEvent[]): void {
    if (this.options.reducedMotion) return;
    for (const event of events) {
      if (event.type === 'junk.queued')
        this.popping.set(event.seat, (this.popping.get(event.seat) ?? 0) + event.colours.length);
      else if (event.type === 'junk.dropped') this.fly(event.seat, event.columns, event.colours);
    }
  }

  /** Shows what each tray's seat has coming. Call once per rendered frame. */
  sync(match: Match): void {
    for (const tray of this.trays) {
      const colours = match.seats[tray.seat]?.inbox.flatMap((batch) => batch.colours) ?? [];
      const key = colours.join('');
      if (key !== tray.shown) this.redraw(tray, colours, key);
    }
    this.popping.clear();
  }

  /** Removes everything the trays created. */
  destroy(): void {
    for (const flyer of this.flyers) this.scene.tweens.killTweensOf(flyer);
    for (const flyer of this.flyers) flyer.destroy();
    this.flyers.clear();
    for (const tray of this.trays) {
      for (const square of tray.squares) {
        this.scene.tweens.killTweensOf(square);
        square.destroy();
      }
      tray.card.destroy();
      tray.title.destroy();
      tray.more.destroy();
    }
  }

  private redraw(tray: Tray, colours: readonly Colour[], key: string): void {
    const { slots, hidden } = squareSlots(tray.rect, colours.length, tray.titleHeight);
    const popCount = this.popping.get(tray.seat) ?? 0;
    for (const square of tray.squares) {
      this.scene.tweens.killTweensOf(square);
      square.destroy();
    }
    tray.squares = slots.map((slot, index) => {
      const colour = colours[index] as Colour;
      const square = this.scene.add.graphics().setDepth(SQUARE_DEPTH).setPosition(slot.x, slot.y);
      drawSquare(square, this.options.palette, slot.size, this.options.palette.game[colour]);
      if (popCount > 0 && index >= colours.length - hidden - popCount && !this.options.reducedMotion)
        this.popIn(square);
      return square;
    });
    tray.slots = slots;
    tray.shown = key;
    tray.more.setVisible(hidden > 0).setText(`+${hidden}`);
    const last = slots[slots.length - 1];
    if (hidden > 0 && last) tray.more.setPosition(last.x + last.size * 1.1, last.y);
  }

  private popIn(square: Graphics): void {
    square.setScale(0);
    this.scene.tweens.add({ targets: square, scale: 1, duration: POP_MS, ease: 'Back.easeOut' });
  }

  /** Flies copies of the tray's first squares up to the columns they land in on the receiving board. */
  private fly(seat: number, columns: readonly number[], colours: readonly Colour[]): void {
    const tray = this.trays.find((candidate) => candidate.seat === seat);
    const board = this.layoutNow?.boards[seat];
    if (!tray || !board) return;
    const { palette } = this.options;
    colours.forEach((colour, index) => {
      const slot = tray.slots[index];
      if (!slot) return;
      const flyer = this.scene.add.graphics().setDepth(FLIGHT_DEPTH).setPosition(slot.x, slot.y);
      drawSquare(flyer, palette, slot.size, palette.game[colour]);
      this.flyers.add(flyer);
      this.scene.tweens.add({
        targets: flyer,
        x: board.x + ((columns[index] ?? 0) + 0.5) * board.cell,
        y: board.y + board.cell / 2,
        scale: board.cell / slot.size,
        duration: FLIGHT_MS,
        delay: index * 40,
        ease: 'Cubic.easeIn',
        onComplete: () => {
          this.flyers.delete(flyer);
          flyer.destroy();
        },
      });
    });
  }
}

/** Shrinks `text` to fit `maxWidth` pixels, never enlarging it. */
function fitWidth(text: Text, maxWidth: number): void {
  text.setScale(Math.min(1, maxWidth / Math.max(1, text.width)));
}

/**
 * Where `count` squares go in a tray: one row of large squares when they fit, else smaller ones in
 * rows, centred in the space under the title. Squares that do not fit are counted in `hidden`, and
 * the last slot is left for a "+n" tag.
 */
export function squareSlots(rect: Rect, count: number, titleHeight: number): { slots: Slot[]; hidden: number } {
  const pad = rect.width * PADDING;
  const gap = rect.width * GAP;
  const top = rect.y + pad * 0.85 + titleHeight + pad * 0.6;
  const innerWidth = rect.width - 2 * pad;
  const innerHeight = rect.y + rect.height - pad - top;
  const fits = (size: number) => {
    const perRow = Math.max(1, Math.floor((innerWidth + gap) / (size + gap)));
    const rows = Math.max(1, Math.floor((innerHeight + gap) / (size + gap)));
    return { size, perRow, capacity: perRow * rows };
  };
  const big = fits(rect.width * BIG_SQUARE);
  const small = fits(rect.width * SMALL_SQUARE);
  const chosen = count <= big.capacity ? big : small;
  const shownCount = count <= chosen.capacity ? count : Math.max(0, chosen.capacity - 1);
  const rows = Math.ceil(Math.max(1, shownCount) / chosen.perRow);
  const blockHeight = rows * chosen.size + (rows - 1) * gap;
  const startY = top + Math.max(0, (innerHeight - blockHeight) / 2) + chosen.size / 2;
  const slots: Slot[] = [];
  for (let index = 0; index < shownCount; index++) {
    const row = Math.floor(index / chosen.perRow);
    const inRow = Math.min(chosen.perRow, shownCount - row * chosen.perRow);
    const rowWidth = inRow * chosen.size + (inRow - 1) * gap;
    const col = index - row * chosen.perRow;
    slots.push({
      x: rect.x + (rect.width - rowWidth) / 2 + col * (chosen.size + gap) + chosen.size / 2,
      y: startY + row * (chosen.size + gap),
      size: chosen.size,
    });
  }
  return { slots, hidden: count - shownCount };
}

/** A junk square centred on the graphics origin: hard ink shadow, colour face, ink outline. */
function drawSquare(g: Graphics, palette: Palette, size: number, fill: number): void {
  const outline = Math.max(2, size * 0.09);
  const shadow = Math.max(2, size * 0.1);
  const half = size / 2;
  g.clear();
  g.fillStyle(palette.ink).fillRect(-half + shadow, -half + shadow, size, size);
  g.fillStyle(fill).fillRect(-half, -half, size, size);
  g.lineStyle(outline, palette.ink).strokeRect(-half, -half, size, size);
}
