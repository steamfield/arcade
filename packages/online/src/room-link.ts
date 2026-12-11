/**
 * Room links: the `?room=<code>` a player shares, read back when a friend opens it. Plain string
 * work, no DOM, so the runtime and its tests use it alike.
 */
import { isRoomCode } from '@arcade/api/protocol';

// Both Node and browsers provide these URL primitives. Declare the subset used here locally so
// importing the package entry does not bring browser or Node globals into a logic-only typecheck.
interface SearchParams {
  get(name: string): string | null;
  getAll(name: string): string[];
  set(name: string, value: string): void;
  delete(name: string): void;
  toString(): string;
}

declare const URLSearchParams: new (search: string) => SearchParams;
declare const URL: {
  canParse(href: string): boolean;
  new (href: string): { search: string; hash: string; searchParams: SearchParams; toString(): string };
};

/** What a page's query says about a room. */
type RoomLinkParam =
  /** No `?room=`. */
  | { kind: 'none' }
  /** A well-formed code, upper-cased. */
  | { kind: 'room'; code: string }
  /** A `?room=` that is not a room code, as given. */
  | { kind: 'invalid'; value: string };

/** The room `search` (a `location.search`) names. Codes are read case-insensitively, since people retype links. */
export function roomLinkParam(search: string): RoomLinkParam {
  const value = new URLSearchParams(search).get('room');
  if (value === null) return { kind: 'none' };
  const code = value.trim().toUpperCase();
  return isRoomCode(code) ? { kind: 'room', code } : { kind: 'invalid', value };
}

/** The link that opens room `code` on the page at `href`: the same page with only `?room=` in its query. */
export function roomLink(href: string, code: string): string {
  const url = new URL(href);
  url.search = '';
  url.hash = '';
  url.searchParams.set('room', code);
  return url.toString();
}

/** Sets or removes the room parameter, preserving the order of the other params. */
export function withRoomParam(search: string, code: string | null): string {
  const params = new URLSearchParams(search);
  const rooms = params.getAll('room');
  if (code === null) {
    if (rooms.length === 0) return search;
    params.delete('room');
  } else {
    if (rooms.length === 1 && rooms[0] === code) return search;
    params.set('room', code);
  }
  const query = params.toString();
  return query ? `?${query}` : '';
}

/** Reads a room code from a pasted absolute URL. */
export function pastedRoomCode(text: string): string | null {
  const href = text.trim();
  if (!URL.canParse(href)) return null;
  const param = roomLinkParam(new URL(href).search);
  return param.kind === 'room' ? param.code : null;
}
