import { describe, expect, it } from 'vitest';
import { roomLink, roomLinkParam, withRoomParam } from './index.ts';

describe('room links', () => {
  it.each([
    ['', { kind: 'none' }],
    ['?seed=3', { kind: 'none' }],
    ['?room=ABCD', { kind: 'room', code: 'ABCD' }],
    ['?room=abcd', { kind: 'room', code: 'ABCD' }],
    ['?room=ABC', { kind: 'invalid', value: 'ABC' }],
    ['?room=ABCDE', { kind: 'invalid', value: 'ABCDE' }],
    // Codes are letters only, without I, L and O, which read like 1 and 0.
    ['?room=AB2D', { kind: 'invalid', value: 'AB2D' }],
    ['?room=ABIL', { kind: 'invalid', value: 'ABIL' }],
  ])('reads %j as %j', (search, expected) => {
    expect(roomLinkParam(search)).toEqual(expected);
  });

  it('links to the same page with only the room in its query, and the link reads back as that room', () => {
    const link = roomLink('https://example.com/games/example/?course=test&seed=4#top', 'ABCD');

    expect(link).toBe('https://example.com/games/example/?room=ABCD');
    expect(roomLinkParam(new URL(link).search)).toEqual({ kind: 'room', code: 'ABCD' });
  });
});

describe('editing the room query', () => {
  it('adds the room to an empty search', () => {
    expect(withRoomParam('', 'ABCD')).toBe('?room=ABCD');
  });

  it('replaces duplicate room params and keeps other params in order', () => {
    expect(withRoomParam('?debug=1&room=ABCD&seed=3&room=EFGH&debug=2', 'WXYZ')).toBe(
      '?debug=1&room=WXYZ&seed=3&debug=2',
    );
  });

  it('removes all room params and keeps other params in order', () => {
    expect(withRoomParam('?debug=1&room=ABCD&seed=3&room=EFGH&debug=2', null)).toBe('?debug=1&seed=3&debug=2');
    expect(withRoomParam('?room=ABCD', null)).toBe('');
  });

  it('keeps the original search when the room already matches or there is no room to remove', () => {
    expect(withRoomParam('?tag=a%20b&room=ABCD', 'ABCD')).toBe('?tag=a%20b&room=ABCD');
    expect(withRoomParam('?tag=a%20b', null)).toBe('?tag=a%20b');
    expect(withRoomParam('', null)).toBe('');
  });
});
