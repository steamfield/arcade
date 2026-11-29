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

## Flow

Title (solo, settings) → Solo opens the first-board tutorial until it has been seen, then the difficulty pick (six rungs, cursor on the saved pick, best score as a hint) → a run. Menus take up and down (held: once, again after 16 ticks, then every 6), left and right to cycle a setting, confirm or a turn button to choose, pause or Escape to go back to the title. A tap on an item moves the cursor there and confirms.

- Run: pause or the round pause button opens resume, retry, quit, and stops ticks, sounds and the run clock; a hidden tab pauses too. A cleared board shows the level panel 40 ticks later (triangles, best chain, time; confirm for the next level, score kept). A top-out shows game over 60 ticks later (score, level, best chain, time, "new best" when a score above zero beats the saved one, otherwise the saved best), recorded once per run; retry gets a new board.
- Tutorial: three steps (move and turn, line up four, set off a chain) on fixed boards, with the prompt in a strip above the board. Enter, Space, Escape or a tap on skip ends it; finishing or skipping saves it as seen and opens the difficulty pick. Settings can show it again.
- Settings: pace, ghost, music (track a, track b, off), sound, reduced motion, high contrast, show tutorial. Each change saves at once; a palette or motion change rebuilds the screen. Music plays in a run or the tutorial and stops on the menus.

Panels are plain data from `src/engine/panels.ts`; bests come from `src/logic/best.ts`.

## Scenes and launch parameters

- `menu`: the kit with the title, difficulty or settings panel. `play`: the board, kit and HUD, with the pause, results or tutorial panel over it.
- `?scene=play` starts a run at the saved difficulty, skipping the title.
- `?stage=<name>` (with `?debug=1` or in test mode) shows a frozen screen for captures: `kit`, `clearing`, and the panels `title`, `difficulty`, `settings`, `paused`, `levelClear`, `gameOver`. Stages live in `src/engine/capture-stages.ts`; they are never stepped or saved and ignore input.
- `?setup=<name>` (same gate) swaps a new run's first board and pair for a small one, so scenarios reach an ending fast: `oneTriangle` (drop the pink pair to clear the level) and `nearFull` (a pair dropped straight down tops out; moved two columns left first, it clears two triangles and scores). The run is real: it ticks, scores and saves bests. Setups live in `src/engine/flow/board-setups.ts`.

## Structure

- `src/logic/`: the rules. `playfield.ts` is one player's board and its per-tick phases, `active.ts` steers the falling pair, `settle.ts` runs what follows a lock (clear, fall, chain, junk), `replica.ts` advances a board from move records for online play, `match.ts` holds the seats and results. `hash.ts` gives the hash that smoke and replicas compare.
- `src/engine/runtime.ts`: the only place logic ticks; reads input, runs the flow and carries out its effects (save writes, audio, scene switches). No Phaser import.
- `src/engine/flow/`: the solo flow as plain functions over a `FlowState`: menus and routes, the run, the tutorial, settings, run stats, key repeat and the save queue.
- `src/engine/layout.ts`: board, HUD and next-pair rectangles for a viewport; pure.
- `src/engine/view/`: `playfield-view.ts` draws a board from its state and animates it from events (`cell-motion.ts` holds the slide and squash state, `fx.ts` and `particles.ts` the callout, pops, confetti and shake); `kit-view.ts` and `kit-shapes.ts` draw the background, `hud.ts` the numbers, next pair and key legend; `touch-skin.ts` restyles the shared touch controls.
- `src/engine/audio/`: effects and two music tracks synthesized with WebAudio; no audio files.

## Look and motion

Flat vector only: ink outlines, hard shadows, no gradients or glows. Colours come from `view/palette.ts` (with a high-contrast variant) and lettering from `view/pop-text.ts`. All motion is visual: the view never writes to the playfield, snaps to the state when a frame covers more than two ticks, and is skipped under reduced motion. The background changes every 8 levels.

## Scenarios

`kit-stage` (the staged board stays frozen), `title-to-play` (title, solo, Chill, a pair falling), `pause-resume` (ticks stop while paused), `level-clear` (`?setup=oneTriangle`, panel, next level), `game-over-best` (`?setup=nearFull`, game over, result saved, no "new best" for a zero score), `settings-persist` (a pace change is saved). `scenarios/kit.ts` holds shared presets. Smoke pins the board hash of a scripted 300-tick `?scene=play` run across browsers and walks title to play by touch on the phone.
