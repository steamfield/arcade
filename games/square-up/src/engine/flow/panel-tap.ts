/**
 * A pointer tap on a panel item, kept between the tap and the tick that acts on it. It names the
 * panel and the item rather than an index, since online the panel can be rebuilt (a player joins,
 * the guest becomes host) on the tick before the tap is taken, moving its rows. Pure.
 */
import type { Panel, PanelId } from '../panels.ts';

/** The item or editable code tile a tap landed on. */
export type PanelTap = { panel: PanelId; item: string } | { panel: 'join'; tile: number };

/** The tap at `index`; editable tiles are numbered after the items in the view's press callback. */
export function tapOn(panel: Panel, index: number): PanelTap | null {
  const item = panel.items[index];
  if (item) return { panel: panel.id, item: item.id };
  const tile = index - panel.items.length;
  if (panel.id === 'join' && panel.codeTiles?.cells[tile] !== undefined) return { panel: 'join', tile };
  return null;
}

/** Where `tap`'s item sits on `panel` now, or null when that panel is no longer up or lost the item. */
export function tappedIndex(panel: Panel | null, tap: PanelTap): number | null {
  if (panel?.id !== tap.panel || !('item' in tap)) return null;
  const index = panel.items.findIndex((item) => item.id === tap.item);
  return index < 0 ? null : index;
}
