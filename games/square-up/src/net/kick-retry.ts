/**
 * When the client asks the room to remove an opponent. The room honours a `kick` only once the
 * target has sent no binary for 5 seconds, so a refused kick is sent again every
 * `KICK_RESEND_TICKS` while the session still wants it, and a new game starts the count afresh.
 */

/** Ticks between two kicks for the same game. */
export const KICK_RESEND_TICKS = 300;

/** The last kick sent: the session's game at the time and the client tick it went out on. */
export interface SentKick {
  game: number;
  tick: number;
}

/** True when a kick should go out now: none yet this game, or the last one is `KICK_RESEND_TICKS` old. */
export function kickDue(last: SentKick | null, game: number, tick: number): boolean {
  return last === null || last.game !== game || tick - last.tick >= KICK_RESEND_TICKS;
}
