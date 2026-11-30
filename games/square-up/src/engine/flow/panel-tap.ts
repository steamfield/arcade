/**
 * A pointer tap on a panel item, kept between the tap and the tick that acts on it. It names the
 * panel and the item rather than an index, since online the panel can be rebuilt (a player joins,
 * the guest becomes host) on the tick before the tap is taken, moving its rows. Pure.
 */
import type { Panel, PanelId } from '../panels.ts';

/** The item a tap landed on, on the panel that was up when it landed. */
export interface PanelTap {
  panel: PanelId;
  item: string;
}

/** The tap on item `index` of `panel`, or null when the panel has no such item. */
export function tapOn(panel: Panel, index: number): PanelTap | null {
  const item = panel.items[index];
  return item ? { panel: panel.id, item: item.id } : null;
}

/** Where `tap`'s item sits on `panel` now, or null when that panel is no longer up or lost the item. */
export function tappedIndex(panel: Panel | null, tap: PanelTap): number | null {
  if (panel?.id !== tap.panel) return null;
  const index = panel.items.findIndex((item) => item.id === tap.item);
  return index < 0 ? null : index;
}
