# Square Up

A falling-pair colour-matching puzzle drawn as 1990s flat shapes. The board starts seeded with triangles; you steer pairs of joined squares so that four of one colour line up, and a level ends when every triangle is gone. The product spec is `plans/square-up.md`; the approved look is in `design/`.

## Core loop

Steer and turn the falling pair, lock it, and lines of four or more of one colour (triangles and squares alike) clear. Squares left unsupported fall, which can clear more lines: a chain. Clear every triangle to finish the level; the next level has more. The run ends when a new pair has no room to appear.

Versus puts two boards side by side, against the cpu or two people on one keyboard. A move that clears two or more lines sends junk squares to the other board, which drop after that player's next move. The first to clear their board wins the game (a top-out hands it to the other seat; both on one tick is a draw, which replays); first to 3 games takes the match.

## Rules

The exact values (board 8 by 16, speeds, lock timing, clear and fall delays, scoring, junk, board generation, seeds) are in "Rules, settled" in `plans/sprint-square-up.md` and pinned by the tests in `src/logic/`. Two paces: Classic locks on the gravity tick; Modern adds hard drop and a 15-tick lock delay capped at 30 grounded ticks.

Three extras on top of the settled rules (`generate.ts`, `scoring.ts`, `settle.ts`):

- Seeded squares: from level 7 a board also starts with `min(level - 5, 12)` loose squares (2 at Fly, 5 at Rad, 9 at Wicked, 12 at Gnarly), drawn from the board's rng after the triangles, on empty cells of the triangle rows that rest on the floor or a filled cell, none making three of one colour in a row or column. A boxed-in triangle is fine: its neighbours can be cleared. If the triangle rows ever run out of legal cells, generation throws naming the level and seed; every count is placed in full for levels 7 to 20 over the 200 seeds tested. Boards below level 7 are exactly as before. They apply in versus through the level, like triangles.
- Combo: a move (a lock and its chain) that clears 2, 3, or 4 or more lines adds 100, 300 or 600, times 1, 2, 3 for the speed, on top of its triangle points. `move.settled` carries it as `combo`. Junk landing earns none.
- Streak: a move that clears a triangle and locks less than 600, 480 or 360 ticks (low, medium, high) after the last such lock raises the streak by 1, up to 5; one that locks later sets it to 0; other moves leave it. A move's triangle points are multiplied by `(4 + streak) / 4` with the streak as it stood at its lock tick (0 once the window has closed). It lives on the playfield, starts at 0 each level, and moves only on lock ticks, so a replica rebuilds it from `MoveRecord.tick`. Junk clears neither use nor change it. `streak.changed` carries the streak and the tick its window closes.

## Controls

| Action | Main keys | Alt keys | Touch |
| --- | --- | --- | --- |
| move | Left / Right | A / D | d-pad |
| fall faster | Down | S | d-pad down |
| hard drop (Modern) | Up | W | d-pad up |
| turn right / left | X or L / Z or K | G / F | pink / yellow button |
| confirm | Enter, Space, or a turn button | | a turn button |
| pause | Escape, P | | |

Solo, the menus and versus cpu read both key sets. Versus on one device gives the alt keys (W A S D, F and G) to player 1 on the left board and the main keys (arrows, Z X or K L) to player 2 on the right; Enter, Space, Escape and P are shared. Online, your board takes either key set or touch.

## Flow

Title (solo, versus cpu, versus online, versus, settings; "versus" is left out on a touch device) → Solo opens the first-board tutorial until it has been seen, then the difficulty pick (six rungs, cursor on the saved pick, best score as a hint) → a run. Menus take up and down (held: once, again after 16 ticks, then every 6), left and right to cycle a setting, confirm or a turn button to choose, pause or Escape to go back to the title. A tap on an item moves the cursor there and confirms.

