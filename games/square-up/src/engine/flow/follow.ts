/** Carries out a `Route`: the one place a menu choice turns into a change of screen, run or settings. */
import { type FlowState, settingsOf, writeSettings } from './flow-state.ts';
import { openMenu } from './menus.ts';
import type { Route } from './navigation.ts';
import { nextLevel, resumeRun, retryRun, startRun } from './run-flow.ts';
import { changeSettings } from './settings-flow.ts';
import { finishTutorial, startTutorial } from './tutorial-flow.ts';

/** Does what `route` says. Picking a difficulty also saves it as the player's pick. */
export function followRoute(state: FlowState, route: Route): void {
  switch (route.to) {
    case 'menu':
      openMenu(state, route.panel);
      break;
    case 'tutorial':
      startTutorial(state);
      break;
    case 'skipTutorial':
      finishTutorial(state);
      break;
    case 'play':
      writeSettings(state, { ...settingsOf(state), difficulty: route.difficulty });
      startRun(state, route.difficulty);
      break;
    case 'retry':
      retryRun(state);
      break;
    case 'next':
      nextLevel(state);
      break;
    case 'resume':
      resumeRun(state);
      break;
    case 'settings':
      changeSettings(state, route.settings);
      break;
    case 'none':
      break;
  }
}
