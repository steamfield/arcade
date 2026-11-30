import { describe, expect, it } from 'vitest';
import {
  comboPoints,
  MAX_STREAK,
  nextStreak,
  streakAt,
  streakPoints,
  streakWindow,
  trianglePoints,
} from './scoring.ts';

describe('trianglePoints', () => {
  it.each([
    { nth: 1, speed: 'low' as const, points: 100 },
    { nth: 6, speed: 'low' as const, points: 3200 },
    { nth: 9, speed: 'low' as const, points: 3200 },
    { nth: 2, speed: 'high' as const, points: 600 },
  ])('the triangle number $nth at $speed scores $points', ({ nth, speed, points }) => {
    expect(trianglePoints(nth, speed)).toBe(points);
  });
});

describe('comboPoints', () => {
  // 100, 300, 600 for 2, 3, 4 or more lines in one move, times 1, 2, 3 for low, medium, high.
  it.each([
    { lines: 0, speed: 'low' as const, points: 0 },
    { lines: 1, speed: 'high' as const, points: 0 },
    { lines: 2, speed: 'low' as const, points: 100 },
    { lines: 3, speed: 'low' as const, points: 300 },
    { lines: 4, speed: 'low' as const, points: 600 },
    { lines: 7, speed: 'low' as const, points: 600 },
    { lines: 2, speed: 'medium' as const, points: 200 },
    { lines: 3, speed: 'medium' as const, points: 600 },
    { lines: 4, speed: 'high' as const, points: 1800 },
  ])('$lines lines at $speed adds $points', ({ lines, speed, points }) => {
    expect(comboPoints(lines, speed)).toBe(points);
  });
});

describe('streakPoints', () => {
  // A move's triangle points times (4 + streak) / 4.
  it.each([
    { streak: 0, points: 100, scored: 100 },
    { streak: 1, points: 100, scored: 125 },
    { streak: 2, points: 300, scored: 450 },
    { streak: 3, points: 200, scored: 350 },
    { streak: 5, points: 100, scored: 225 },
    { streak: 5, points: 9600, scored: 21_600 },
  ])('streak $streak turns $points into $scored', ({ streak, points, scored }) => {
    expect(streakPoints(points, streak)).toBe(scored);
  });
});

describe('the streak window', () => {
  it.each([
    { speed: 'low' as const, ticks: 600 },
    { speed: 'medium' as const, ticks: 480 },
    { speed: 'high' as const, ticks: 360 },
  ])('is $ticks ticks at $speed', ({ speed, ticks }) => {
    expect(streakWindow(speed)).toBe(ticks);
  });

  it('raises the streak for a lock inside the window and restarts the window from that lock', () => {
    expect(nextStreak({ streak: 2, expiresAt: 700 }, 699, 'low')).toEqual({ streak: 3, expiresAt: 1299 });
  });

  it('sets the streak back to 0 for a lock on or after the tick the window closes', () => {
    expect(nextStreak({ streak: 4, expiresAt: 700 }, 700, 'medium')).toEqual({ streak: 0, expiresAt: 1180 });
  });

  it(`stops at ${MAX_STREAK}`, () => {
    expect(nextStreak({ streak: MAX_STREAK, expiresAt: 100 }, 50, 'high')).toEqual({
      streak: MAX_STREAK,
      expiresAt: 410,
    });
  });

  it('counts a streak only until its window closes', () => {
    const state = { streak: 3, expiresAt: 500 };
    expect(streakAt(state, 499)).toBe(3);
    expect(streakAt(state, 500)).toBe(0);
  });
});
