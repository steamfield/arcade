/**
 * The page side of online play: the room service over WebSocket and fetch, the share sheet and
 * clipboard, and match seeds. The only online module in the engine that touches the browser; the
 * flow gets these as `OnlinePorts` and stays free of the DOM.
 */
import type { GameContext } from '@arcade/shell';
import { createRoomTransport } from '../../net/transport/websocket.ts';
import { BUILD_ID } from '../build-id.ts';
import type { LinkShared, OnlinePorts } from './ports.ts';
import { roomLink } from './room-link.ts';

/** The real ports for this page. In test mode a match's seed is the page's `?seed=`, so a run repeats. */
export function pagePorts(ctx: GameContext): OnlinePorts {
  const transport = createRoomTransport();
  return {
    connect: (code) => transport.connectToRoom(code, BUILD_ID),
    createRoom: transport.createRoom,
    shareLink: (code) => shareLink(roomLink(window.location.href, code)),
    seed: () => (ctx.params.testMode ? ctx.params.seed >>> 0 : randomSeed()),
  };
}

/** True on a device whose main pointer is a finger. */
function isTouchScreen(): boolean {
  return window.matchMedia('(pointer: coarse)').matches;
}

/**
 * Opens the system share sheet with `url` on a touch screen whose browser has one, so a phone can
 * send it straight to a chat; anywhere else, or when the sheet can't open, copies it instead.
 */
async function shareLink(url: string): Promise<LinkShared> {
  if (isTouchScreen() && navigator.canShare?.({ url })) {
    try {
      await navigator.share({ title: 'Play me at Square Up', url });
      return 'shared';
    } catch (error) {
      // AbortError is the player closing the sheet; anything else falls back to the clipboard.
      if (error instanceof DOMException && error.name === 'AbortError') return 'dismissed';
    }
  }
  return (await copyText(url)) ? 'copied' : 'failed';
}

/** Writes `text` to the clipboard; false when the browser has no clipboard or refuses (no permission, page not focused). */
async function copyText(text: string): Promise<boolean> {
  if (!navigator.clipboard) return false;
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    // A refusal is the player's browser saying no; the flow shows it as a notice, and there is nothing to report.
    return false;
  }
}

/** A random 32-bit match seed. */
function randomSeed(): number {
  return crypto.getRandomValues(new Uint32Array(1))[0] ?? 0;
}
