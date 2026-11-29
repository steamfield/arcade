/**
 * Restyles the shared on-screen controls to the game's look: a round paper d-pad and two coloured
 * turn buttons with ink outlines and hard shadows, as in the phone mock. The controls themselves
 * (markup, positions, hit areas) belong to `@arcade/input`; this only adds a stylesheet that
 * overrides their colours and shapes.
 */
import { css, type Palette } from './palette.ts';

const STYLE_ID = 'square-up-touch-skin';

/**
 * The shared controls are sized for landscape action games. Shrinking them leaves a portrait board
 * the height the mock gives it; `TOUCH_RESERVE` in `layout.ts` is the space they then cover.
 */
const DPAD_SCALE = 0.72;
const ACTIONS_SCALE = 0.85;

/** Adds the skin's stylesheet to the page, replacing one added earlier (for a palette change). */
export function applyTouchSkin(palette: Palette): void {
  document.getElementById(STYLE_ID)?.remove();
  const style = document.createElement('style');
  style.id = STYLE_ID;
  style.textContent = skinCss(palette);
  document.head.append(style);
}

function skinCss(palette: Palette): string {
  const ink = css(palette.ink);
  const paper = css(palette.paper);
  return `
.arcade-touch .dpad {
  border-radius: 50%; background: ${paper}; border: 3px solid ${ink}; box-shadow: 5px 5px 0 ${ink};
  box-sizing: border-box; transform: scale(${DPAD_SCALE}); transform-origin: bottom left;
}
.arcade-touch .actions { transform: scale(${ACTIONS_SCALE}); transform-origin: bottom right; }
.arcade-touch .dpad button {
  background: transparent; border: 0; border-radius: 50%; color: ${ink}; font-size: 20px;
  margin: -3px 0 0 -3px;
}
.arcade-touch .dpad button[data-pressed] { background: ${css(palette.mint)}; }
.arcade-touch .actions button {
  width: 76px; height: 76px; border: 3px solid ${ink}; box-shadow: 4px 4px 0 ${ink};
  color: ${ink}; font-size: 30px; line-height: 1; background: ${css(palette.game.p)};
}
.arcade-touch .actions button[data-action="rotateCcw"] { background: ${css(palette.game.y)}; }
.arcade-touch .actions button[data-pressed] { transform: translate(3px, 3px); box-shadow: 1px 1px 0 ${ink}; }
`;
}
