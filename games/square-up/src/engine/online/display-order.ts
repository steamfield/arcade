/**
 * Which board goes where on screen. The match keeps global seat numbers (online the host is seat
 * 0 on both browsers), but each player sees their own board on the left, and large on a phone.
 * The play scene hands its views a match and events re-indexed into display slots, so every view
 * keeps drawing "slot 0 on the left" and none of them needs to know about seats. Pure.
 */
import type { GameEvent } from '../../logic/events.ts';
import type { Match } from '../../logic/match.ts';
import type { SeatInfo } from '../seats.ts';

/** For each display slot, left to right, the match seat drawn there. */
export type DisplayOrder = readonly number[];

/** The local player's board first when the other is a remote replica; otherwise seat order. */
export function displayOrder(seats: readonly SeatInfo[]): DisplayOrder {
  const order = seats.map((_, seat) => seat);
  if (!seats.some((seat) => seat.kind === 'remote')) return order;
  return [
    ...order.filter((seat) => seats[seat]?.kind !== 'remote'),
    ...order.filter((seat) => seats[seat]?.kind === 'remote'),
  ];
}

/** True when the order is seat order, so nothing needs re-indexing. */
function isIdentity(order: DisplayOrder): boolean {
  return order.every((seat, slot) => seat === slot);
}

/** `values`, indexed by seat, put in display order. */
export function inDisplayOrder<T>(values: readonly T[], order: DisplayOrder): T[] {
  return order.flatMap((seat) => (seat < values.length ? [values[seat] as T] : []));
}

/** A view of `match` whose per-seat arrays are in display order. The same object when nothing moves. */
export function displayedMatch(match: Match, order: DisplayOrder): Match {
  if (isIdentity(order)) return match;
  return {
    ...match,
    seats: inDisplayOrder(match.seats, order),
    handicaps: inDisplayOrder(match.handicaps, order),
    wins: inDisplayOrder(match.wins, order),
  };
}

/** `events` with each seat replaced by its display slot. The same array when nothing moves. */
export function displayedEvents(events: readonly GameEvent[], order: DisplayOrder): readonly GameEvent[] {
  if (isIdentity(order)) return events;
  return events.map((event) => ({ ...event, seat: Math.max(0, order.indexOf(event.seat)) }));
}
