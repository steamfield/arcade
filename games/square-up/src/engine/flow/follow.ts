/** Carries out a `Route`: the one place a menu choice turns into a change of screen, run or settings. */
import { type FlowState, settingsOf, writeSettings } from './flow-state.ts';
import { openMenu } from './menus.ts';
import type { Route } from './navigation.ts';
import { openOnlineMenu } from './online-flow.ts';
import { nextLevel, resumeRun, retryRun, startRun } from './run-flow.ts';
import { changeSettings } from './settings-flow.ts';
import { finishTutorial, startTutorial } from './tutorial-flow.ts';
import { changePicks, changeSetup, nextVersusGame, openVersusSetup, rematch, startVersus } from './versus-flow.ts';

/**
 * Does what `route` says. Picking a difficulty also saves it as the player's pick when it changed;
 * versus picks are never saved.
 */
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
      if (settingsOf(state).difficulty !== route.difficulty) {
        writeSettings(state, { ...settingsOf(state), difficulty: route.difficulty });
      }
      startRun(state, route.difficulty);
      break;
    case 'retry':
      if (state.versus) rematch(state);
      else retryRun(state);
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
    case 'versusSetup':
      openVersusSetup(state, route.kind);
      break;
    case 'picks':
      changePicks(state, route.picks);
      break;
    case 'startVersus':
      if (state.picks) startVersus(state, state.picks);
      break;
    case 'nextGame':
      nextVersusGame(state);
      break;
    case 'rematch':
      rematch(state);
      break;
    case 'changeSetup':
      changeSetup(state);
      break;
    case 'online':
      openOnlineMenu(state);
      break;
    case 'none':
      break;
  }
}
