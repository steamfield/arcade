import { EventLog, type Stamped } from '@arcade/core';
import { describe, expect, it } from 'vitest';
import type { GameEvent } from './events.ts';
import { gridToAscii, parseGrid } from './grid.ts';
import { createMatch, endGame, endMatch, type Match, type MatchConfig, nextGame, stepMatch } from './match.ts';
import type { Playfield } from './playfield.ts';
import { mixSeed } from './seeds.ts';
import { type Intent, NO_INTENT, type PairColours, ROWS } from './types.ts';

const MATCH_SEED = 2024;
const PAIR_PY: PairColours = { a: 'p', b: 'y' };

type Log = EventLog<GameEvent>;
type Logged<T extends GameEvent['type']> = Extract<Stamped<GameEvent>, { type: T }>;

const SOLO: MatchConfig = {
  mode: 'solo',
  seed: MATCH_SEED,
  pace: 'modern',
  seats: [{ level: 0, speed: 'low' }],
  winsNeeded: 1,
  evenItOut: false,
};

const VERSUS: MatchConfig = {
  mode: 'versus',
  seed: MATCH_SEED,
  pace: 'modern',
  seats: [
    { level: 0, speed: 'low' },
    { level: 0, speed: 'low' },
  ],
  winsNeeded: 3,
  evenItOut: false,
};

function newMatch(config: MatchConfig): { match: Match; log: Log } {
  const log: Log = new EventLog<GameEvent>();
  return { match: createMatch(config, log), log };
}

function eventsOf<T extends GameEvent['type']>(log: Log, type: T): Logged<T>[] {
  return log.all().filter((event): event is Logged<T> => event.type === type);
}

const DROP: Intent = { ...NO_INTENT, hardDrop: true };

/** Steps the match with the same intent on every seat until `done`, failing after `maxTicks`. */
function stepUntil(match: Match, intents: Intent[], done: () => boolean, maxTicks = 1500): void {
  for (let tick = 0; tick < maxTicks; tick++) {
    if (done()) return;
    stepMatch(match, intents);
  }
  throw new Error(`stepUntil: not reached in ${maxTicks} ticks, match was ${match.status}`);
}

/** A board whose spawn cells are one hard drop from blocked: columns 3 and 4 are triangles from row 1 down. */
const SPAWN_BLOCKED_BOARD = Array.from({ length: ROWS - 1 }, (_, i) => (i % 2 === 0 ? '...PY...' : '...YP...')).join(
  '\n',
);

function blockSpawn(seat: Playfield): void {
  seat.grid = parseGrid(SPAWN_BLOCKED_BOARD);
  seat.trianglesLeft = seat.grid.filter((cell) => cell?.kind === 'triangle').length;
}

function spawnedColours(log: Log, seat: number, count: number): PairColours[] {
  return eventsOf(log, 'piece.spawned')
    .filter((event) => event.seat === seat)
    .slice(0, count)
    .map((event) => event.colours);
}

describe('a solo match', () => {
  it('has one seat', () => {
    expect(newMatch(SOLO).match.seats).toHaveLength(1);
  });

  it('goes between levels when the board clears, and nextGame starts the next level with the score kept', () => {
    const { match, log } = newMatch(SOLO);
    const seat = match.seats[0] as Playfield;
    seat.grid = parseGrid('Ppp.....');
    seat.trianglesLeft = 1;
    if (!seat.active) throw new Error('the seat has no pair in play');
    seat.active.colours = PAIR_PY;

    stepUntil(match, [DROP], () => match.status === 'between');
    expect(seat.score).toBe(100);

    nextGame(match);
    expect(match.status).toBe('playing');
    expect(match.game).toBe(1);
    const next = match.seats[0] as Playfield;
    expect(next.score).toBe(100);
    expect(next.trianglesLeft).toBe(8); // 4 * (1 + 1)
    expect(next.config.level).toBe(1);
    expect(eventsOf(log, 'level.started').map((event) => event.level)).toEqual([0, 1]);
  });

  it('is over when its board tops out', () => {
    const { match } = newMatch(SOLO);
    blockSpawn(match.seats[0] as Playfield);
    stepUntil(match, [DROP], () => match.status === 'over');
    expect(match.status).toBe('over');
  });
});

describe('a two-seat match', () => {
  it('gives both seats the same board on the same level', () => {
    const { match } = newMatch({
      ...VERSUS,
      seats: [
        { level: 5, speed: 'low' },
        { level: 5, speed: 'high' },
      ],
    });
    const [first, second] = match.seats as [Playfield, Playfield];
    expect(first.trianglesLeft).toBe(24);
    expect(gridToAscii(first.grid)).toBe(gridToAscii(second.grid));
  });

  it('gives both seats the same pair sequence', () => {
    const { match, log } = newMatch(VERSUS);
    const pairsToCompare = 4;
    stepUntil(match, [DROP, DROP], () => spawnedColours(log, 1, pairsToCompare).length === pairsToCompare);
    const seat0 = spawnedColours(log, 0, pairsToCompare);
    expect(seat0).toHaveLength(pairsToCompare);
    expect(spawnedColours(log, 1, pairsToCompare)).toEqual(seat0);
  });

  it('draws each stream seed from the match seed, the game index, the level and the seat', () => {
    const { match } = newMatch(VERSUS);
    const [first, second] = match.seats as [Playfield, Playfield];
    expect(first.config).toMatchObject({
      seat: 0,
      sequenceSeed: mixSeed(MATCH_SEED, 0),
      boardSeed: mixSeed(MATCH_SEED, 0, 0),
      junkSeed: mixSeed(MATCH_SEED, 0, 100),
    });
    expect(second.config.junkSeed).toBe(mixSeed(MATCH_SEED, 0, 101));
  });
});

