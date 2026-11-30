/**
 * Versus cpu and versus on one device: the setup panel, starting a first-to-3 match from its
 * picks, stepping both seats each tick, the result panel after each game, the next game, match
 * over and the rematch. Nothing here is saved: no bests, no picks.
 */
import { createMatch, nextGame, stepMatch } from '../../logic/match.ts';
import { mixSeed } from '../../logic/seeds.ts';
import type { Intent } from '../../logic/types.ts';
import { applyBoardSetup } from './board-setups.ts';
import { clearPlay, type FlowState, settingsOf } from './flow-state.ts';
import { showResultPanel } from './panel-hold.ts';
import type { KeySet } from './read-input.ts';
import { pauseRun } from './run-flow.ts';
import { seatIntents } from './seat-intents.ts';
import { trackFor } from './sound-policy.ts';
import { gameResultPanel, matchOverPanel, versusSetupPanel } from './versus-panels.ts';
import { advanceEnding, createVersusRun, startNextVersusGame, versusResult } from './versus-run.ts';
import { defaultPicks, type VersusKind, type VersusPicks, versusHandicaps, versusSeats } from './versus-setup.ts';

/** Game wins that take a versus match. */
export const VERSUS_WINS_NEEDED = 3;

/** The session's picks switched to `kind` (never a demo), or first picks at the saved difficulty. */
function picksFor(state: FlowState, kind: VersusKind): VersusPicks {
  if (!state.picks) return defaultPicks(kind, settingsOf(state).difficulty);
  const { demo: _demo, ...picks } = state.picks;
  return { ...picks, kind };
}

/** Leaves any match and shows the setup panel for `kind` on the menu scene, with the music stopped. */
export function openVersusSetup(state: FlowState, kind: VersusKind): void {
  clearPlay(state);
  state.picks = picksFor(state, kind);
  state.panel = versusSetupPanel(state.picks);
  state.effects.push({ type: 'track', track: null }, { type: 'show', scene: 'menu', restart: false });
}

/** Back to the setup of the versus that just ended. */
export function changeSetup(state: FlowState): void {
  openVersusSetup(state, state.versus?.picks.kind ?? state.picks?.kind ?? 'cpu');
}

/** Makes `picks` the session's picks and redraws the setup panel with the cursor where it was. */
export function changePicks(state: FlowState, picks: VersusPicks): void {
  state.picks = picks;
  if (state.panel?.id === 'versusSetup') state.panel = { ...versusSetupPanel(picks), cursor: state.panel.cursor };
}

/**
 * Starts a first-to-3 match from `picks` on a new seed, at the saved pace, and shows the play
 * scene. A `?setup=` board shapes seat 0's board in every game.
 */
export function startVersus(state: FlowState, picks: VersusPicks): void {
  const settings = settingsOf(state);
  clearPlay(state);
  state.picks = picks;
  const match = createMatch(
    {
      mode: 'versus',
      seed: mixSeed(state.seed, state.runs++),
      pace: settings.pace,
      seats: versusHandicaps(picks),
      winsNeeded: VERSUS_WINS_NEEDED,
      evenItOut: picks.evenItOut,
    },
    state.events,
  );
  if (state.setup) applyBoardSetup(match, state.setup);
  state.match = match;
  state.seats = versusSeats(picks.kind);
  state.versus = createVersusRun(picks, match);
  state.panel = null;
  state.effects.push({ type: 'track', track: trackFor(settings) }, { type: 'show', scene: 'play', restart: true });
}

/** A versus of `kind` from the session's picks, or first picks at the saved difficulty, as `?mode=` launches it. */
export function launchVersus(state: FlowState, kind: VersusKind, skill: number | null, demo = false): void {
  const picks = picksFor(state, kind);
  startVersus(state, { ...picks, skill: skill ?? picks.skill, ...(demo ? { demo } : {}) });
}

/** A new match at 0 to 0 on a new seed, from the picks the last one started with. */
export function rematch(state: FlowState): void {
  const picks = state.versus?.picks ?? state.picks;
  if (picks) startVersus(state, picks);
}

/**
 * One tick of a versus match with no panel up: `pause` opens the pause panel, otherwise both seats
 * step, and once a game has ended and its wait has run out the result or match-over panel opens.
 */
export function tickVersus(state: FlowState, pause: boolean, read: (keys: KeySet) => Intent): void {
  const { match, versus } = state;
  if (!match || !versus || state.panel) return;
  if (pause) {
    pauseRun(state);
    return;
  }
  if (match.status === 'playing') stepMatch(match, seatIntents(match, versus.controls, read));
  if (!advanceEnding(versus, match.status !== 'playing')) return;
  const result = versusResult(match, state.seats);
  showResultPanel(state, match.status === 'over' ? matchOverPanel(result) : gameResultPanel(result));
}

/** From the result panel: the match's next game on new boards. */
export function nextVersusGame(state: FlowState): void {
  const { match, versus } = state;
  if (!match || !versus) return;
  nextGame(match);
  if (state.setup) applyBoardSetup(match, state.setup);
  startNextVersusGame(versus, match);
  state.panel = null;
}
