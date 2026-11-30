/**
 * Where a tick's events go once logic and flow have run: the solo run's stats count them, and the
 * audio hears the ones a person at this screen should (with sound on) and follows the stack and
 * chain of the board they steer.
 */
import type { AudioPort } from '../audio/index.ts';
import { type FlowState, settingsOf } from './flow-state.ts';
import { countEvents } from './run-stats.ts';
import { gameEvents, type RuntimeEvent } from './runtime-events.ts';
import { heardEvents, stackDanger } from './sound-policy.ts';

/**
 * Passes `events` (one tick's, engine events included) to the run's stats and the audio. With no
 * human seat (a demo) the music's intensity is left where it was.
 */
export function feedEvents(state: FlowState, events: readonly RuntimeEvent[], audio: AudioPort): void {
  const logicEvents = gameEvents(events);
  if (state.run) countEvents(state.run.stats, logicEvents);
  const heard = heardEvents(logicEvents, state.seats);
  if (heard.length > 0 && settingsOf(state).sound) audio.onEvents(heard);
  const seat = state.match?.seats[state.seats.findIndex((info) => info.kind === 'human')];
  if (seat) audio.setIntensity(seat.chain, stackDanger(seat.grid));
}
