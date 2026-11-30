/**
 * Who steers each seat of a versus match and the intent each one gives on a tick: a human seat
 * from its key set, the cpu seat from its bot. The bot is seeded from the match seed and the game,
 * so the same seed replays the same match.
 */
import { BOT_SKILLS, type Bot, type BotSkill, botIntent, createBot } from '../../logic/bot.ts';
import type { Match } from '../../logic/match.ts';
import { mixSeed } from '../../logic/seeds.ts';
import { type Intent, NO_INTENT } from '../../logic/types.ts';
import type { KeySet } from './read-input.ts';
import type { VersusPicks } from './versus-setup.ts';

/** How one seat is steered. */
export type SeatControl = { kind: 'keys'; keys: KeySet } | { kind: 'cpu'; bot: Bot };

/** Keeps bot seeds apart from the match's board, sequence and junk streams. */
const BOT_STREAM = 200;

/**
 * The controls for the match's current game. Versus cpu: you on either key set, the cpu on a bot
 * at the picked skill (a demo puts a bot on seat 0 as well). Local: the alt set (W A S D) for seat 0 on the left, the main set for seat 1.
 *
 * @throws {Error} When `picks.skill` is not one of the bot's skills.
 */
export function seatControls(picks: VersusPicks, match: Match): SeatControl[] {
  if (picks.kind === 'local') {
    return [
      { kind: 'keys', keys: 'alt' },
      { kind: 'keys', keys: 'main' },
    ];
  }
  const skill = BOT_SKILLS[picks.skill - 1];
  if (!skill) throw new Error(`seatControls: no cpu skill ${picks.skill}; skills are 1 to ${BOT_SKILLS.length}`);
  const bot = (seat: number, botSkill: BotSkill): SeatControl => ({
    kind: 'cpu',
    bot: createBot(botSkill, mixSeed(match.config.seed, match.game, BOT_STREAM + seat)),
  });
  // A demo's seat 0 plays one skill lower, so the two boards play differently.
  const demoSkill = BOT_SKILLS[Math.max(0, picks.skill - 2)] as BotSkill;
  return [picks.demo ? bot(0, demoSkill) : { kind: 'keys', keys: 'any' }, bot(1, skill)];
}

/** One intent per seat for this tick, reading keys through `read`. */
export function seatIntents(match: Match, controls: readonly SeatControl[], read: (keys: KeySet) => Intent): Intent[] {
  return match.seats.map((playfield, seat) => {
    const control = controls[seat];
    if (!control) return NO_INTENT;
    return control.kind === 'cpu' ? botIntent(control.bot, playfield) : read(control.keys);
  });
}