- Run: pause or the round pause button opens resume, retry, quit, and stops ticks, sounds and the run clock; a hidden tab pauses too. A cleared board shows the level panel 40 ticks later (triangles, best chain, time; confirm for the next level, score kept). A top-out shows game over 60 ticks later (score, level, best chain, time, "new best" when a score above zero beats the saved one, otherwise the saved best), recorded once per run; retry gets a new board.
- Tutorial: three steps (move and turn, line up four, set off a chain) on fixed boards, with the prompt in a strip above the board. Enter, Space, Escape or a tap on skip ends it; finishing or skipping saves it as seen and opens the difficulty pick. Settings can show it again. The round pause button does nothing during the tutorial; skip ends it.
- Versus cpu and versus each open one setup panel: for cpu "your level" (the six names; the cpu plays at your level, so its skill is the only lever), "cpu skill" (1 to 5) and "even it out" (on by default); for versus, "player 1" and "player 2" levels and even it out; then start and back. Picks last for the session and are never saved, and versus records no bests. The match is first to 3 at the saved pace. 60 ticks after a game ends the result panel names the winner ("you win", "cpu wins", "player 2 wins", "draw"), the games as "2 - 1", and with even it out each seat's level for the next game when the winner moved one step up; confirm starts the next game on new boards. On the third win the match-over panel offers rematch (0 to 0, a new seed, the starting levels), change setup and title. Pause stops both seats; its retry is a rematch.
- Versus online: create a room or open a `?room=CODE` link (join by link only, two players; a third is told the room is full). The room panel shows its code, you and your rival with level, ready and ping, and rows for your level, ready, copy link, leave and, for the host, pace, even it out and start ("waiting for a player" or "waiting for ready" until it can be pressed); a guest sees the host's picks as a line, and becomes host if the host leaves. In play your board is on the left (large on a phone) whichever seat you hold; the rival's board updates once per piece and is silent apart from game endings. Each result panel offers next game ("waiting for rival" until both have asked) and leave; first to 3; rematch returns both to the room unready. A rival who leaves, mid-game or between games, hands you the match with "your rival left". Pause opens resume and leave match, and the match keeps running under it. While the rival's tab is hidden a strip says so; a game is decided as in "How a game is decided" in `plans/sprint-square-up.md` (finish ticks, then a claim after 180 hidden or 480 silent ticks). A closed connection returns to the title with one sentence (room full, no room has that code, different version, rooms unavailable, online full for today, connection lost, dropped from the room). If the boards go out of sync, the side that notices goes to the title with "the boards went out of sync" and the other side wins the match with "your rival left".
- Results panels (level clear, game over, a versus result, match over) and the difficulty pick that opens after the tutorial ignore input for their first 30 ticks. A direction held while any panel opens doesn't move it until released.
- Settings: pace, ghost, music (track a, track b, off), sound, reduced motion, high contrast, show tutorial. Each change saves at once (picking the saved difficulty again writes nothing); a palette or motion change rebuilds the screen. Music plays in a run or the tutorial and stops on the menus.

Panels are plain data from `src/engine/panels.ts`; bests come from `src/logic/best.ts`.

## Scenes and launch parameters

- `menu`: the kit with the title, difficulty, versus setup or settings panel. `play`: the board, kit and HUD, with the pause, results or tutorial panel over it.
- `?scene=play` starts a run at the saved difficulty, skipping the title. Add `&mode=cpu` or `&mode=local` for a versus match with the session's (first: default) picks, and `&skill=1..5` for the cpu's skill (default 3). `&mode=demo` puts the cpu on both boards, named cpu 1 and cpu 2 (seat 0 one skill lower, both skill 1 at `skill=1`), for the landing page's footage. An unknown mode or skill is warned about and ignored. `mode=local` on a touch device launches versus cpu instead.
- `?room=CODE` opens straight into that online room.
- `?stage=<name>` (with `?debug=1` or in test mode) shows a frozen screen for captures: `kit`, `clearing`, `versus` (you against the cpu at 2 games to 1 with three junk squares incoming), `heat` (a triple clearing with the streak at 3), and the panels `title`, `difficulty`, `settings`, `paused`, `levelClear`, `gameOver`. Stages live in `src/engine/capture-stages.ts`; they are never stepped or saved and ignore input.
- `?setup=<name>` (same gate) swaps a new run's first board and pair for a small one, so scenarios reach an ending fast: `oneTriangle` (drop the pink pair to clear the level) and `nearFull` (a pair dropped straight down tops out; moved two columns left first, it clears two triangles and scores). The run is real: it ticks, scores and saves bests. In versus it shapes seat 0's board in every game, so `oneTriangle` wins a game and `nearFull` loses one. Setups live in `src/engine/flow/board-setups.ts`.

