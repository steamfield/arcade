import { withRoomParam } from './room-link.ts';

export { type CreateRoomResult, createRoomTransport, DEAD_AFTER_PINGS, PING_EVERY_MS } from './websocket.ts';

/** How sharing a room's link went. */
export type LinkShared = 'copied' | 'shared' | 'dismissed' | 'failed';

/**
 * Opens the share sheet on a touch screen and falls back to the clipboard if the sheet cannot open.
 * Games that force touch controls can pass their own touch setting.
 */
export async function shareLink(
  url: string,
  title: string,
  touchScreen = window.matchMedia('(pointer: coarse)').matches,
): Promise<LinkShared> {
  if (touchScreen && navigator.canShare?.({ url })) {
    try {
      await navigator.share({ title, url });
      return 'shared';
    } catch (error) {
      if (error instanceof DOMException && error.name === 'AbortError') return 'dismissed';
    }
  }
  if (!navigator.clipboard) return 'failed';
  try {
    await navigator.clipboard.writeText(url);
    return 'copied';
  } catch {
    return 'failed';
  }
}

/** Replaces the room query param on the current history entry. */
export function setRoomInAddressBar(code: string | null): void {
  const search = withRoomParam(location.search, code);
  if (search === location.search) return;
  const url = new URL(location.href);
  url.search = search;
  history.replaceState(history.state, '', url);
}
