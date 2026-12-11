/**
 * What versus online keeps between ticks: the client of the room in use, the room's code, the
 * sentence the online panels show, the two requests to the page whose answers arrive between
 * ticks, and where the match's result panel is in its wait. Pure data; `online-flow.ts` changes it.
 */

import { type CodeEntry, createCodeEntry } from '@arcade/online';
import type { CreateRoomResult, LinkShared } from '@arcade/online/browser';
import type { OnlineClient } from '../../net/contracts.ts';
import { createPending, type Pending } from '../online/pending.ts';

/** Versus online from its first panel until the player leaves it. */
export interface OnlineState {
  /** The room's client, closed or open; null on the online panel before a room is joined. */
  client: OnlineClient | null;
  /** The room's code once one is joined. */
  code: string | null;
  /** The connection was opened from code entry or an invite link. */
  joiningByCode: boolean;
  canShare: boolean;
  /** What the player has entered on the join panel. */
  entry: CodeEntry;
  /** The sentence the online or room panel shows, or null. */
  message: string | null;
  /** Creating a room, answered on a later tick. */
  readonly creation: Pending<CreateRoomResult>;
  /** Copying or sharing the room's link, answered on a later tick. */
  readonly copy: Pending<LinkShared>;
  /** Ticks left before a finished game's panel opens; null while a game is played. */
  wait: number | null;
  /** The session's game the play scene is on, so the next game's start is noticed. */
  game: number;
}

/** Online play with no room yet. */
export function createOnlineState(): OnlineState {
  return {
    client: null,
    code: null,
    joiningByCode: false,
    canShare: false,
    entry: createCodeEntry(),
    message: null,
    creation: createPending(),
    copy: createPending(),
    wait: null,
    game: 0,
  };
}

/** True while a request to the page has not answered; the game is not idle meanwhile. */
export function onlineBusy(online: OnlineState | null): boolean {
  return online !== null && (online.creation.waiting || online.copy.waiting);
}
