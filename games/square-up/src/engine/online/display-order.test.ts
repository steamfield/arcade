import { EventLog } from '@arcade/core';
import { describe, expect, it } from 'vitest';
import type { GameEvent } from '../../logic/events.ts';
import { createMatch } from '../../logic/match.ts';
import { versusSeats } from '../flow/versus-setup.ts';
import { onlineSeats } from '../seats.ts';
import { displayedEvents, displayedMatch, displayOrder } from './display-order.ts';

/** A versus match whose seats start on different levels, so each board can be told apart. */
function twoLevelMatch() {
  return createMatch(
    {
      mode: 'versus',
      seed: 5,
      pace: 'classic',
      seats: [
        { level: 1, speed: 'low' },
        { level: 7, speed: 'medium' },
      ],
      winsNeeded: 3,
      evenItOut: false,
    },
    new EventLog<GameEvent>(100),
  );
}

describe('display order', () => {
  it('draws the guest of an online match, at seat 1, on the left with its own wins and level', () => {
    const match = twoLevelMatch();
    match.wins = [2, 1];
    const order = displayOrder(onlineSeats(1));
    const shown = displayedMatch(match, order);

    expect(shown.seats).toEqual([match.seats[1], match.seats[0]]);
    expect(shown.handicaps.map((handicap) => handicap.level)).toEqual([7, 1]);
    expect(shown.wins).toEqual([1, 2]);
    // The match itself keeps its global seats.
    expect(match.wins).toEqual([2, 1]);
  });

  it('re-indexes each event to the slot of the board it happened on', () => {
    const order = displayOrder(onlineSeats(1));
    const events: GameEvent[] = [
      { type: 'piece.moved', seat: 1, dx: 1 },
      { type: 'junk.queued', seat: 0, colours: ['p'] },
    ];

    expect(displayedEvents(events, order).map((event) => event.seat)).toEqual([0, 1]);
  });

  it('leaves the host, versus cpu and local versus in seat order, untouched', () => {
    const match = twoLevelMatch();
    const events: GameEvent[] = [{ type: 'piece.moved', seat: 1, dx: -1 }];
    for (const seats of [onlineSeats(0), versusSeats('cpu'), versusSeats('local')]) {
      const order = displayOrder(seats);
      expect(order).toEqual([0, 1]);
      expect(displayedMatch(match, order)).toBe(match);
      expect(displayedEvents(events, order)).toBe(events);
    }
  });
});
