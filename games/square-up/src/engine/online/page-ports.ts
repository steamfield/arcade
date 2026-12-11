import { roomLink } from '@arcade/online';
import { createRoomTransport, setRoomInAddressBar, shareLink } from '@arcade/online/browser';
import type { GameContext } from '@arcade/shell';
import { BUILD_ID } from '../build-id.ts';
import type { OnlinePorts } from './ports.ts';

/** The real ports for this page. In test mode a match's seed is the page's `?seed=`, so a run repeats. */
export function pagePorts(ctx: GameContext): OnlinePorts {
  const transport = createRoomTransport();
  const invite = (code: string) => roomLink(window.location.href, code);
  const touch = () => !!ctx.container.querySelector('.arcade-touch');
  return {
    connect: (code) => transport.connectToRoom(code, BUILD_ID),
    createRoom: transport.createRoom,
    shareLink: (code) => shareLink(invite(code), 'Play me at Square Up', touch()),
    canShareLink: (code) => touch() && navigator.canShare?.({ url: invite(code) }) === true,
    setRoomInUrl: setRoomInAddressBar,
    seed: () => (ctx.params.testMode ? ctx.params.seed >>> 0 : randomSeed()),
  };
}

/** A random 32-bit match seed. */
function randomSeed(): number {
  return crypto.getRandomValues(new Uint32Array(1))[0] ?? 0;
}