describe('junk between seats', () => {
  it('moves a batch from one outbox to the other inbox on the same tick and announces it queued', () => {
    const { match, log } = newMatch(VERSUS);
    const [sender, receiver] = match.seats as [Playfield, Playfield];
    sender.outbox.push({ colours: ['p', 'y'] });
    stepMatch(match, [NO_INTENT, NO_INTENT]);
    expect(sender.outbox).toEqual([]);
    expect(receiver.inbox).toEqual([{ colours: ['p', 'y'] }]);
    expect(eventsOf(log, 'junk.queued')).toMatchObject([{ seat: 1, colours: ['p', 'y'] }]);
  });

  it('empties the outbox in solo and queues nothing', () => {
    const { match, log } = newMatch(SOLO);
    const seat = match.seats[0] as Playfield;
    seat.outbox.push({ colours: ['p', 'y'] });
    stepMatch(match, [NO_INTENT]);
    expect(seat.outbox).toEqual([]);
    expect(seat.inbox).toEqual([]);
    expect(eventsOf(log, 'junk.queued')).toEqual([]);
  });
});

describe('versus games', () => {
  /** Tops out seat 1 on its first hard drop and steps until the game ends. */
  function seat1ToppesOut(match: Match): void {
    blockSpawn(match.seats[1] as Playfield);
    stepUntilGameEnds(match, [NO_INTENT, DROP]);
  }

  function stepUntilGameEnds(match: Match, intents: Intent[]): void {
    stepUntil(match, intents, () => match.status !== 'playing');
  }

  it('gives the game to seat 0 when seat 1 tops out, and nextGame starts a game with a new sequence', () => {
    const { match, log } = newMatch(VERSUS);
    const firstSequenceSeed = (match.seats[0] as Playfield).config.sequenceSeed;
    seat1ToppesOut(match);
    expect(match.status).toBe('between');
    expect(match.wins).toEqual([1, 0]);
    expect(match.lastWinner).toBe(0);
    expect(eventsOf(log, 'game.ended')).toMatchObject([{ winner: 0 }]);

    nextGame(match);
    expect(match.status).toBe('playing');
    expect(match.game).toBe(1);
    const secondSequenceSeed = (match.seats[0] as Playfield).config.sequenceSeed;
    expect(secondSequenceSeed).toBe(mixSeed(MATCH_SEED, 1));
    expect(secondSequenceSeed).not.toBe(firstSequenceSeed);
  });

  it('ends the match with match.ended on the third win', () => {
    const { match, log } = newMatch(VERSUS);
    seat1ToppesOut(match);
    nextGame(match);
    seat1ToppesOut(match);
    expect(match.status).toBe('between');
    expect(match.wins).toEqual([2, 0]);
    nextGame(match);
    seat1ToppesOut(match);
    expect(match.status).toBe('over');
    expect(match.wins).toEqual([3, 0]);
    expect(match.winner).toBe(0);
    expect(eventsOf(log, 'match.ended')).toMatchObject([{ winner: 0 }]);
  });

  it('treats both seats topping out on the same tick as a draw that adds no win', () => {
    const { match, log } = newMatch(VERSUS);
    blockSpawn(match.seats[0] as Playfield);
    blockSpawn(match.seats[1] as Playfield);
    stepUntilGameEnds(match, [DROP, DROP]);
    expect(match.status).toBe('between');
    expect(match.seats.map((seat) => seat.phase)).toEqual(['toppedOut', 'toppedOut']);
    expect(match.wins).toEqual([0, 0]);
    expect(match.lastWinner).toBeNull();
    expect(eventsOf(log, 'game.ended')).toMatchObject([{ winner: null }]);
  });

  it('gives the game to the seat that cleared when the other tops out on the same tick', () => {
    const { match, log } = newMatch(VERSUS);
    const [clearer, blocked] = match.seats as [Playfield, Playfield];
    clearer.grid = parseGrid('Ppp.....');
    clearer.trianglesLeft = 1;
    if (!clearer.active) throw new Error('seat 0 has no pair in play');
    clearer.active.colours = PAIR_PY;
    blockSpawn(blocked);
    // Seat 1 sits grounded with no input: the Modern lock delay locks it on tick 15 and its next
    // spawn is blocked 8 ticks later, on tick 23. Seat 0 drops on tick 5, so its 18-tick clear
    // removes the last triangle on tick 23 too.
    for (let tick = 1; tick <= 4; tick++) stepMatch(match, [NO_INTENT, NO_INTENT]);
    stepUntilGameEnds(match, [DROP, NO_INTENT]);
    expect(match.seats.map((seat) => seat.phase)).toEqual(['cleared', 'toppedOut']);
    expect(match.wins).toEqual([1, 0]);
    expect(match.lastWinner).toBe(0);
    expect(eventsOf(log, 'game.ended')).toMatchObject([{ winner: 0 }]);
  });

  describe('Even it out', () => {
    const FRESH = { level: 4, speed: 'low' } as const;
    const FLY = { level: 7, speed: 'medium' } as const; // the next rung of the ladder above Fresh
    const config = { ...VERSUS, seats: [FRESH, FRESH] };

    it('moves the winner one ladder step up for the next game and leaves the loser', () => {
      const { match } = newMatch({ ...config, evenItOut: true });
      seat1ToppesOut(match);
      nextGame(match);
      expect(match.handicaps).toEqual([FLY, FRESH]);
      expect((match.seats[0] as Playfield).config).toMatchObject(FLY);
      expect((match.seats[1] as Playfield).config).toMatchObject(FRESH);
    });

    it('leaves both seats where they were when it is off', () => {
      const { match } = newMatch(config);
      seat1ToppesOut(match);
      nextGame(match);
      expect(match.handicaps).toEqual([FRESH, FRESH]);
    });
  });
});

