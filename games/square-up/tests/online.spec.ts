/**
 * Versus online between two browsers on the real room service: the host creates a room from the
 * title, the guest opens its `?room=` link, both ready up and the host starts. The guest holds
 * down until it tops out, three times; both pages agree on every game and on the match, and
 * rematch takes both back to the room unready.
 */
import {
  expect,
  guestTopsOut,
  nextGame,
  PANEL_HOLD_TICKS,
  press,
  startMatch,
  summaryOf,
  test,
  turnsUntil,
} from './online-kit.ts';

test.describe('versus online between two browsers', () => {
  // Three whole games played in turns on two pages. About 30 s locally, but on CI's software GL
  // every page call takes 300-500 ms: reaching play alone took 60 s and the first top-out another
  // 30 s, so the whole test needs about four minutes there, past test.slow()'s 90 s.
  test.setTimeout(360_000);

  test('the host wins three games the guest tops out, then both rematch into the room', async ({
    game: host,
    guest,
  }) => {
    await startMatch(host, guest);
    const starts = await Promise.all([host, guest].map(summaryOf));
    expect(starts.map((summary) => summary.online?.session?.localSeat)).toEqual([0, 1]);
    // Each page names its own board "you"; the match keeps global seats, host at seat 0.
    expect(starts.map((summary) => summary.seats?.map((seat) => seat.name))).toEqual([
      ['you', 'rival'],
      ['rival', 'you'],
    ]);

    await guestTopsOut(host, guest, 'gameResult');
    const [hostResult, guestResult] = await Promise.all([host, guest].map(summaryOf));
    expect(hostResult).toMatchObject({ title: 'you win', online: { session: { wins: [1, 0], status: 'between' } } });
    expect(guestResult).toMatchObject({
      title: 'rival wins',
      online: { session: { wins: [1, 0], status: 'between' } },
    });

    await nextGame(host, guest);
    await guestTopsOut(host, guest, 'gameResult');
    await nextGame(host, guest);
    await guestTopsOut(host, guest, 'matchOver');
    const [hostOver, guestOver] = await Promise.all([host, guest].map(summaryOf));
    expect(hostOver).toMatchObject({
      title: 'you win the match',
      online: { session: { wins: [3, 0], status: 'over' } },
    });
    expect(guestOver).toMatchObject({ title: 'rival wins the match', online: { session: { wins: [3, 0] } } });

    // Rematch is the match-over panel's first item.
    for (const game of [host, guest]) {
      await game.advance(PANEL_HOLD_TICKS);
      await press(game, 'confirm');
    }
    await turnsUntil(
      [host, guest],
      (summary) =>
        summary.scene === 'menu' &&
        summary.panel === 'room' &&
        summary.online?.peers.length === 2 &&
        summary.online.peers.every((peer) => !peer.ready),
    );
  });
});
