/**
 * The first-board tutorial on the play scene: its match runs under the tutorial's own rules and
 * its prompt shows as a strip. Finishing or skipping it marks it seen and opens the difficulty pick.
 */
import { createTutorial, stepTutorial } from '../../logic/tutorial.ts';
import type { Intent } from '../../logic/types.ts';
import * as panels from '../panels.ts';
import { type FlowState, settingsOf, writeSettings } from './flow-state.ts';
import { openMenu } from './menus.ts';
import { trackFor } from './sound-policy.ts';

/** Starts the tutorial at its first step on the play scene, with the saved track playing. */
export function startTutorial(state: FlowState): void {
  state.run = null;
  state.tutorial = createTutorial(state.events);
  state.match = state.tutorial.match;
  showStep(state);
  state.effects.push(
    { type: 'track', track: trackFor(settingsOf(state)) },
    { type: 'show', scene: 'play', restart: true },
  );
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

/** Ends the tutorial, finished or skipped: it is saved as seen and the difficulty pick opens. */
export function finishTutorial(state: FlowState): void {
  const settings = settingsOf(state);
  if (!settings.tutorialSeen) writeSettings(state, { ...settings, tutorialSeen: true });
  openMenu(state, 'difficulty');
}

function showStep(state: FlowState): void {
  if (!state.tutorial) return;
  state.tutorialShown = state.tutorial.step.id;
  state.panel = panels.tutorialPanel(state.tutorial.step);
}