describe('a versus match with a replica seat', () => {
  const ONLINE: MatchConfig = { ...VERSUS, replicaSeats: [1] };

  it('marks only the listed seat as a replica and steps the other', () => {
    const { match } = newMatch(ONLINE);
    const [live, replica] = match.seats as [Playfield, Playfield];
    expect(live.config.replica).toBeUndefined();
    expect(replica.config.replica).toBe(true);
    stepMatch(match, [NO_INTENT, NO_INTENT]);
    expect([live.tick, replica.tick]).toEqual([1, 0]);
  });

  it('still routes junk both ways', () => {
    const { match } = newMatch(ONLINE);
    const [live, replica] = match.seats as [Playfield, Playfield];
    live.outbox.push({ colours: ['p', 'y'] });
    replica.outbox.push({ colours: ['v', 'v'] });
    stepMatch(match, [NO_INTENT, NO_INTENT]);
    expect(replica.inbox).toEqual([{ colours: ['p', 'y'] }]);
    expect(live.inbox).toEqual([{ colours: ['v', 'v'] }]);
  });

  it('keeps playing when a seat finishes, leaving the verdict to endGame', () => {
    const { match, log } = newMatch(ONLINE);
    blockSpawn(match.seats[0] as Playfield);
    stepUntil(match, [DROP, NO_INTENT], () => (match.seats[0] as Playfield).phase === 'toppedOut');
    stepMatch(match, [NO_INTENT, NO_INTENT]);
    expect(match.status).toBe('playing');
    expect(eventsOf(log, 'game.ended')).toEqual([]);

    endGame(match, 1);
    expect(match.status).toBe('between');
    expect(match.wins).toEqual([0, 1]);
    expect(eventsOf(log, 'game.ended')).toMatchObject([{ winner: 1 }]);
  });

  it('lets endGame replace a verdict before the next game starts', () => {
    const { match, log } = newMatch(ONLINE);
    endGame(match, 0);
    endGame(match, null);
    expect(match.wins).toEqual([0, 0]);
    expect(match.lastWinner).toBeNull();
    expect(eventsOf(log, 'game.ended').map((event) => event.winner)).toEqual([0, null]);
  });

  it('reopens a match that a replaced verdict had ended', () => {
    const { match } = newMatch({ ...ONLINE, winsNeeded: 1 });
    endGame(match, 0);
    expect(match.status).toBe('over');
    endGame(match, 1);
    expect(match.wins).toEqual([0, 1]);
    expect(match.winner).toBe(1);
    endGame(match, null);
    expect(match.status).toBe('between');
    expect(match.winner).toBeNull();
  });

  it('ends the match early for one seat with endMatch, counting the game in progress as theirs', () => {
    const { match, log } = newMatch(ONLINE);
    endMatch(match, 1);
    expect(match.status).toBe('over');
    expect(match.wins).toEqual([0, 1]);
    expect(match.winner).toBe(1);
    expect(eventsOf(log, 'match.ended')).toMatchObject([{ winner: 1 }]);
  });

  it('ends the match between games without adding a win', () => {
    const { match } = newMatch(ONLINE);
    endGame(match, 0);
    endMatch(match, 1);
    expect(match.wins).toEqual([1, 0]);
    expect(match.status).toBe('over');
    expect(match.winner).toBe(1);
  });

  it('refuses endGame in solo', () => {
    const { match } = newMatch(SOLO);
    expect(() => endGame(match, 0)).toThrow(/versus/);
  });
});
