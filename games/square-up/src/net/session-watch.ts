/**
 * The tick counters a session keeps during an online game, as pure functions over a `Watch`:
 * how long the opponent's tab has been hidden or nothing has been heard from them (either lets a
 * side that has sent nothing claim the game), how long an answer they owe has been outstanding
 * (which asks for a kick), and how long since this side last sent a frame (which sends a
 * watermark). Each function returns a new `Watch`; the session decides what to do with it.
 */
import type { ClaimReason } from './messages.ts';

/** Ticks with no other frame sent before a watermark goes out. */
export const WATERMARK_TICKS = 120;
/** Ticks the opponent's tab may stay hidden during a game before the game is claimed. */
export const AWAY_CLAIM_TICKS = 180;
/** Ticks with no frame from the opponent during a game before the game is claimed. */
export const SILENT_CLAIM_TICKS = 480;
/**
 * Ticks a claim, a finish the opponent is overdue to answer, or a `next` owed after a claim win
 * may wait before the session asks for the opponent to be removed.
 */
export const KICK_AFTER_TICKS = 300;

/** The counters, all in ticks. */
export interface Watch {
  /** Since this side last sent a frame. */
  quietTicks: number;
  /** Since a frame last arrived from the opponent. */
  silentTicks: number;
  /** The opponent's tab has been hidden, since it was last shown. */
  awayTicks: number;
  /** Spent waiting for an answer the opponent owes. */
  owedTicks: number;
}

/** The counters every game starts from. */
export const FRESH_WATCH: Watch = { quietTicks: 0, silentTicks: 0, awayTicks: 0, owedTicks: 0 };

/** One more tick in which this side may not have sent a frame; a sent frame resets it. */
export function quietTick(watch: Watch): Watch {
  return { ...watch, quietTicks: watch.quietTicks + 1 };
}

/** One more tick of not hearing from the opponent, and of their tab being hidden when it is. */
export function opponentTick(watch: Watch, opponentAway: boolean): Watch {
  return {
    ...watch,
    silentTicks: watch.silentTicks + 1,
    awayTicks: opponentAway ? watch.awayTicks + 1 : watch.awayTicks,
  };
}

/** Why the game can be claimed now (hidden too long wins over silent too long), or null while it cannot. */
export function overdueClaim(watch: Watch): ClaimReason | null {
  if (watch.awayTicks >= AWAY_CLAIM_TICKS) return 'away';
  if (watch.silentTicks >= SILENT_CLAIM_TICKS) return 'silent';
  return null;
}

/** One tick of waiting on an answer when `owed`, or the count reset when nothing is owed. */
export function oweTick(watch: Watch, owed: boolean): Watch {
  return { ...watch, owedTicks: owed ? watch.owedTicks + 1 : 0 };
}

/** True once an owed answer has waited `KICK_AFTER_TICKS`. */
export function kickDue(watch: Watch): boolean {
  return watch.owedTicks >= KICK_AFTER_TICKS;
}

/** True once this side has sent no frame for `WATERMARK_TICKS`. */
export function watermarkDue(watch: Watch): boolean {
  return watch.quietTicks >= WATERMARK_TICKS;
}

/** This side sent a frame. */
export function sentFrame(watch: Watch): Watch {
  return { ...watch, quietTicks: 0 };
}

/** A frame arrived from the opponent. */
export function heardFrame(watch: Watch): Watch {
  return { ...watch, silentTicks: 0 };
}

/** The opponent's tab was shown again, so its hidden time starts over. */
export function opponentShown(watch: Watch): Watch {
  return { ...watch, awayTicks: 0 };
}
