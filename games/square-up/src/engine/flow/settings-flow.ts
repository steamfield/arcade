/**
 * A settings change: it is saved at once and reaches whatever it affects. A new track starts
 * playing when a match is on screen (music stops on the menus), muting follows sound and music, and a palette or motion change restyles the touch
 * controls and rebuilds the current scene so its views pick it up.
 */
import type { Settings } from '../../logic/save.ts';
import * as panels from '../panels.ts';
import { type FlowState, settingsOf, writeSettings } from './flow-state.ts';
import { mutedFor, trackFor } from './sound-policy.ts';

/** Applies `next` as the player's settings, keeping the settings panel's cursor where it was. */
export function changeSettings(state: FlowState, next: Settings): void {
  const before = settingsOf(state);
  writeSettings(state, next);
  if (state.panel?.id === 'settings') state.panel = { ...panels.settingsPanel(next), cursor: state.panel.cursor };
  if (before.track !== next.track && state.match) state.effects.push({ type: 'track', track: trackFor(next) });
  if (mutedFor(before) !== mutedFor(next)) state.effects.push({ type: 'mute', muted: mutedFor(next) });
  if (before.highContrast !== next.highContrast || before.reducedMotion !== next.reducedMotion) {
    state.effects.push({ type: 'restyle', settings: next }, { type: 'rebuild' });
  }
}
