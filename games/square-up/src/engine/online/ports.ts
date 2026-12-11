/**
 * What online play needs from the page: the room service, the clipboard or share sheet, and a
 * seed. `page-ports.ts` builds the real ones; tests build them over `createMemoryRoom`. The flow
 * reaches the network only through these.
 */
import type { RoomConnection } from '@arcade/online';
import type { CreateRoomResult, LinkShared } from '@arcade/online/browser';

/** The page's side of online play. */
export interface OnlinePorts {
  /** Opens a connection to room `code`. */
  connect(code: string): RoomConnection;
  /** Asks the room service for a new room; never rejects. */
  createRoom(): Promise<CreateRoomResult>;
  /** Shares room `code`'s link: the share sheet on a touch screen that has one, else the clipboard. */
  shareLink(code: string): Promise<LinkShared>;
  /** Whether the touch share sheet can take this room's invite link. */
  canShareLink(code: string): boolean;
  /** Replaces the room code in the address bar, or removes it when leaving. */
  setRoomInUrl(code: string | null): void;
  /** A seed for a match this browser starts as host. */
  seed(): number;
}

/** Ports for a page with no room service: every room request answers `unavailable`. */
export const OFFLINE_PORTS: OnlinePorts = {
  connect: () => {
    const events = [{ kind: 'closed', reason: 'unavailable' } as const];
    return { send() {}, poll: () => events.splice(0), close() {} };
  },
  createRoom: async () => ({ ok: false, reason: 'unavailable' }),
  shareLink: async () => 'failed',
  canShareLink: () => false,
  setRoomInUrl() {},
  seed: () => 0,
};
