/**
 * Showing a `?stage=` capture: its frozen match, seats and panel on its scene, built fresh, with
 * the music a run or a menu would have. The stage itself lives in `capture-stages.ts`.
 */
import { type StageName, stagedMatch, stagedPanel, stagedSeats } from '../capture-stages.ts';
import { type FlowState, showMenuScene, showPlayScene } from './flow-state.ts';

/** Puts `stage`'s match, seats and panel in place and queues its scene. */
export function showStage(state: FlowState, stage: StageName): void {
  const staged = stagedPanel(stage, state.touch);
  if (staged.scene === 'play') showPlayScene(state);
  else showMenuScene(state, true);
  state.match = stagedMatch(stage, state.events);
  state.seats = stagedSeats(stage);
  state.panel = staged.panel;
}
