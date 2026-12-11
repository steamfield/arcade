/**
 * Every sentence online play shows: on the online and room panels while something is on its way,
 * and on the title after online play ended. Lower case, like every label, and one short line.
 */

import type { LinkShared } from '@arcade/online/browser';
import type { ClientCloseReason } from '../../net/contracts.ts';

export const NOTICES = {
  creating: 'creating a room...',
  unavailable: 'rooms are unavailable right now',
  quota: 'online play is full for today',
  wrongRoomVersion: 'that code is for another game or version',
  outOfSync: 'the boards went out of sync',
  rivalLeft: 'your rival left',
  rivalAway: "rival's tab is hidden",
} as const;

/** What the title says after the connection ended for `reason`; null when the player left on purpose. */
const CLOSED_NOTICES: Readonly<Record<ClientCloseReason, string | null>> = {
  left: null,
  full: 'this room is full',
  version: 'your game is a different version: reload',
  'unknown-room': 'no room has that code',
  kicked: 'you were dropped from the room',
  unavailable: NOTICES.unavailable,
  quota: NOTICES.quota,
  lost: 'the connection was lost',
};

/** The title's sentence after a connection ended for `reason` (null reads as lost). */
export function closedNotice(reason: ClientCloseReason | null): string | null {
  return CLOSED_NOTICES[reason ?? 'lost'];
}

/** The room panel's sentence for each way sharing a link can go; closing the share sheet says nothing. */
export const LINK_NOTICES: Readonly<Record<LinkShared, string | null>> = {
  copied: 'link copied: paste it to your friend',
  shared: 'link shared',
  dismissed: null,
  failed: 'could not copy: read them the code',
};
