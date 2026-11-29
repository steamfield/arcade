# Square Up

A falling-pair colour-matching puzzle drawn as 1990s flat shapes. The board starts seeded with triangles; you steer pairs of joined squares so that four of one colour line up, and a level ends when every triangle is gone. The product spec is `plans/square-up.md`; the approved look is in `design/`.

## Core loop

Steer and turn the falling pair, lock it, and lines of four or more of one colour (triangles and squares alike) clear. Squares left unsupported fall, which can clear more lines: a chain. Clear every triangle to finish the level; the next level has more. The run ends when a new pair has no room to appear.

## Rules

The exact values (board 8 by 16, speeds, lock timing, clear and fall delays, scoring, junk, board generation, seeds) are in "Rules, settled" in `plans/sprint-square-up.md` and pinned by the tests in `src/logic/`. Two paces: Classic locks on the gravity tick; Modern adds hard drop and a 15-tick lock delay capped at 30 grounded ticks.

## Controls

| Action | Keyboard | Touch |
| --- | --- | --- |
| move | Left / Right, A / D | d-pad |
| fall faster | Down, S | d-pad down |
| hard drop (Modern) | Up, W | d-pad up |
| turn right / left | X or K / Z or J | pink / yellow button |
| confirm | Enter, Space, or a turn button | a turn button |
| pause | Escape, P | |

## Scenes and launch parameters

- `play`: the board, the background kit and the HUD. Today the game boots straight into a solo run at the saved difficulty; confirm starts the next level after a clear and a new run after a top-out.
- `?stage=<name>` (with `?debug=1` or in test mode) shows a frozen board for captures: `kit` (a mid-level board) and `clearing` (a line clearing on chain 2). Stages live in `src/engine/capture-stages.ts` and are never stepped or saved.

## Structure

- `src/logic/`: the rules. `playfield.ts` is one player's board and its per-tick phases, `active.ts` steers the falling pair, `settle.ts` runs what follows a lock (clear, fall, chain, junk), `replica.ts` advances a board from move records for online play, `match.ts` holds the seats and results. `hash.ts` gives the hash that smoke and replicas compare.
- `src/engine/runtime.ts`: scene flow, the save queue and the only place logic ticks. No Phaser import.
- `src/engine/layout.ts`: board, HUD and next-pair rectangles for a viewport; pure.
- `src/engine/view/`: `playfield-view.ts` draws a board from its state and animates it from events (`cell-motion.ts` holds the slide and squash state, `fx.ts` and `particles.ts` the callout, pops, confetti and shake); `kit-view.ts` and `kit-shapes.ts` draw the background, `hud.ts` the numbers, next pair and key legend; `touch-skin.ts` restyles the shared touch controls.
- `src/engine/audio/`: effects and two music tracks synthesized with WebAudio; no audio files.

## Look and motion

Flat vector only: ink outlines, hard shadows, no gradients or glows. Colours come from `view/palette.ts` (with a high-contrast variant) and lettering from `view/pop-text.ts`. All motion is visual: the view never writes to the playfield, snaps to the state when a frame covers more than two ticks, and is skipped under reduced motion. The background changes every 8 levels.

## Scenarios

`kit-stage` (the staged board renders and reports its state). `scenarios/kit.ts` holds shared presets.
