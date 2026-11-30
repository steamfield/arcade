/**
 * Where `?scene=play` starts: a solo run at the saved difficulty, or with `?mode=cpu` or
 * `?mode=local` a versus match (`&skill=1..5` picks the cpu's skill), or with `?mode=demo` versus cpu
 * with the cpu on both boards. Like `?scene=`, these work
 * outside debug and test mode. An unknown mode or skill is warned about and left out, and a touch
 * device asking for `local` (two people on one keyboard it doesn't have) gets versus cpu instead.
 */
import type { Logger } from '@arcade/core';
import { BOT_SKILLS } from '../../logic/bot.ts';
import { type FlowState, settingsOf } from './flow-state.ts';
import { startRun } from './run-flow.ts';
import { launchVersus } from './versus-flow.ts';
import { isSkill, type VersusKind } from './versus-setup.ts';

/** What `?mode=` and `?skill=` ask for. */
export interface PlayLaunch {
  mode: 'solo' | 'demo' | VersusKind;
  /** The cpu skill to play against, or null for the session's pick. */
  skill: number | null;
}

const MODES: readonly PlayLaunch['mode'][] = ['solo', 'cpu', 'local', 'demo'];

/** The launch `search` (a `location.search` string) asks for, warning about values it can't use. */
export function playLaunchFor(search: string, log: Logger, touch: boolean): PlayLaunch {
  const query = new URLSearchParams(search);
  const modeParam = query.get('mode');
  const mode = MODES.find((candidate) => candidate === modeParam);
  if (modeParam !== null && !mode) log.warn(`unknown ?mode=${modeParam}; valid modes: ${MODES.join(', ')}`);
  const skillParam = query.get('skill');
  const skill = skillParam === null ? null : Number(skillParam);
  const validSkill = skill !== null && isSkill(skill);
  if (skillParam !== null && !validSkill) log.warn(`unknown ?skill=${skillParam}; use 1 to ${BOT_SKILLS.length}`);
  const noKeyboard = mode === 'local' && touch;
  if (noKeyboard) log.warn('?mode=local needs a keyboard for two players; this touch device gets versus cpu');
  return { mode: noKeyboard ? 'cpu' : (mode ?? 'solo'), skill: validSkill ? skill : null };
}

/** Starts the play scene the way `launch` says. */
export function startPlay(state: FlowState, launch: PlayLaunch): void {
  if (launch.mode === 'solo') startRun(state, settingsOf(state).difficulty);
  else if (launch.mode === 'demo') launchVersus(state, 'cpu', launch.skill, true);
  else launchVersus(state, launch.mode, launch.skill);
}
