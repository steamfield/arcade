import { KICK_SILENCE_MS } from '@arcade/api/protocol';
import { roomLink } from '@arcade/online';
import { createRoomTransport, setRoomInAddressBar, shareLink } from '@arcade/online/browser';
import type { GameContext } from '@arcade/shell';
import { BUILD_ID } from '../build-id.ts';
import { isTouchScreen } from '../touch.ts';
import type { OnlinePorts } from './flow.ts';

/**
 * The real ports for this page. In test mode a race's seed is the page's `?seed=`, so a run
 * repeats, and nobody is ever kicked, since a test page stalls whenever the harness stops advancing it.
 */
export function pagePorts(ctx: GameContext): OnlinePorts {
  const transport = createRoomTransport();
  return {
    connect: (code) => transport.connectToRoom(code, BUILD_ID),
    createRoom: transport.createRoom,
    quotaBlockedUntil: transport.quotaBlockedUntil,
    shareLink: (code) => shareLink(roomLink(window.location.href, code), 'Race me in Rush Racers', isTouchScreen()),
    setRoomInUrl: setRoomInAddressBar,
    seed: () => (ctx.params.testMode ? ctx.params.seed >>> 0 : randomSeed()),
    kickAfterMs: ctx.params.testMode ? null : KICK_SILENCE_MS,
  };
}

/** A random 32-bit race seed. */
function randomSeed(): number {
  return crypto.getRandomValues(new Uint32Array(1))[0] ?? 0;
}