## Structure

- `src/logic/`: the rules. `playfield.ts` is one player's board and its per-tick phases, `active.ts` steers the falling pair, `settle.ts` runs what follows a lock (clear, fall, chain, junk), `replica.ts` advances a board from move records for online play, `match.ts` holds the seats and results. `hash.ts` gives the hash that smoke and replicas compare.
- `src/engine/runtime.ts`: the only place logic ticks; reads input, runs the flow and carries out its effects (save writes, audio, scene switches). No Phaser import.
- `src/engine/flow/`: the flow as plain functions over a `FlowState`: menus and routes, the solo run, the versus match (`versus-flow.ts`, `versus-run.ts`, picks in `versus-setup.ts`, panels in `versus-panels.ts`, per-seat intents from keys or the bot in `seat-intents.ts`), the launch params, the tutorial, settings, run stats, key repeat and the save queue.
- `src/net/`: online play over the shared room service (`apps/api`): the lockstep session and its deciding rules (`session.ts`, `session-result.ts`), binary frames (`codec.ts`), the lobby and client. `src/engine/online/` (page ports, room links, notices, display order, the away strip) and `src/engine/flow/online-*.ts` (the online flow, panels and input) put it on screen. The build id (`vite.config.ts`, `src/engine/build-id.ts`) hashes `src/logic`, `src/net` (not `client.ts` or `transport/`) and `packages/core/src`, so mismatched builds refuse to share a room.
- `src/engine/layout.ts`: board, HUD and next-pair rectangles for a viewport; pure.
- `src/engine/view/`: `playfield-view.ts` draws a board from its state and animates it from events (`cell-motion.ts` holds the slide and squash state, `fx.ts` and `particles.ts` the callout, pops, confetti and shake); `kit-view.ts` and `kit-shapes.ts` draw the background, `hud.ts` the numbers, next pair and key legend; `touch-skin.ts` restyles the shared touch controls.
- `src/engine/audio/`: effects and two music tracks synthesized with WebAudio; no audio files.

## Look and motion

Flat vector only: ink outlines, hard shadows, no gradients or glows. Colours come from `view/palette.ts` (with a high-contrast variant) and lettering from `view/pop-text.ts`. All motion is visual: the view never writes to the playfield, snaps to the state when a frame covers more than two ticks, and is skipped under reduced motion. The background changes every 8 levels. The callout (`view/callout.ts`) reads "chain x2" from chain step 2, and "double", "triple" or "mega" once a move has cleared 2, 3 or 4+ lines; with both, the chain is the headline and the combo word sits under it in smaller type. In solo the heat meter (`view/heat-meter.ts`) sits under the score: five segments that light pink with the streak over a yellow bar draining until the streak window closes, with "streak" and the multiplier ("x1.75") beside them while a streak counts (desktop only when the phone's top bar has no room). A newly lit segment pops for one frame, and nothing moves under reduced motion. The landscape stats card is 293 mock units tall, not the mock's 266, to hold it. Each streak step plays a short rising blip a step higher than the last.

## Scenarios

`kit-stage` (the staged board stays frozen), `title-to-play` (title, solo, Chill, a pair falling), `pause-resume` (ticks stop while paused), `level-clear` (`?setup=oneTriangle`, panel, next level), `game-over-best` (`?setup=nearFull`, game over, result saved, no "new best" for a zero score), `settings-persist` (a pace change is saved), `versus-cpu-game` (`?mode=cpu&setup=oneTriangle`: the drop wins game one, confirm starts game two), `versus-local-keys` (W A S D move seat 0 only), `title-to-versus` (title, versus cpu, start, two boards falling), `attract-demo` (`?mode=demo` at Fly, the landing footage: both boards clear triangles). `scenarios/kit.ts` holds shared presets. Smoke pins the board hash of a scripted 300-tick `?scene=play` run, and both boards' hashes of the same script with `&mode=cpu`, across browsers and walks title to play by touch on the phone. `tests/online.spec.ts` plays a two-browser match on the real room service (slow; smoke runs it).
