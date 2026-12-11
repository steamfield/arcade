import { afterEach, expect, it, vi } from 'vitest';
import { setRoomInAddressBar } from './browser.ts';

afterEach(() => vi.unstubAllGlobals());

it('replaces the current URL, keeping history state, the rest of the query and the fragment', () => {
  let page = new URL('https://example.com/games/example/?debug=1&seed=7#view');
  const state = { position: 3 };
  const replaced: { state: unknown; href: string }[] = [];
  vi.stubGlobal('location', {
    get href() {
      return page.href;
    },
    get search() {
      return page.search;
    },
  });
  vi.stubGlobal('history', {
    state,
    replaceState(saved: unknown, _unused: string, url: URL) {
      page = new URL(url);
      replaced.push({ state: saved, href: page.href });
    },
  });

  setRoomInAddressBar('ABCD');
  setRoomInAddressBar('ABCD');
  setRoomInAddressBar(null);
  setRoomInAddressBar(null);

  expect(replaced).toEqual([
    { state, href: 'https://example.com/games/example/?debug=1&seed=7&room=ABCD#view' },
    { state, href: 'https://example.com/games/example/?debug=1&seed=7#view' },
  ]);
});
