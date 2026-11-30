/**
 * A solo run on the play scene: starting it, stepping its match with the player's intent,
 * pausing, the results panels after a level ends, and moving on to the next level.
 */

import { recordBest } from '../../logic/best.ts';
import { type DifficultyId, difficulty } from '../../logic/difficulty.ts';
import { createMatch, type Match, nextGame, stepMatch } from '../../logic/match.ts';
import { mixSeed } from '../../logic/seeds.ts';
import type { Intent } from '../../logic/types.ts';
import * as panels from '../panels.ts';
import { applyBoardSetup } from './board-setups.ts';
import { type FlowState, saveDataOf, settingsOf, writeSave } from './flow-state.ts';
import { showResultPanel } from './panel-hold.ts';
import { countTick } from './run-stats.ts';
import { advanceEnding, createSoloRun, type RunEnding, runResult, type SoloRun, startNextLevel } from './solo-run.ts';
import { trackFor } from './sound-policy.ts';

/** Builds a solo match at `id` (with the `?setup=` board when there is one) and shows the play scene. */
export function startRun(state: FlowState, id: DifficultyId): void {
  const settings = settingsOf(state);
  const { level, speed } = difficulty(id);
  state.tutorial = null;
  state.tutorialShown = null;
  state.match = createMatch(
    {
      mode: 'solo',
      seed: mixSeed(state.seed, state.runs++),
      pace: settings.pace,
      seats: [{ level, speed }],
      winsNeeded: 1,
      evenItOut: false,
    },
    state.events,
  );
  if (state.setup) applyBoardSetup(state.match, state.setup);
  state.run = createSoloRun(id);
  state.panel = null;
  state.effects.push({ type: 'track', track: trackFor(settings) }, { type: 'show', scene: 'play', restart: true });
}

/**
 * One tick of a run with no panel up: `pause` opens the pause panel, otherwise the match steps
 * with `intent` and, once the level has ended and its wait has run out, the results panel opens.
 */
export function tickRun(state: FlowState, pause: boolean, intent: () => Intent): void {
  const { match, run } = state;
  if (!match || !run || state.panel) return;
  if (pause) {
    pauseRun(state);
    return;
  }
  if (match.status === 'playing') {
    stepMatch(match, [intent()]);
    countTick(run.stats);
  }
  const ending = advanceEnding(run, match);
  if (ending) showResult(state, run, match, ending);
}

/** Opens the pause panel when a solo run's or versus match is playing; otherwise nothing happens. */
export function pauseRun(state: FlowState): void {
  const inPlay = state.run !== null || state.versus !== null;
  if (inPlay && !state.panel && state.match?.status === 'playing') state.panel = panels.pausePanel();
}

/** Closes the pause panel. */
export function resumeRun(state: FlowState): void {
  if (state.panel?.id === 'pause') state.panel = null;
}

/** From the level-clear panel: the match's next level, the score kept. */
export function nextLevel(state: FlowState): void {
  if (!state.match || !state.run) return;
  nextGame(state.match);
  startNextLevel(state.run);
  state.panel = null;
}

/** A new run at the current run's difficulty, or the saved one when there is no run. */
export function retryRun(state: FlowState): void {
  startRun(state, state.run?.difficulty ?? settingsOf(state).difficulty);
}

/** Shows a results panel. Game over records the best and writes the save once. */
function showResult(state: FlowState, run: SoloRun, match: Match, ending: RunEnding): void {
  if (ending === 'levelClear') {
    showResultPanel(state, panels.levelClearPanel(runResult(run, match, 'level')));
    return;
  }
  const result = runResult(run, match, 'run');
  const recorded = recordBest(saveDataOf(state), result);
  writeSave(state, recorded.save);
  const best = recorded.save.solo.best[run.difficulty] ?? null;
  showResultPanel(state, panels.gameOverPanel(result, best, recorded.isBest));
}
