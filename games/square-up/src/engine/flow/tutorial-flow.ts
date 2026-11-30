/**
 * The first-board tutorial on the play scene: its match runs under the tutorial's own rules and
 * its prompt shows as a strip. Finishing or skipping it marks it seen and opens the difficulty pick.
 */
import { createTutorial, stepTutorial } from '../../logic/tutorial.ts';
import type { Intent } from '../../logic/types.ts';
import * as panels from '../panels.ts';
import { type FlowState, settingsOf, showPlayScene, writeSettings } from './flow-state.ts';
import { openMenu } from './menus.ts';
import { startPanelHold } from './panel-hold.ts';

/** Starts the tutorial at its first step on the play scene, with the saved track playing. */
export function startTutorial(state: FlowState): void {
  showPlayScene(state);
  state.tutorial = createTutorial(state.events);
  state.match = state.tutorial.match;
  showStep(state);
}

/**
 * One tick of the tutorial. `skip` (Enter, Space, Escape or a tap; the turn buttons turn the pair
 * here) ends it; otherwise it steps with `intent`, ending when it reaches `done`.
 */
export function tickTutorial(state: FlowState, skip: boolean, intent: () => Intent): void {
  const { tutorial } = state;
  if (!tutorial) return;
  if (skip) {
    finishTutorial(state);
    return;
  }
  stepTutorial(tutorial, intent());
  if (tutorial.step.id === 'done') finishTutorial(state);
  else if (tutorial.step.id !== state.tutorialShown) showStep(state);
}

/**
 * Ends the tutorial, finished or skipped: it is saved as seen and the difficulty pick opens with
 * the panel hold, so the turn press that ended the last step doesn't pick a difficulty too.
 */
export function finishTutorial(state: FlowState): void {
  const settings = settingsOf(state);
  if (!settings.tutorialSeen) writeSettings(state, { ...settings, tutorialSeen: true });
  openMenu(state, 'difficulty');
  startPanelHold(state);
}

function showStep(state: FlowState): void {
  if (!state.tutorial) return;
  state.tutorialShown = state.tutorial.step.id;
  state.panel = panels.tutorialPanel(state.tutorial.step);
}
