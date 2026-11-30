# Plan: Square Up (RFC and build plan)

Skill: sprint. Profile: sprint. On resume, re-read shared/lane-dag.md before anything else.
plan_graph: /Users/riley/.claude/plugins/cache/claude-essentials/ce/6.0.9/shared/scripts/plan_graph.py
Started: 1795991065 (epoch s). Timebox: none. Landing branch: main.
Gate: `pnpm arcade check square-up` and `pnpm arcade smoke square-up`. Filtered tests: `pnpm arcade test square-up <paths>`. Typecheck: `pnpm arcade check square-up --skip-tests`.
Runner: plain commands.
Worktree setup: `pnpm install --frozen-lockfile --prefer-offline`.

This file is the technical RFC for Square Up and the plan that builds it. The product spec, with the rules table, art direction and online model, is `plans/square-up.md`; the design mocks are at https://claude.ai/artifact/2RTuNGQmfdTRKPj1Z2LNdn (frames `project/Main.dc.html`, `DesktopSolo.dc.html`, `Versus.dc.html`, `Materials.dc.html`). Where this file and the spec disagree, this file wins, because it settles the spec's "(verify)" items.

## Spec

Square Up is a falling-pair colour-matching puzzle at `/games/square-up/`: an 8 by 16 board seeded with triangles, pairs of joined squares that the player steers and rotates, and lines of four of one colour that clear. It is drawn as 1990s Memphis-style flat shapes. It ships solo, versus CPU, versus on one device and versus online through the existing room service in `apps/api`.

In scope:

- Every base rule in the spec's rules table, with the settled values under "Rules, settled" below.
- Solo Classic with six named difficulties, score, best score and highest level per difficulty saved.
- Classic and Modern pace (Modern adds hard drop and a capped lock delay); ghost piece as a display setting.
- First-board tutorial, shown once.
- CPU player with 5 skill levels; versus CPU and versus on one device, first to 3, per-seat difficulty, Even it out.
- Online versus: one `lock` message per piece, `blocked`, `watermark`, a replica of the opponent's board checked by hash, result and forfeit rules, rematch.
- The 90s shapes look and the feedback table from the spec, on phone portrait and desktop landscape, with reduced motion and a high-contrast palette.
- Music and effects synthesized in code with WebAudio, two original tracks with layers that follow the chain and the stack height.

Out of scope: the spec's Should, Could and Won't lists (gestures, gamepad, daily board, key-repeat settings, live opponent piece, endless, party rules, 3 or 4 players, accounts, rejoin, spectators). No change under `packages/` or `apps/api/`.

Assumptions (defaults taken without asking; override any of them):

- Difficulty names, replacing the paint ones: Chill (level 1, low), Fresh (4, low), Fly (7, medium), Rad (10, medium), Wicked (14, high), Gnarly (18, high). "Exact" exposes level 0 to 20 and speed.
- Solo keeps no keepsake beyond score and best level; the gallery idea went with the paint theme.
- Solo defaults to Classic pace; online is first to 3.
- Fonts come from the `@fontsource/dela-gothic-one` and `@fontsource/archivo` packages (latin subsets only), imported so Vite hashes them.
- The handicap gate in this run is the headless bot simulation only. Human playtests are the spec's real gate and are not part of this run.
- The game stays `status: draft` until the last phase, which sets it to `published`. Nothing is pushed or deployed without being asked.

Error model: logic functions are total over valid state and throw only on programmer error (a placement outside the board passed to `settleLock`, an unknown difficulty id), with an `Error` whose message names the function and the bad value. Board generation throws `Error('generateBoard: no legal cell ...')` if it cannot place a triangle, which the tests show never happens for levels 0 to 20 over many seeds. A replica whose hash differs from a received `lock` does not throw: it reports `{ ok: false, reason: 'hash' }` to the session, which ends the match as out of sync with a notice. Save load failures follow the template (notice, never overwrite). Audio failures (no WebAudio, context refused) fall back to a silent port and are reported once through `ctx.reportError` with `{ fatal: false }`, as Rush Racers does. Network closes map to a notice string per `CloseReason` and return the player to the title.

### Rules, settled

Ticks are 1/60 s. Rows count from 0 at the top; columns from 0 at the left.

- Colours: `p` pink, `y` yellow, `v` violet. A cell is a triangle (never falls) or a square, and a square may be linked to one orthogonal neighbour (its partner from the same pair).
- Pair geometry: a placement is `{ col, row, orientation }` naming the pair's lower-left cell. Orientation 0 is half a at `(col,row)` and b at `(col+1,row)`. 1 is a at `(col,row)`, b at `(col,row-1)`. 2 is b at `(col,row)`, a at `(col+1,row)`. 3 is b at `(col,row)`, a at `(col,row-1)`. Counter-clockwise goes 0, 1, 2, 3; clockwise the reverse. A cell above row 0 counts as free, and a half that locks above row 0 is discarded.
- Rotation to horizontal needs `(col+1,row)` free; if it is blocked or off the board, the pair shifts one column left when `(col-1,row)` is free, else the rotation does nothing. Rotation to vertical needs `(col,row-1)` free or above the board.
- Spawn: `{ col: 3, row: 0, orientation: 0 }`. If either cell is occupied the playfield tops out.
- Sideways auto-repeat lives in logic: a held direction moves once at once, again after 16 ticks, then every 6.
- Gravity: `GRAVITY_TICKS[index]` ticks per row (table in `speed.ts`), base index 15, 25, 31 for low, medium, high (40, 20 and 14 ticks), plus 1 for every 10 pieces locked in the level, capped at +49. Holding down moves a row every 2 ticks.
- Classic lock: when the gravity timer fires, the pair moves down a row if it can and locks if it cannot. While down is held a soft-drop step runs every 2 ticks: it moves the pair down a row and restarts the gravity timer if it can, and locks the pair if it cannot. So a soft drop into the resting row does not lock on that tick; the next soft-drop step, 2 ticks later, does. A grounded pair can slide and rotate until one of those two locks it. Hard drop is ignored.
- Modern lock: gravity and soft drop move the pair but never lock it. While the pair is grounded (it cannot move down) a lock timer counts down from 15, and a successful move or rotation restarts it, at most 15 times per piece. The pair locks when the timer reaches 0, or when it has spent 30 ticks grounded in total, counted across the whole life of the piece and never reset, even if it slides off a ledge and lands again. Hard drop places and locks in the same tick.
- Clearing: every horizontal or vertical run of 4 or more of one colour clears, triangles and squares alike. Cleared cells show for `CLEAR_TICKS` (18), then go; the partner of a cleared square becomes unlinked. Then unsupported squares fall one row every `FALL_STEP_TICKS` (4): a linked horizontal pair falls only when both halves are unsupported, a linked vertical pair falls as one. When nothing can fall, lines are checked again; each further clear is a chain step.
- Score: triangles cleared in one move (one lock plus its chain) score 100, 200, 400, 800, 1600, 3200 for the 1st to 6th and 3200 each after, times 1, 2, 3 for low, medium, high. Squares score nothing.
- Line order: `findLines` returns horizontal lines first, rows top to bottom and left to right within a row, then vertical lines, columns left to right and top to bottom within a column.
- Attacks: a move that clears 2 or more lines in total sends one junk batch of `min(lines, 4)` single squares, in the colours of the lines in the order they cleared (chain step by chain step, `findLines` order within a step). Clears caused by junk landing score but send nothing, and each junk batch starts its own 100, 200, 400 scoring ladder.
- Junk landing: when a move has settled (after `move.settled`), every batch in the inbox at that moment drops in order; a batch that arrives later, including during the 8-tick `entering` wait, drops after the next move. A match routes outboxes to inboxes after every seat has stepped that tick. A batch of n takes columns `start + i * spacing` with spacing 4, 2, 2 for n = 2, 3, 4 and `start` drawn from the receiver's junk stream in `0 .. 7 - spacing * (n - 1)`. Each square appears at row 0 of its column (skipped if that cell is occupied), then the board falls and clears as after a lock.
- Board: `4 * (min(level, 20) + 1)` triangles in the bottom 10 rows for levels up to 14, 11 for 15 and 16, 12 for 17 and 18, 13 from 19. No triangle shares a colour with a cell exactly two away in a row or column.
- Finish records: a playfield that reaches `cleared` or `toppedOut` emits a `FinishRecord` (outcome, piece index, junk applied, tick, hash) on its final event, whether a lock or landing junk caused it, so a replica can reach the same end when no move record carries it.
- Replicas: a replica never spawns ahead. After each record it rests as the live board was at `move.settled` (no active pair, phase `entering`); the next `applyMove` lands the junk the record counts, spawns, locks, resolves and compares hashes. A replica is marked in its config, `stepPlayfield` throws on one and `stepMatch` skips it.
- Seats: `PlayfieldConfig.seat` is the player's global seat number, the same on every browser (online it is the slot order in `start`, never "local is 0"), because the junk stream seed depends on it.
- Level clear: no triangles left once the board has settled. Solo then starts the next level with a new board and the score kept.
- Seeds: for game or level index g of a match with seed s, the piece sequence stream is seeded `mix(s, g)`, each seat's board `mix(s, g, level)` and each seat's junk stream `mix(s, g, 100 + seat)`. Two seats on the same level get the same board.

### Online model (phase 4)

Unchanged from the spec. Each browser owns its playfield and runs a replica of the opponent's from the shared seed, advanced only by `MoveRecord`s. The room service is used as is: `start{slots}` opens the match, binary frames carry `lock`, `blocked` and `watermark` (the room prepends the sender's peer id), in-band JSON carries game boundaries, and `end` is sent only at match end. Room codes are shared across games; the build id keeps a Rush Racers client out, so Square Up's build id hashes its own `src/logic` and `src/net`. The transports under `games/rush-racers/src/net/transport/` are game-agnostic and are copied, not imported, since games may not import each other.

## Contracts (scaffold commit)

Layout under `games/square-up/`:

    src/main.ts                     wires saves, shell boot and startPhaser; no logic
    src/logic/types.ts              board size, Colour, Cell, Grid, Placement, Intent, Speed, Pace
    src/logic/events.ts             GameEvent union, every event carrying its seat
    src/logic/grid.ts               create, read and write cells; parse and print ASCII boards
    src/logic/scoring.ts            points for triangles cleared in a move
    src/logic/speed.ts              gravity table and ticks per row for a speed and piece count
    src/logic/difficulty.ts         the named ladder and the step up used by Even it out
    src/logic/seeds.ts              mixes a match seed into the per-stream seeds
    src/logic/generate.ts           places a level's triangles from a seed
    src/logic/pair.ts               cells of a placement, moves, rotation and the wall kick
    src/logic/resolve.ts            finds lines, removes them, lets unsupported squares fall
    src/logic/junk.ts               turns a move's lines into a batch and picks landing columns
    src/logic/playfield.ts          Playfield state, createPlayfield, the per-tick phase machine, spawn
    src/logic/active.ts             steering the falling pair: repeat, gravity, soft and hard drop, locking
    src/logic/settle.ts             the after-lock sequence (clear, fall, chain, score, junk out), ticked and instant
    src/logic/replica.ts            advances a playfield from MoveRecords alone and checks hashes
    src/logic/match.ts              seats, junk routing, game and match results, next level or game
    src/logic/hash.ts               hashPlayfield
    src/logic/save.ts               save schema (phase 2 fills it in)
    src/engine/game.ts              Phaser wiring and the GameHandle; no game flow
    src/engine/runtime.ts           scene flow, the only place logic ticks, input to intents
    src/engine/input.ts             actions, keys and the touch overlay
    src/engine/layout.ts            board, HUD and tray rectangles for a viewport and seat count; pure
    src/engine/debug.ts             debugSummary and debugState
    src/engine/capture-stages.ts    ?stage= states for captures
    src/engine/scenes/play.ts       builds the views for a match and syncs them each frame
    src/engine/view/palette.ts      colour tokens from the mocks, normal and high contrast
    src/engine/view/pop-text.ts     the outlined, hard-shadowed lettering and font loading
    src/engine/view/textures.ts     generated textures: squares, triangles, ghost, stripes, joined pair
    src/engine/view/playfield-view.ts  draws one Playfield at a rectangle and animates it from events
    src/engine/view/fx.ts           starburst callouts, pops, squash and shake
    src/engine/view/kit-shapes.ts   draws the 90s background shapes and patterns
    src/engine/view/kit-view.ts     places the kit around the board and makes it react to events
    src/engine/view/hud.ts          level, triangles left, score and next pair for a seat
    src/engine/audio/index.ts       createAudio and the AudioPort; silent fallback
    src/engine/audio/synth.ts       WebAudio voices
    src/engine/audio/sequencer.ts   which notes of a song fall in a beat window; pure
    src/engine/audio/songs.ts       the two tracks as pattern data with layers
    src/engine/audio/sfx.ts         which sound a game event makes; pure

Signatures the lanes share (full doc comments are in the scaffold files):

    // types.ts
    COLS = 8; ROWS = 16
    type Colour = 'p' | 'y' | 'v'
    type Link = 'none' | 'left' | 'right' | 'up' | 'down'        // direction of the partner
    interface Cell { kind: 'triangle' | 'square'; colour: Colour; link: Link }
    type Grid = (Cell | null)[]                                    // row-major, row 0 at the top
    interface Placement { col: number; row: number; orientation: 0 | 1 | 2 | 3 }
    interface PairColours { a: Colour; b: Colour }
    interface Intent { left: boolean; right: boolean; down: boolean; rotateCw: boolean; rotateCcw: boolean; hardDrop: boolean }
    // left, right and down are held states; the rotates and hardDrop are true only on the tick of the press
    interface JunkBatch { colours: Colour[] }
    interface MoveRecord { index: number; col: number; row: number; orientation: 0|1|2|3; tick: number; junkApplied: number; hash: number }
    interface FinishRecord { outcome: 'cleared' | 'toppedOut'; index: number; tick: number; junkApplied: number; hash: number }

    // grid.ts (implemented in the scaffold)
    createGrid(): Grid;  cellAt(grid, col, row): Cell | null;  setCell(grid, col, row, cell | null): void
    parseGrid(ascii: string): Grid       // 'P','Y','V' triangles; 'p','y','v' loose squares; '.' empty; short boards sit at the bottom
    linkCells(grid, col, row, to: 'right' | 'up'): void
    gridToAscii(grid): string

    // generate.ts, pair.ts, resolve.ts, junk.ts
    triangleCount(level): number;  triangleRows(level): number
    generateBoard(level: number, seed: number): Grid
    pairCells(colours, placement): { col; row; colour; link }[]     // a first, then b
    fits(grid, placement): boolean
    shifted(grid, placement, dx): Placement | null
    rotated(grid, placement, dir: 'cw' | 'ccw'): Placement | null
    dropRow(grid, placement): number                               // row where it would land, for the ghost and hard drop
    findLines(grid): Line[]            // Line = { colour; cells: { col; row }[] }
    removeCells(grid, cells): number   // returns triangles removed; unlinks partners
    fallStep(grid): boolean            // moves every unsupported square one row; false when nothing moved
    junkFor(lineColours: Colour[]): JunkBatch | null
    junkColumns(count: number, rng: Rng): number[]

    // playfield.ts, active.ts, settle.ts, replica.ts, hash.ts
    interface PlayfieldConfig { seat: number; level: number; speed: Speed; pace: Pace; boardSeed: number; sequenceSeed: number; junkSeed: number; score?: number }
    type PlayfieldPhase = 'entering' | 'falling' | 'clearing' | 'settling' | 'cleared' | 'toppedOut'
    interface Playfield { config; grid; phase; active: ActivePair | null; next: PairColours; pieceIndex; score; trianglesLeft;
      chain; clearing: { col; row }[]; phaseTimer; inbox: JunkBatch[]; outbox: JunkBatch[]; junkApplied; tick; ... }
    createPlayfield(config, events: EventSink<GameEvent>): Playfield
    stepPlayfield(pf, intent: Intent): void
    ghostPlacement(pf): Placement | null
    playfieldToAscii(pf): string                                   // the grid with the falling pair drawn in
    summarizePlayfield(pf): { phase; level; trianglesLeft; score; pieceIndex; chain }
    settleLock(pf, at: Placement): void                            // places the active pair there and resolves instantly
    applyMove(pf, record: MoveRecord): { ok: true } | { ok: false; reason: 'hash' | 'order' }
    applyFinish(pf, record: FinishRecord): { ok: true } | { ok: false; reason: 'hash' | 'order' }   // lands junk up to the record, then checks phase and hash
    hashPlayfield(pf): number                                      // grid, pieceIndex, score, trianglesLeft, junkApplied, rng states; no timers

    // match.ts
    interface MatchConfig { mode: 'solo' | 'versus'; seed: number; pace: Pace; seats: { level: number; speed: Speed }[]; winsNeeded: number; evenItOut: boolean }
    interface Match { config; seats: Playfield[]; handicaps: Handicap[]; game: number; wins: number[]; status: 'playing' | 'between' | 'over'; lastWinner: number | null; winner: number | null; tick }
    createMatch(config, events): Match
    stepMatch(match, intents: Intent[]): void
    nextGame(match): void                                          // from 'between': solo's next level or versus's next game

    // events.ts: every event has `seat`
    piece.spawned { index, colours } | piece.moved { dx } | piece.rotated { dir } | piece.locked { index, hard }
    | line.cleared { colour, cells, chain } | chain.step { chain } | move.settled { record: MoveRecord, lines, triangles }
    | junk.sent { colours } | junk.queued { colours } | junk.dropped { columns, colours }
    | playfield.cleared { finish: FinishRecord } | playfield.toppedOut { finish: FinishRecord }
    | game.ended { winner: number | null } | match.ended { winner: number | null } | level.started { level }

    // engine
    class PlayfieldView { constructor(scene, seat); layout(rect: BoardRect): void; sync(pf: Playfield): void; onEvents(events: GameEvent[]): void; destroy(): void }
    class KitView { constructor(scene); layout(layout: Layout): void; onEvents(events): void; update(deltaMs): void; destroy(): void }
    class HudView { constructor(scene, seat); layout(layout: Layout): void; sync(match: Match): void; destroy(): void }
    computeLayout(viewport: { width; height; touch: boolean }, seats: 1 | 2): Layout
    createAudio(ctx: GameContext, settings: AudioSettings): AudioPort
    interface AudioPort { onEvents(events: GameEvent[]): void; setTrack(track: 'a' | 'b' | null): void; setIntensity(chain: number, danger: number): void; setMuted(muted: boolean): void; dispose(): void }

The scaffold implements `types.ts`, `events.ts`, `grid.ts`, `scoring.ts`, `speed.ts`, `difficulty.ts`, `seeds.ts`, `layout.ts`, `palette.ts`, `pop-text.ts`, `game.ts`, `runtime.ts`, `input.ts`, `debug.ts`, `capture-stages.ts` and `scenes/play.ts`. Every other path is a stub: logic stubs throw "not implemented", view and audio stubs do nothing, so the game boots before any lane lands. `capture-stages.ts` builds its `kit` and `clearing` stages as hand-written `Match` and `Playfield` literals over `parseGrid` boards and the runtime never steps a staged match, so those captures need no logic lane. Phone captures use `--mobile --query stage=kit` so the touch overlay is in the frame. `game.ts` sizes the canvas to the container at `renderPixelRatio()` device pixels with `Scale.NONE` and no `pixelArt`, resizes it with a `ResizeObserver`, and hands the size to the runtime; views lay out in canvas pixels from `computeLayout`. The scaffold deletes the template's gameplay, scenarios, tests and its v1 save fixture and writes a fresh v1 save shape: that fixture never shipped, so the never-delete-fixtures rule does not apply to it. The CPU player (phase 2) scores placements on grid copies with `pair.ts` and `resolve.ts`; it never clones a playfield.

## Phases

### Phase 1: Solo board playable with the look and sound (MVP)

Scaffold: 3b49f8e644bd59829a055518fcf3a0b46f5ad01e
Tag: square-up-phase-1
Demo: `pnpm arcade dev square-up`, open `/games/square-up/`: a level starts at once, pairs fall, lines and chains clear with the 90s look, sound plays, clearing the board starts the next level and topping out restarts. `pnpm arcade see square-up --mobile --query stage=kit` matches the phone mock.

Test cases (logic; the scaffold's test-writing lane turns each into one Vitest case with inline ASCII boards):

- generate: the count is `4 * (level + 1)` for levels 0, 5, 20 and stays 84 at 25.
- generate: every triangle is inside the level's rows for levels 0, 14, 15, 17, 19.
- generate: for seeds 1 to 40 at levels 0, 10 and 20, no triangle has its colour two cells away in a row or column, and all three colours appear.
- generate: the same seed gives the same board; two different seeds give different boards.
- pair: `pairCells` returns the cells and links for each of the four orientations.
- pair: `fits` is false off the left, right and bottom edges and on an occupied cell, and true for a vertical pair whose upper half is above row 0.
- pair: `shifted` returns null into a wall and into a square.
- pair: counter-clockwise four times returns to the start, and clockwise is its reverse.
- pair: rotating to horizontal against the right wall kicks one column left.
- pair: rotating to horizontal with a square on the right and a free cell on the left kicks left; with both sides blocked it returns null.
- pair: rotating to vertical under an occupied cell returns null.
- pair: `dropRow` lands on the floor, on a stack, and under an overhang it stays above it.
- resolve: four in a row and four in a column are each found; three are not; a diagonal is not.
- resolve: five in a row is one line of five cells.
- resolve: a cross of a row line and a column line sharing a cell yields two lines.
- resolve: triangles and squares of one colour mix in a line.
- resolve: `removeCells` returns the number of triangles removed and unlinks a surviving partner.
- resolve: `fallStep` moves a loose square down one row and returns true, then false once it rests.
- resolve: a linked horizontal pair with one half supported does not fall; with neither supported it falls together.
- resolve: a linked vertical pair falls as one; triangles never fall, and a square resting on a triangle stays.
- resolve: with a horizontal and a vertical line on the board, `findLines` returns the horizontal one first; two horizontal lines come top row first.
- junk: `junkFor` is null for one line, two colours for two lines, and caps at four for five lines, in line order.
- junk: `junkColumns` for 2, 3 and 4 returns that many distinct columns with spacing 4, 2 and 2 inside the board, the same for the same rng seed.
- playfield: a new playfield has the level's triangles, the first pair at columns 3 and 4 of row 0, a next pair, and emits `piece.spawned`.
- playfield: with no input a low-speed pair falls one row every 40 ticks.
- playfield: holding left moves one column at once, a second after 16 ticks, then every 6, and stops at the wall.
- playfield: holding down falls a row every 2 ticks and locks on touching down in Classic.
- playfield: in Classic a grounded pair can slide sideways before its gravity tick, then locks on that tick.
- playfield: in Classic `hardDrop` does nothing.
- playfield: in Modern `hardDrop` locks at the ghost row in the same tick and emits `piece.locked` with `hard: true`.
- playfield: in Modern a grounded pair locks 15 ticks after the last move, and never later than 30 ticks after first touching down even when moved every tick.
- playfield: `ghostPlacement` matches where a hard drop lands.
- playfield: gravity uses one index faster after 10 pieces have locked.
- playfield: a lock that completes a line emits `line.cleared` with the cells and chain 1, shows the cells as clearing for 18 ticks, then removes them, and `trianglesLeft` and the score drop and rise by the rule (one triangle at low speed is 100; two in one move are 300).
- playfield: a lock whose clear lets a square fall into a second line emits `chain.step` with chain 2 and one `move.settled` with `lines: 2`.
- playfield: the score multiplier is 2 at medium and 3 at high.
- playfield: a half locked above row 0 is discarded and the other half stays.
- playfield: a move that clears two lines puts one batch of two colours in `outbox` and emits `junk.sent`; a one-line move puts nothing.
- playfield: a batch pushed to `inbox` drops before the next spawn as loose squares at row 0 of the stream's columns, raises `junkApplied` to 1, emits `junk.dropped`, and falls to rest before the spawn.
- playfield: junk that completes a line clears it and scores, and sends no junk.
- playfield: clearing the last triangle ends in phase `cleared` with `playfield.cleared`, and no further pair spawns.
- playfield: a spawn onto an occupied cell ends in `toppedOut` with `playfield.toppedOut`.
- playfield: two playfields with the same config and the same intents have equal hashes after every `move.settled`; locking one piece a column over makes the hashes differ after that move.
- playfield: a soft drop into the resting row does not lock on that tick and locks 2 ticks later with down still held (Classic).
- playfield: in Modern, soft drop and gravity never lock a grounded pair, and a pair that slides off a ledge and lands again still locks once it has been grounded 30 ticks in total.
- playfield: a batch pushed to the inbox during the `entering` wait does not drop before that spawn; it drops after the next move settles.
- playfield: two triangles cleared by one junk batch score 100 then 200, starting a fresh ladder after the move before it.
- playfield: both final events carry a `FinishRecord` whose hash equals `hashPlayfield` at that point.
- hash: the hash ignores timers (two playfields that reach the same settled board by different timing hash the same) and changes when a cell, the score or `junkApplied` changes.
- replica: a playfield played by scripted intents for 30 pieces emits `move.settled` records; a second playfield built from the same config and fed only those records through `applyMove` reports ok and the same hash after each.
- replica: the same with junk batches pushed into the first playfield's inbox mid-run and into the replica's inbox in the same order, using `junkApplied` to place them.
- replica: when landing junk clears the last triangle, or fills a spawn cell so the next spawn tops out, the replica fed the earlier move records and then the `FinishRecord` through `applyFinish` reports ok and ends in the same phase.
- replica: a record with a wrong hash returns `{ ok: false, reason: 'hash' }`, and a record whose index is not the next piece returns `reason: 'order'`.
- match: a solo match has one seat; clearing its board sets status `between`, and `nextGame` starts the next level with a new board and the score kept, emitting `level.started`.
- match: a solo top-out sets status `over`.
- match: in a two-seat match both seats draw the same pair sequence and, on the same level, the same board.
- match: a batch in seat 0's outbox reaches seat 1's inbox on the same tick with `junk.queued`; in solo the outbox is emptied and nothing is queued.
- match: when seat 1 tops out seat 0 wins the game; `wins` rises, `nextGame` starts game 2 with a different sequence, and the third win sets status `over` with `match.ended`.
- match: both seats clearing on the same tick, or both topping out on the same tick, is a draw that adds no win; if one clears and the other tops out on the same tick, the one that cleared wins.
- match: with `evenItOut` the winner's level and speed move one ladder step up for the next game and the loser's stay.

| Lane | Size | Owns files | Reads | Tests | Model | Status | Branch | Done when |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| a | L | games/square-up/src/logic/generate.ts, games/square-up/src/logic/pair.ts, games/square-up/src/logic/resolve.ts, games/square-up/src/logic/junk.ts, games/square-up/src/logic/playfield.ts, games/square-up/src/logic/active.ts, games/square-up/src/logic/settle.ts, games/square-up/src/logic/replica.ts, games/square-up/src/logic/match.ts, games/square-up/src/logic/hash.ts, games/square-up/src/engine/capture-stages.ts, games/square-up/src/logic/replica.test.ts, games/square-up/src/logic/match.test.ts, games/square-up/src/logic/logic-regressions.test.ts | plan Rules settled and Contracts, games/square-up/src/logic/types.ts, games/square-up/src/logic/events.ts, games/square-up/src/logic/grid.ts, templates/phaser-2d/src/logic/world.ts | games/square-up/src/logic/generate.test.ts, games/square-up/src/logic/pair.test.ts, games/square-up/src/logic/resolve.test.ts, games/square-up/src/logic/junk.test.ts, games/square-up/src/logic/playfield.test.ts, games/square-up/src/logic/replica.test.ts, games/square-up/src/logic/match.test.ts, games/square-up/src/logic/hash.test.ts | opus | merged | sprint/square-up-1a | logic tests pass |
| b | M | games/square-up/src/engine/view/textures.ts, games/square-up/src/engine/view/playfield-view.ts, games/square-up/src/engine/view/fx.ts, games/square-up/src/engine/view/cell-motion.ts, games/square-up/src/engine/view/cell-motion.test.ts, games/square-up/src/engine/view/particles.ts | plan Contracts, games/square-up/src/engine/view/palette.ts, games/square-up/src/engine/scenes/play.ts, games/square-up/design/phone-solo.jpg, games/square-up/design/shape-kit.html.txt | | opus | merged | sprint/square-up-1b | kit and clearing stage captures match the mocks |
| c | M | games/square-up/src/engine/view/kit-shapes.ts, games/square-up/src/engine/view/kit-view.ts, games/square-up/src/engine/view/kit-layout.ts, games/square-up/src/engine/view/hud.ts | plan Contracts, games/square-up/src/engine/view/palette.ts, games/square-up/src/engine/view/pop-text.ts, games/square-up/design/phone-solo.html.txt, games/square-up/design/desktop-solo.html.txt | | sonnet | merged | sprint/square-up-1c | kit stage captures match the mocks at both viewports |
| d | M | games/square-up/src/engine/audio/ | plan Contracts, games/square-up/src/logic/events.ts, games/rush-racers/src/engine/audio/index.ts, games/rush-racers/src/engine/audio/synth.ts | | sonnet | merged | sprint/square-up-1d | audio tests it writes pass; sound plays in dev |

Lane a is one lane although it is large: its modules form one state machine with no seam a test can stand on, and the trivial tables it would otherwise carry are implemented in the scaffold. Lanes b, c and d have no scaffold tests; b and c are checked by captures against the mocks, and d writes its own tests for the pure sequencer and event-to-sound mapping. Their briefs are in "Lane briefs for the first phase" below.

### Phase 2: The full solo game

Demo: title with Solo and Settings, difficulty pick, the first-board tutorial once, pause, level and game-over panels with best scores, settings (pace, ghost, music track, sound, reduced motion, high contrast), on a phone and a desktop.
Depends on: phase 1
Scaffold: 05f5ce78d3348164e5ba1ba309a58fafe140a4b7
Tag: square-up-phase-2

| Lane | Size | Owns files | Reads | Tests | Model | Status | Branch | Done when |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| a | M | games/square-up/src/engine/runtime.ts, games/square-up/src/engine/runtime.test.ts, games/square-up/src/engine/flow/, games/square-up/src/engine/debug.ts, games/square-up/src/engine/game.ts, games/square-up/scenarios/, games/square-up/tests/smoke.spec.ts, games/square-up/DESIGN.md, games/square-up/src/engine/scenes/play.ts, games/square-up/src/engine/scenes/menu.ts | src/engine/panels.ts, src/logic/tutorial.ts | src/engine/runtime.test.ts | opus | merged | sprint/square-up-2a | flow tests and scenarios pass |
| b | M | games/square-up/src/engine/scenes/menu.ts, games/square-up/src/engine/scenes/play.ts, games/square-up/src/engine/view/panel-view.ts, games/square-up/src/engine/view/pause-button.ts, games/square-up/src/engine/view/logo.ts, games/square-up/src/engine/view/panel-geometry.ts, games/square-up/src/engine/view/kit-view.ts | src/engine/panels.ts, design/ | | sonnet | merged | sprint/square-up-2b | panel stage captures match the kit's sticker style |
| c | M | games/square-up/src/logic/bot.ts, games/square-up/src/logic/bot.test.ts, games/square-up/src/logic/tutorial.ts, games/square-up/src/logic/tutorial.test.ts | src/logic/ | src/logic/bot.test.ts, src/logic/tutorial.test.ts | sonnet | merged | sprint/square-up-2c | bot and tutorial tests pass |
| d | S | games/square-up/src/engine/panels.ts, games/square-up/src/engine/panels.test.ts, games/square-up/src/logic/best.ts, games/square-up/src/logic/best.test.ts | src/logic/save.ts, src/logic/difficulty.ts | src/engine/panels.test.ts, src/logic/best.test.ts | sonnet | merged | sprint/square-up-2d | panel and best-score tests pass |

Phase 2 contracts (in the phase 2 scaffold commit, which I write when phase 1 tags):

    // src/engine/panels.ts: pure data for every menu and overlay; no Phaser, no runtime
    type PanelId = 'title' | 'difficulty' | 'settings' | 'pause' | 'levelClear' | 'gameOver' | 'tutorial'
    interface PanelItem { id: string; label: string; value?: string; hint?: string }
    interface PanelStat { label: string; value: string }
    interface Panel { id: PanelId; title: string; stats: PanelStat[]; items: PanelItem[]; cursor: number; note?: string }
    type PanelAction =
      | { type: 'open'; panel: 'title' | 'difficulty' | 'settings' }
      | { type: 'play'; difficulty: DifficultyId } | { type: 'tutorial' }
      | { type: 'settings'; settings: Settings }
      | { type: 'resume' } | { type: 'next' } | { type: 'retry' } | { type: 'quit' } | { type: 'none' }
    titlePanel(): Panel
    difficultyPanel(save: SaveData): Panel                  // six items, value = level and speed, hint = best score; cursor on save.settings.difficulty
    settingsPanel(settings: Settings): Panel                // pace, ghost, music, sound, reduced motion, high contrast, show tutorial, back
    pausePanel(): Panel                                     // resume, retry, quit
    levelClearPanel(result: RunResult): Panel               // stats, then next level
    gameOverPanel(result: RunResult, best: Best | null, isBest: boolean): Panel   // stats, then retry, change difficulty, title
    tutorialPanel(step: TutorialStep): Panel                // title = the step's prompt, one item: skip
    moveCursor(panel: Panel, delta: -1 | 1): Panel          // wraps
    activate(panel: Panel, settings: Settings, direction: -1 | 0 | 1): PanelAction   // 0 is confirm; -1 and 1 cycle a settings value

    // src/logic/best.ts
    interface RunResult { difficulty: DifficultyId; level: number; score: number; triangles: number; bestChain: number; ticks: number }
    recordBest(save: SaveData, result: RunResult): { save: SaveData; isBest: boolean }   // keeps the higher score and the higher level separately

    // src/logic/tutorial.ts
    type TutorialStepId = 'move' | 'line' | 'chain' | 'done'
    interface TutorialStep { id: TutorialStepId; prompt: string }
    interface Tutorial { match: Match; step: TutorialStep }
    createTutorial(events: EventSink<GameEvent>): Tutorial
    stepTutorial(tutorial: Tutorial, intent: Intent): void      // steps the match and moves to the next step when its goal is met

    // src/logic/bot.ts
    interface BotSkill { reactionTicks: number; mistakeRate: number; lookahead: 0 | 1 }
    BOT_SKILLS: readonly BotSkill[]                             // five, weakest first
    interface Bot { skill: BotSkill; rng: Rng; target: Placement | null; wait: number }
    createBot(skill: BotSkill, seed: number): Bot
    botIntent(bot: Bot, pf: Playfield): Intent                  // reads pf, never writes it
    bestPlacement(pf: Playfield, lookahead: 0 | 1): Placement   // searches on grid copies with settleLock

    // runtime (lane a)
    runtime.panel: Panel | null                                 // the menu on the 'menu' scene, or the overlay on 'play'
    runtime.press(index: number): void                          // a pointer tap on an item: moves the cursor there and confirms
    runtime.togglePause(): void
    SceneKey = 'boot' | 'menu' | 'play'
    stages added: title, difficulty, settings, paused, levelClear, gameOver (literal panels, frozen)

Test cases:

- runtime.test.ts: boot with no save lands on the title; confirm on Solo with `tutorialSeen` false starts the tutorial and with it true opens difficulty; picking a difficulty starts a match at that level and speed and saves the pick; pause freezes the match tick count and resume continues it; pause is refused during a staged match; clearing a level shows the level-clear panel and confirm starts the next level with the score kept; a top-out shows game over, writes the best score once and marks it as a new best only when it beats the saved one; retry gets a different board seed; changing a setting persists it and applies it (track change calls `setTrack`, sound off stops `onEvents`, reduced motion and high contrast are readable by the scenes); finishing or skipping the tutorial sets `tutorialSeen` and opens difficulty; a failed save write leaves play running.
- panels.test.ts: every panel's items in order; `moveCursor` wraps both ways; `activate` on each title item returns its action; cycling pace, music and each toggle returns the changed settings and nothing else changes; the difficulty panel shows a best score only where one is saved; the game-over panel says "new best" only when `isBest`.
- best.test.ts: a first result is a best; a lower score with a higher level raises only the level; a tie is not a new best; other difficulties are untouched; the input save is not mutated.
- tutorial.test.ts: the steps run move, line, chain, done in order; moving and rotating once each ends `move`; a scripted drop that makes a line ends `line`; a scripted drop that sets off a two-step chain ends `chain`; the tutorial cannot top out (a board that fills resets the step); the same intents give the same hashes.
- bot.test.ts: `bestPlacement` takes an open line of four when one is available; it never returns a placement that does not fit; `botIntent` steers the active pair to its target and reaches it within the piece's fall time at every speed; the same seed gives the same game; over 20 seeds skill 5 clears a Chill board more often than skill 1 and tops out less; `botIntent` leaves the playfield's hash unchanged.
- scenarios: `title-to-play` (title, solo, pick Chill, a pair is falling), `pause-resume`, `level-clear` (a staged one-triangle board, drop the pair, panel, next level), `game-over-best` (a staged near-full board, top out, best saved), `settings-persist`. Smoke pins the world hash of a scripted 300-tick run across browsers and walks title to play on the phone.

#### Lane a brief (phase 2)

- Goal: the whole solo flow in the runtime: title, difficulty, tutorial, play, pause, level results, game over, settings, best scores.
- Interface: `runtime.panel`, `press`, `togglePause` and the stage names above; panels come only from `panels.ts`, bests only from `recordBest`, the tutorial only from `tutorial.ts`. Scenes read `runtime.panel`, `runtime.match` and `runtime.settings` and never change them.
- Behavior: menus take up, down, left, right and confirm (a rotate button also confirms, pause or escape goes back); the cursor moves on the press, with the logic-style 16 then 6 tick repeat while held. In play, pause opens the pause panel and stops match ticks, audio events and the run clock; the tab losing focus pauses too. Run stats (triangles cleared, best chain, ticks) are counted from events into `flow/run-stats.ts`. On level clear the panel shows after the board's burst (40 ticks) and confirm calls `nextGame`. On top-out the game-over panel shows after the grey-out (60 ticks), the result goes through `recordBest` and one save write. Settings changes save at once; a palette or motion change restarts the current scene so views rebuild. The tutorial runs on the play scene with the tutorial panel as a strip that never covers the board. Music: the saved track plays in play, stops on the title, and ducks under panels by `setMuted` only when sound and music are both off.
- Decisions already made: one `panel` at a time, no stack; back from difficulty or settings goes to the title. Flow state lives in `flow/` as plain functions over a small state object so `runtime.ts` stays under 300 lines. No Phaser import in any file this lane owns except `game.ts`.
- Out of scope: versus, the CPU in play, an attract demo, online, key remapping, any view file.
- Done when: `pnpm arcade test square-up src/engine/runtime.test.ts src/engine/flow` and the five scenarios pass (`pnpm arcade test square-up scenarios` is not a Vitest path: run them with `pnpm exec playwright test` as `tests/scenarios.spec.ts` does), and `pnpm arcade check square-up --skip-tests` is clean.

#### Lane b brief (phase 2)

- Goal: draw panels and menus in the mock's sticker style and make them work by touch.
- Interface: `PanelView { constructor(scene); layout(layout: Layout, mode: 'screen' | 'overlay' | 'strip'); show(panel: Panel | null): void; destroy() }`, a `menu` scene that shows `runtime.panel` over the kit with the Square Up logo on the title, and the play scene showing `runtime.panel` as an overlay (or a strip under the HUD for the tutorial). Item taps call `runtime.press(index)`; a small round paper pause button at the top-left on touch layouts calls `runtime.togglePause()`.
- Behavior: a panel is an off-white sticker with a 3px ink border and a hard ink shadow, on a sprinkle-pattern backing that covers the board for pause (hiding it). The title is Dela Gothic One with the outline and hard shadow from `pop-text.ts`; items are sticker buttons in lower-case Archivo, the selected one filled yellow and nudged up-left off its shadow; values sit right-aligned in pink; stats are outlined numbers over lower-case labels like the HUD. The logo is "square up" stacked in two lines with a pink square and a yellow triangle beside it. Motion: a panel drops in with a 120 ms ease and a 2-frame squash; the selected item hops 2px when the cursor lands; a new best stamps in with a starburst. All of it is skipped under `runtime.settings.reducedMotion`. Text never clips at 390 by 844 or 1440 by 900; items are at least 44 CSS px tall on touch.
- Decisions already made: one `PanelView` class for every panel; flat vector only; colours from `paletteFor(runtime.settings.highContrast)`; no DOM elements.
- Out of scope: the flow (what a panel's items do), the HUD, the kit, the board view.
- Done when: captures of `--query stage=title`, `stage=difficulty`, `stage=settings`, `stage=paused`, `stage=levelClear` and `stage=gameOver`, each with `--mobile` and at `--viewport 1440x900`, read from the run folder, show panels in the kit's style with nothing clipped, and `pnpm arcade check square-up --skip-tests` is clean.

#### Lane c brief (phase 2)

- Goal: the CPU player and the first-board tutorial, as logic.
- Interface: `bot.ts` and `tutorial.ts` as in the contracts. Both import only logic files.
- Behavior, bot: `bestPlacement` lists every placement the active pair can reach by sliding and rotating at its current row and dropping (each column, four orientations, filtered with `fits` at the drop row), copies the playfield's grid for each, resolves it with the same functions `settleLock` uses, and scores the result: triangles cleared weigh most, then lines, then a low stack, few holes above triangles, and same-colour neighbours next to triangles; with `lookahead` 1 it adds the best score for the next pair. `botIntent` waits `reactionTicks` after a spawn, picks a target (with probability `mistakeRate` a random legal one instead), then rotates and slides toward it one input at a time and holds down once aligned. Five skills from slow and error-prone to fast with lookahead. Tutorial: three steps on fixed small boards with scripted pair colours (the tutorial sets the playfield's grid and next pair at each step start); prompts are short and lower case ("move with the arrows, turn with z and x", "line up four of a colour", "clear one line so another falls into place").
- Decisions already made: the bot reads a playfield and returns an intent, so it plays by the same rules and timing as a person and works on a replica or a local board alike. No randomness outside the bot's own rng. No tuning harness yet; phase 3 tunes skills against the handicap table.
- Out of scope: any engine file, match changes, the handicap simulation.
- Done when: `pnpm arcade test square-up src/logic/bot.test.ts src/logic/tutorial.test.ts` passes and `pnpm arcade check square-up --skip-tests` is clean.

#### Lane d brief (phase 2)

- Goal: the panel data for every menu and overlay, and best-score recording.
- Interface: `panels.ts` and `best.ts` as in the contracts.
- Behavior: the test-case list is the specification. Labels are lower case and short ("solo", "settings", "pace", "music", "ghost", "sound", "reduced motion", "high contrast", "show tutorial", "back", "resume", "retry", "quit", "next level", "change difficulty"). Values read "classic"/"modern", "track a"/"track b"/"off", "on"/"off". A difficulty item's value is its level and speed ("level 7, medium") and its hint is the saved best ("best 12,450") or nothing. Scores are formatted with thousands separators; time as m:ss from ticks.
- Decisions already made: panels are plain objects built fresh each time; no classes, no i18n layer, no validation beyond types.
- Out of scope: drawing, input handling, saving.
- Done when: `pnpm arcade test square-up src/engine/panels.test.ts src/logic/best.test.ts` passes and `pnpm arcade check square-up --skip-tests` is clean.

### Phase 3: Versus CPU and versus on one device

Demo: from the title, Versus CPU and Versus (this device): two boards, junk flying to the incoming tray, first to 3, difficulty per seat, Even it out, CPU skill 1 to 5.
Depends on: phase 2
Scaffold: a0d053b55985fc5202c491b7c7b61e217b99d479
Tag: square-up-phase-3

| Lane | Size | Owns files | Reads | Tests | Model | Status | Branch | Done when |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| a | M | games/square-up/src/engine/runtime.ts, games/square-up/src/engine/runtime.test.ts, games/square-up/src/engine/flow/, games/square-up/src/engine/seats.ts, games/square-up/src/engine/input.ts, games/square-up/src/engine/panels.ts, games/square-up/src/engine/panels.test.ts, games/square-up/src/engine/debug.ts, games/square-up/src/engine/capture-stages.ts, games/square-up/src/engine/game.ts, games/square-up/scenarios/, games/square-up/tests/smoke.spec.ts, games/square-up/DESIGN.md | src/logic/match.ts, src/logic/bot.ts | src/engine/runtime.test.ts, src/engine/panels.test.ts, src/engine/flow | opus | merged | sprint/square-up-3a | versus flow tests and scenarios pass |
| b | M | games/square-up/src/engine/view/tray.ts, games/square-up/src/engine/view/versus-hud.ts, games/square-up/src/engine/layout.ts, games/square-up/src/engine/layout.test.ts, games/square-up/src/engine/scenes/play.ts, games/square-up/src/engine/view/hud.ts, games/square-up/src/engine/view/playfield-view.ts, games/square-up/src/engine/view/kit-layout.ts, games/square-up/src/engine/view/panel-geometry.ts, games/square-up/src/engine/view/panel-geometry.test.ts, games/square-up/src/engine/view/panel-view.ts | design/desktop-versus.jpg, src/engine/seats.ts | src/engine/layout.test.ts | sonnet | merged | sprint/square-up-3b | versus stage captures match the mock on desktop and fit on a phone |
| c | M | games/square-up/src/logic/handicap/, games/square-up/src/logic/bot.ts, games/square-up/src/logic/bot.test.ts, games/square-up/src/logic/bot-eval.ts, games/square-up/package.json, games/square-up/vite.config.ts | src/logic/match.ts, games/rush-racers/package.json | src/logic/handicap, src/logic/bot.test.ts | sonnet | merged | sprint/square-up-3c | the skill ladder holds in simulation |
| d | M | games/square-up/src/logic/generate.ts, games/square-up/src/logic/generate.test.ts, games/square-up/src/logic/scoring.ts, games/square-up/src/logic/scoring.test.ts, games/square-up/src/logic/settle.ts, games/square-up/src/logic/playfield.ts, games/square-up/src/logic/playfield.test.ts, games/square-up/src/logic/replica.ts, games/square-up/src/logic/replica.test.ts, games/square-up/src/logic/hash.ts, games/square-up/src/logic/events.ts, games/square-up/src/logic/types.ts, games/square-up/src/logic/extras.test.ts, games/square-up/src/engine/view/fx.ts, games/square-up/src/engine/view/hud.ts, games/square-up/src/engine/view/heat-meter.ts, games/square-up/src/engine/audio/sfx.ts, games/square-up/src/engine/capture-stages.ts, games/square-up/DESIGN.md, games/square-up/src/engine/audio/sfx.test.ts, games/square-up/src/engine/layout.test.ts, games/square-up/src/engine/layout.ts, games/square-up/src/engine/view/callout.test.ts, games/square-up/src/engine/view/callout.ts, games/square-up/src/engine/view/hud-stat.ts, games/square-up/src/engine/view/playfield-view.ts, games/square-up/src/logic/bot.test.ts, games/square-up/src/logic/logic-regressions.test.ts | src/logic/ | src/logic/generate.test.ts, src/logic/scoring.test.ts, src/logic/extras.test.ts, src/logic/replica.test.ts | opus | merged | sprint/square-up-3d | seeded squares, combo and streak scoring tested, callouts and the heat meter captured |

Phase 3 contracts (in the scaffold commit):

    // src/engine/seats.ts
    interface SeatInfo { name: string; kind: 'human' | 'cpu' | 'remote' }
    runtime.seats: readonly SeatInfo[]            // by seat, set by the flow with the match; SOLO_SEATS in solo
    stage 'versus'                                // a frozen two-seat match from the mock: wins 2 to 1, three junk squares in seat 0's inbox, seats "you" and "cpu"

    // what views read for versus, all existing logic state
    match.config.mode === 'versus', match.wins, match.config.winsNeeded, match.handicaps[seat]
    match.seats[seat].inbox: JunkBatch[]          // junk on its way to this seat, oldest first
    match.seats[seat].trianglesLeft, .next

    // lane a adds
    PanelId += 'versusSetup' | 'gameResult' | 'matchOver'
    launch params: ?scene=play&mode=cpu|local[&skill=1..5], and ?setup= applies to seat 0 of a versus match too
    input actions: a second key set (see lane a's brief)

    // lane c adds
    src/logic/handicap/sim.ts: simulateGame, simulateMatch (headless bot against bot)

Test cases:

- runtime.test.ts: the title lists solo, versus cpu, versus, settings, and leaves out versus on a touch device; versus cpu opens the setup panel with your difficulty, cpu skill, even it out, start, back; left and right cycle each value; start makes a two-seat versus match at the picked difficulty with `seats` you and cpu, first to 3, the saved pace; the cpu seat locks pieces with no input; in local versus the first key set moves only seat 0 and the second only seat 1, and in solo either set moves the pair; a finished game shows the result panel 60 ticks later with the wins; confirm starts the next game on new boards; with even it out on the winner's handicap is one step up in the next game and with it off it is unchanged; the third win shows match over; rematch starts at 0 to 0 on a new seed with the starting handicaps; pause stops both seats; a versus match never writes a best score; the same seed and inputs give the same hashes for both seats.
- panels.test.ts: the setup panel's rows for cpu and for local; cycling skill wraps 1 to 5; the result panel names the winner by seat name and says "draw" for none; match over lists rematch, change setup, title.
- layout.test.ts: at 1440 by 900 two equal boards with a centre column between them that holds the score card and the tray without touching either board; at 390 by 844 with touch, seat 0's board has cells of at least 28 px, seat 1's mini board has cells of at least 10 px and sits in a column beside it, and nothing overlaps the touch controls or the top bar.
- handicap (fast): `simulateGame` gives the same result for the same seed, always ends inside its tick cap, and a mirrored config gives the mirrored result. Slow, in the `handicap` project: over 40 first-to-3 matches at equal difficulty each skill beats the one below it in at least 55 percent and a mirror match lands between 35 and 65 percent; alone, skill 5 clears a Chill board in at least 18 of 20 seeds and skill 1 in at least 8.
- scenarios: `versus-cpu-game` (`?scene=play&mode=cpu&setup=oneTriangle`: drop the pair, the result panel names you, wins 1 to 0, confirm starts the next game), `versus-local-keys` (`mode=local`: the first key set moves seat 0's pair and leaves seat 1's alone), `title-to-versus` (title, versus cpu, start, two boards playing). Smoke pins both seats' hashes for a scripted 300-tick `mode=cpu` run across browsers.

#### Lane a brief (phase 3)

- Goal: versus against the CPU and versus on one device, from the title to a finished first-to-3 match and a rematch.
- Interface: the contracts above. Panels stay plain data from `panels.ts`; the bot comes only from `src/logic/bot.ts` (`createBot(BOT_SKILLS[skill - 1], seed)`, `botIntent(bot, playfield)`); matches only from `createMatch` with `mode: 'versus'`, `winsNeeded: 3`.
- Behavior: the title gains "versus cpu" and "versus" between solo and settings; "versus" (two people, one keyboard) is left out when the device is touch. Each opens one setup panel: for cpu, "your level" (the six names), "cpu skill" (1 to 5), "even it out" (on by default), start, back; for local, "player 1" and "player 2" levels in place of the first two rows. The cpu plays at your difficulty, so skill is the only lever. Picks last for the session and are not saved: no save shape change. Each tick the flow builds one intent per seat: a human seat from the input, the cpu seat from `botIntent`. Keys: the actions today become the second key set (arrows, Z and X, K turn left, L turn right, and touch); a new set `altLeft`, `altRight`, `altDown`, `altUp`, `altRotateCcw`, `altRotateCw` takes W A S D with F and G. Solo, menus and versus cpu read either set; local versus gives the alt set to seat 0 (the left board) and the other to seat 1. A game ends as the match decides; 60 ticks later the result panel shows ("you win", "cpu wins", "player 2 wins", "draw", the games as "2 - 1", and each seat's level for the next game when even it out moved one), confirm calls `nextGame`. When a seat reaches 3 the match-over panel shows instead (rematch, change setup, title). Pause works as in solo and stops both seats. Music follows the play rules already there. The bot's seed is mixed from the match seed so a seed replays the same match. `debugSummary` gains the mode and seat names. `runtime.ts` is at 300 lines: versus goes in new `flow/` files (`versus-flow.ts`, `seat-intents.ts`) and the runtime only delegates.
- Decisions already made: no "exact" level picker, no cpu difficulty separate from yours, no saved versus settings, no versus stats or bests. Draws replay: a draw adds no win and the next game starts. `?setup=` shapes seat 0 only, which is how tests end a game fast (oneTriangle wins it, nearFull loses it).
- Out of scope: any view or layout file, bot tuning, online play.
- Done when: `pnpm arcade test square-up src/engine/runtime.test.ts src/engine/panels.test.ts src/engine/flow` passes, the three scenarios and the existing six pass (`pnpm exec playwright test tests/scenarios.spec.ts` from the game folder), `pnpm arcade check square-up --skip-tests` is clean, and DESIGN.md covers versus, the keys and the launch params.

#### Lane b brief (phase 3)

- Goal: draw a versus match as `design/desktop-versus.jpg` shows it, and make it fit a phone.
- Interface: `computeLayout(viewport, 2)` gains what the versus views need (name and next slots per seat, a score card, a tray per receiving seat, triangle counts) as rectangles on `Layout`; `TrayView` and `VersusHud` are Phaser views built and synced from `scenes/play.ts` with `rt.match` and `rt.seats`. Solo layout and views do not change.
- Behavior, desktop (1440 by 900, compare with the mock by reading both images): two equal boards; above each, the seat's name in the outlined display type (seat 0 yellow, seat 1 pink) over "level 7, medium pace", with "next" and the next pair at the board's top right; between the boards a tilted sprinkle card with the games as "2-1" and a sticker reading "games won, first to 3", under it a sticker tray titled "incoming for you" (or "incoming for cpu" when junk is headed the other way; show the local human's tray in versus cpu, both seats' in local versus, stacked) holding one square per junk square in `inbox`, oldest batch first, and under that each seat's triangle count with a label ("your triangles", "cpu's triangles"). Phone portrait (390 by 844 with touch, used for versus cpu): seat 0's board at the left with cells of at least 28 px, and a column to its right with seat 1's whole board as a mini view (cells at least 10 px, no ghost, no key legend), the games score, the tray and the next pair; the pause button and top bar stay clear. Motion, skipped under `rt.settings.reducedMotion`: a junk square pops into the tray with a small overshoot when `junk.queued` arrives and the tray's squares fly up into the board when `junk.dropped` fires; the score card's digit stamps when a win lands. Key legends: none in versus cpu beyond solo's, and in local versus one small legend per board (W A S D with F and G on the left, arrows with K and L on the right).
- Decisions already made: flat vector only, colours from the palette, text through `pop-text.ts` and the HUD's label style; depths as now (boards 19, effects 20, pair 21, panels above). `playfield-view.ts` is over its size budget: add nothing to it beyond a "mini" option, and put new code in the two new view files. Develop against `pnpm arcade see square-up --viewport 1440x900 --query stage=versus` and the same with `--mobile`; the stage's seats are "you" and "cpu".
- Out of scope: the flow, panels, input, the online lobby, solo's layout.
- Done when: captures of the versus stage at 1440 by 900 and on the phone, read from the run folder, match the mock's arrangement with nothing clipped or overlapping, solo captures (`stage=kit`, desktop and phone) are unchanged, `pnpm arcade test square-up src/engine/layout.test.ts` passes and `pnpm arcade check square-up --skip-tests` is clean.

#### Lane c brief (phase 3)

- Goal: make the five CPU skills a ladder a person can feel, proven by headless bot-against-bot simulation.
- Interface: `src/logic/handicap/sim.ts` with `simulateGame(config: { seed, pace, seats: [Handicap, Handicap], skills: [number, number], maxTicks }): { winner: 0 | 1 | null; ticks: number }` and `simulateMatch` (first to 3 with even it out as an option, returning the match winner and the games), both built on `createMatch`, `stepMatch`, `nextGame`, `createBot` and `botIntent` with nothing mocked; `soloClear(skill, handicap, seed, maxTicks)` for the alone checks. `BOT_SKILLS` keeps its shape and its five entries.
- Behavior: today the strongest skill cleared a Chill board in only 5 of 20 thirty-second games, so start by finding out why (too short a cap, a weak evaluation, slow steering) and fix the cause in `bot.ts`: the evaluation weights, the reaction and mistake numbers, and steering speed are all yours to tune. Skill 5 should play like a good player (clears Chill nearly always, sets up two-line moves that send junk); skill 1 like a beginner who still finishes easy boards (slow, often misplaces, never stalls). Fast tests run in the normal suite; the ladder checks in the test-case list run in a slow Vitest project named `handicap`, set up the way `games/rush-racers` sets up its `difficulty` project (a script `test:handicap`, a test group `@handicap`, kept out of the default run). After tuning, measure how first-to-3 matches go between unequal skills with even it out on and off (5 against 3, 4 against 2, 3 against 1, 40 matches each) and put that table in your report; it is information, not a test.
- Decisions already made: the bot still reads a playfield and returns an intent, with no randomness outside its own rng; no new rule such as a junk cap; simulations step whole matches tick by tick, so keep match counts as low as the bands allow and the slow project under about two minutes.
- Out of scope: any engine file, the match rules, saved settings.
- Done when: `pnpm arcade test square-up src/logic/bot.test.ts src/logic/handicap` passes, the `handicap` project passes, `pnpm arcade check square-up --skip-tests` is clean, and the report carries the measured table and what was changed in the bot.

#### Lane d brief (phase 3, added on request)

- Goal: three additions Riley asked for after seeing the game: harder boards start with some squares in the way, a move that clears two or more lines scores a combo, and clearing triangles in quick succession builds a streak that multiplies points.
- Seeded squares: `clutterCount(level)` is 0 below level 7, then `min(level - 5, 12)` (2 at Fly, 5 at Rad, 9 at Wicked, 12 at Gnarly). After the triangles are placed, that many single unlinked squares are placed with the board's rng on empty cells of the triangle rows whose cell below is the floor, a triangle or another square, so none falls. A square is never placed where it would make three or more of one colour in a row or column, and never in a cell that leaves a triangle with no empty orthogonal neighbour. Boards below level 7 come out exactly as before for every seed. `trianglesLeft` still counts only triangles.
- Combo: a move (one lock plus its chain) that clears 2, 3, or 4 or more lines in total adds 100, 300 or 600 points, times 1, 2, 3 for low, medium, high, on top of its triangle points, whether or not the lines held triangles. `move.settled` already carries `lines`; add the points to the event. Junk-caused clears earn no combo.
- Streak: a move that clears at least one triangle within the streak window of the previous such move's lock tick raises `streak` by 1 (it starts at 0 and stops at 5); a triangle-clearing move outside the window sets it back to 0; other moves leave it alone. The window is 600, 480, 360 ticks for low, medium, high. A move's triangle points are multiplied by `(4 + streak) / 4` using the streak before the move. Streak state lives on the playfield, resets with each level, and is driven only by lock ticks, so a replica reproduces it from `MoveRecord.tick` and hashes still agree (score is in the hash). Junk-caused clears neither use nor change it. Emit `streak.changed` with the seat, the streak and the tick it expires.
- Views (solo only; versus shows no score): the callout that shows "chain x2" also shows "double", "triple" and "mega" for combos, in the same style; the HUD's score card gains a small heat meter (`view/heat-meter.ts`): five segments that fill with the streak and a bar that drains until the window closes, drawn in the palette's pink and yellow, with a one-frame pop when a segment lights and nothing moving under reduced motion. A short rising blip per streak step in `audio/sfx.ts`, in the style of the sounds there. Add a `heat` capture stage (the kit board with streak 3 and a "triple" callout showing) so it can be captured on phone and desktop.
- Decisions already made: versus rules, attacks and the handicap ladder do not change, and seeded squares apply in versus through the level like triangles do. No new setting. Integers only.
- Test cases: generate: counts per level; levels 0 to 6 hash-identical to before for 50 seeds (pin by comparing with a generator call that skips clutter); no square unsupported, none completing three in a line, every triangle keeps an empty neighbour, over levels 7 to 20 and 200 seeds; same seed gives the same board. scoring: combo table by lines and speed; streak multiplier values. extras (through `createPlayfield`/`stepPlayfield` with ASCII boards): a double scores its bonus and reports it; two triangle clears inside the window raise the streak and the second scores at 5/4; one outside resets; a non-clearing move between them changes nothing; the cap; a new level starts at 0; a junk-caused clear leaves streak and combo alone. replica: a replica fed the live board's records ends each move with the same hash and score across a 40-piece bot game with streaks in it.
- Out of scope: match.ts, bot.ts, src/net, panels, the versus HUD.
- Done when: `pnpm arcade test square-up src/logic/generate.test.ts src/logic/scoring.test.ts src/logic/extras.test.ts src/logic/replica.test.ts src/logic/playfield.test.ts src/logic/hash.test.ts` passes, `pnpm arcade check square-up --skip-tests` is clean, the `heat` stage is captured and read on phone and desktop, and DESIGN.md describes all three.

### Phase 4: Versus online

Demo: two browsers, create a room in one and open its link in the other, both pick a difficulty and ready up, play first to 3 with the opponent's board updating once per piece, then rematch.
Depends on: phase 3
Scaffold: d52c70323ae319d8f4408554625fa463e146cf22
Tag: square-up-phase-4

Lanes a and b touch only `src/net/` and start while phase 3 is still building; lane c waits for phase 3 and for a and b.

| Lane | Size | Owns files | Reads | Tests | Model | Status | Branch | Done when |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| a | M | games/square-up/src/net/codec.ts, games/square-up/src/net/codec.test.ts, games/square-up/src/net/session.ts, games/square-up/src/net/session.test.ts, games/square-up/src/net/session-result.ts, games/square-up/src/net/session-result.test.ts, games/square-up/src/net/messages.ts, games/square-up/src/net/messages.test.ts, games/square-up/src/net/net-regressions.test.ts, games/square-up/src/logic/match.ts, games/square-up/src/logic/match.test.ts | src/net/contracts.ts, src/logic/replica.ts | src/net/codec.test.ts, src/net/session.test.ts, src/net/messages.test.ts | opus | merged | sprint/square-up-4a | two sessions wired back to back play a whole match and agree on every result |
| b | M | games/square-up/src/net/transport/, games/square-up/src/net/client.ts, games/square-up/src/net/client.test.ts, games/square-up/src/net/lobby.ts, games/square-up/src/net/lobby.test.ts, games/square-up/src/net/lobby-messages.ts | src/net/contracts.ts, games/rush-racers/src/net/ | src/net/transport, src/net/client.test.ts, src/net/lobby.test.ts | sonnet | merged | sprint/square-up-4b | two clients on the memory room reach a started match and return to the lobby |
| c | L | games/square-up/src/engine/online/, games/square-up/src/engine/runtime.ts, games/square-up/src/engine/runtime.test.ts, games/square-up/src/engine/flow/, games/square-up/src/engine/panels.ts, games/square-up/src/engine/panels.test.ts, games/square-up/src/engine/game.ts, games/square-up/src/engine/debug.ts, games/square-up/src/engine/seats.ts, games/square-up/src/engine/build-id.ts, games/square-up/src/engine/scenes/play.ts, games/square-up/src/engine/view/versus-hud.ts, games/square-up/src/engine/view/tray.ts, games/square-up/src/engine/view/panel-view.ts, games/square-up/src/engine/view/panel-geometry.ts, games/square-up/vite.config.ts, games/square-up/playwright.config.ts, games/square-up/tests/online.spec.ts, games/square-up/tests/online-kit.ts, games/square-up/src/vite-env.d.ts | src/net/contracts.ts, games/rush-racers/src/engine/online/ | src/engine/online, src/engine/runtime.test.ts | opus | merged | sprint/square-up-4c | two browsers play a first-to-3 match through the real room service and rematch |

Phase 4 contracts: `src/net/contracts.ts` in the scaffold commit is the whole seam (`StartInfo`, `GameResult`, `SessionView`, `OnlineSession`, `CreateSession`, `LobbyView`, `ClientView`, `OnlineClient`), with `src/net/transport/types.ts` copied from Rush Racers.

Room facts both lanes rely on (apps/api, unchanged): JSON with a string `type` is relayed to the other peers with `from` added; `welcome`, `joined`, `left`, `phase` come from the room and `kick` is interpreted by it, so none is a game message type; `start` is honoured only from the host in the lobby and must carry `slots` keyed by peer-id strings; binary is relayed only between peers named in `slots` that have not sent `end`, with the sender's peer id prepended (the transport strips it into `from`); messages are at most 1024 bytes and 80 a second; the room holds 4 sockets; the host is the lowest connected peer id; a different build closes with `version`.

How a game is decided, the same on both screens (as built after the lane review): a side whose board finishes sends its finish (the final lock, then a finish frame) and waits. A side that hears the other's finish before finishing itself freezes and sends `yield`. A finish against a yield: a clear wins for the finisher, a top-out loses for them. Two finishes within 120 ticks (inclusive) are a draw; otherwise a clear beats a top-out, the earlier of two clears wins and the later of two top-outs wins. A side that has sent nothing this game claims (`away` after the opponent has been hidden 180 ticks, `silent` after 480 ticks with no frame), freezes and waits; the other side sends `concede` if it has sent nothing for that game, and the claim wins on both screens. If the other side's finish crosses the claim, the claimer drops it and yields, and the finish decides. Two crossed claims are a draw. A side that has finished never claims. If a claim, an overdue finish, or a `next` owed after a claim win goes 300 ticks unanswered, the session raises `wantsKick` and the client sends the room's `kick`; the resulting `left` wins the match. An opponent's `end` during a match counts as `left`, and a side that desyncs sends `end`. `watermark` goes out after 120 ticks with no other frame.

Test cases:

- codec.test.ts: `lock`, `finish`, `yield` and `watermark` round-trip every field at its limits (piece index 65535, tick 2^32 - 1, hash 2^32 - 1, row 0 to 15, orientation 0 to 3); a lock is at most 16 bytes; a frame with an unknown tag or the wrong length decodes to null, never throws.
- messages.test.ts: each JSON message parses; a message with extra or missing fields, a claim for another game, and a relayed message without `from` are rejected.
- session.test.ts (two real sessions joined by an in-test pipe that can delay and reorder between the two directions, bots for intents): after every delivered lock the replica's hash equals the sender's board; junk sent by one side lands on the other's live board and on its replica at the same piece; a whole first-to-3 match ends with both sessions reporting the same wins and winner; a clear on one side ends the game for both with the same result at latencies of 0, 30 and 200 ticks; two clears 60 ticks apart are a draw on both sides and the game replays; a top-out loses on both sides; even it out raises the winner's level identically on both; the next game starts only when both asked; a tampered lock gives `desync` and stops play; a hidden opponent is flagged at once and loses by claim after 180 ticks, and coming back in time cancels it; 480 silent ticks give a `silent` claim; a claim that crosses a finish is dropped by both; `opponentLeft` wins the game and the match; watermarks go out only when nothing else did for 120 ticks; the same seed and inputs give the same frames byte for byte.
- lobby.test.ts and client.test.ts (on `createMemoryRoom`): the first peer is host; a joiner learns the host's pace, even it out and every peer's pick and ready; picks and ready reach the other peer; the host's options reach the guest and a guest's attempt is ignored; `canStart` needs two ready players and the host; `start` sends `slots` keyed by peer id and both clients enter `playing` with the same `StartInfo`, host at seat 0; a third peer in a room with two players closes itself with `full`; a peer leaving the lobby is removed and a guest becomes host; the opponent leaving mid-match calls `opponentLeft` and the survivor sends `end`; after the match both send `end`, return to the lobby unready and can start again; every close reason reaches `view.reason`; a start naming an unknown difficulty is ignored with a warning.
- transport: Rush Racers' `memory.test.ts` and `websocket.test.ts`, carried over and passing.

#### Lane a brief (phase 4)

- Goal: the online match itself: the binary frames, the in-match JSON messages and the session that runs a live board beside a replica and decides each game the same way on both screens.
- Interface: `createSession: CreateSession` and everything it returns, as `src/net/contracts.ts` declares. `codec.ts` exports `encodeLock`, `encodeFinish`, `encodeYield`, `encodeWatermark` and one `decodeFrame(bytes): Frame | null`. `messages.ts` holds the zod schemas for the JSON the two sessions exchange (`next`, `claim`, `away`), each carrying its game index.
- Behavior: the session builds a versus `Match` from `StartInfo` whose local seat is live and whose other seat is a replica (extend `createMatch` so a config can mark replica seats; `stepMatch` already skips them and still routes junk both ways). Each tick it steps the match with the local intent, turns the local seat's `move.settled`, `playfield.cleared` and `playfield.toppedOut` events into frames, and sends a watermark when due. Received locks go through `applyMove` and finishes through `applyFinish`; anything but `ok` sets `desync`. Junk needs no message: the replica's moves fill the live seat's inbox through the match, and the local seat's moves fill the replica's inbox, which `applyMove` lands when a record's `junkApplied` says so. Results follow "How a game is decided" above, in a pure function in `session-result.ts` so the table is tested on its own. Between games both players must ask (`readyForNext` sends `next`); then `nextGame` runs on both with the same result, so even it out and seeds agree. Three wins set `over`.
- Decisions already made: no input delay, no rollback, no resend (the socket is ordered and reliable; a lost peer is the room's `left`). Ticks are the only clock. The session never sends the room's `start`, `end` or `kick`; the client lane does `start` and `end`. Frames are little-endian with a one-byte tag.
- Out of scope: the lobby, the transport, any engine file, changing a rule.
- Done when: `pnpm arcade test square-up src/net/codec.test.ts src/net/messages.test.ts src/net/session.test.ts src/logic/match.test.ts` passes and `pnpm arcade check square-up --skip-tests` is clean.

#### Lane b brief (phase 4)

- Goal: the room side of online play: the transports, the lobby and the client that carries two players from a room code to a started match and back.
- Interface: `createClient(options: ClientOptions): OnlineClient` as `src/net/contracts.ts` declares, with `LobbyView` and `ClientView`. `transport/websocket.ts` and `transport/memory.ts` keep Rush Racers' exports (`createRoomTransport`, `createMemoryRoom`).
- Behavior: copy `games/rush-racers/src/net/transport/` (websocket, memory and their tests; `types.ts` is already here) and change only comments that name racing. The lobby keeps each peer's pick and ready from relayed JSON (`lobby` messages each peer re-sends when someone joins, so a joiner learns the room), and the host's pace and even it out. The two lowest peer ids are the players; a third peer that joins while two players are present closes its own connection and reports `full`. The host's `start` carries `slots` (peer id to seat, host at seat 0), the seed, pace, even it out and both picks; on `start` each client builds its session through `options.createSession` and pumps it: every `tick` drains `connection.poll()` (binary to `receiveBinary` when it comes from the opponent, JSON to the lobby or the session by type, `left` to `opponentLeft`), then calls `session.tick(intent)`. When the session is `over` or `desync`, or the opponent left, `backToLobby` sends the room's `end` and shows the lobby with everyone unready. Ready is cleared when a pick or an option changes.
- Decisions already made: the client is polled once per logic tick and never reads a clock (pings come from the transport as events). Tests use a fake `createSession` that records what it was given, so this lane does not wait for the session. Message schemas for the lobby live in `lobby-messages.ts` (zod, strict); `start` must also pass the room's own check, so reuse `@arcade/api/protocol` where it has a schema.
- Out of scope: the session and its frames, any engine file, the room service.
- Done when: `pnpm arcade test square-up src/net/transport src/net/client.test.ts src/net/lobby.test.ts` passes and `pnpm arcade check square-up --skip-tests` is clean.

#### Lane c brief (phase 4)

- Goal: online versus in the game: from the title or a room link to a lobby, a first-to-3 match against another browser, and a rematch, through the room service as it is.
- Interface: `createClient` and `createSession` from `src/net` (never their internals), the transports' `createRoomTransport`, and the panel system for every screen. The engine reaches the network only through an `OnlinePorts` object (`connect(code)`, `createRoom()`, `shareLink(code)`, `seed()`), real in `online/page-ports.ts` and in-memory in tests, as Rush Racers does in `games/rush-racers/src/engine/online/` (read `flow.ts`, `page-ports.ts`, `pending.ts`, `room-link.ts`, `notices.ts` there for the pattern; write Square Up's own, smaller).
- Behavior: the title gains "versus online" after "versus cpu", on every device. It opens a panel with "create room" and "back"; creating a room connects and shows the room panel. Opening the game with `?room=CODE` goes straight to that room. The room panel shows the code, a row per player (name, level, ready, ping) and rows for your level, ready, copy link, and for the host pace, even it out and start (start reads "waiting for a player" or "waiting for ready" until it can be pressed), and leave. The local player is "you" and the other "rival". When the host starts, both browsers show the play scene with the local player's board on the left (and large on a phone) whichever seat they hold; the rival's board is the replica, updating once per piece. The client is ticked once per logic tick with the local intent from either key set or touch. Between games the result panel's "next game" calls `readyForNext` and then reads "waiting for rival" until the next game starts. Match over offers rematch (back to the room panel, everyone unready) and leave. The pause key opens a small panel with resume and leave match; the game keeps running under it. A hidden tab calls `setAway`; "rival's tab is hidden" shows as a strip while `opponentAway`. Every close reason and `desync` returns to the title with one plain sentence (a full room, an unknown code, a different version, the service unavailable or over quota, the connection lost, the rival left, the boards went out of sync). Asynchronous answers (room created, link copied) are taken inside a tick, never in a callback. The build id is `sq-` plus 12 hex characters hashing every non-test file under `src/logic`, `src/net` (not `client.ts` or `transport/`) and `packages/core/src`, defined in `vite.config.ts` as Rush Racers does, with the dev proxy for `/api`. Sounds: the rival's board stays silent apart from game endings, as the cpu's does. `debugSummary` gains the online status, room code, lobby peers and session view.
- Decisions already made: join by link only, no typed code entry. Two players; a third sees "this room is full". No chat, no names, no spectators. The display order of boards is a view concern: the match keeps global seat numbers. `runtime.ts` and `panels.ts` are near 300 lines, so online lives in `src/engine/online/` and `flow/online-*.ts` files and the runtime only delegates.
- Test cases: `online/flow.test.ts` (Vitest, two runtimes or two flows joined by `createMemoryRoom`, real client and session, in-memory ports): create room shows the code; the second player joining by link appears in both room panels; start is refused until both are ready; both enter play with the local board first; a game ends with the same result panel on both and the next game waits for both; three wins show match over on both; rematch returns both to the room unready; leaving mid-match shows the other a win and then the room; each close reason shows its sentence on the title; a hidden tab shows the strip on the other side; the pause panel does not stop ticks. `tests/online.spec.ts` (Playwright, two pages against the real room service, modelled on `games/rush-racers/tests/online.spec.ts` and its kit, with the api web server added to `playwright.config.ts`): host creates a room, guest opens the link, both ready, host starts, the guest holds down until it tops out, both pages show the host winning the game; play on to match over and rematch into the room. Mark it slow.
- Out of scope: the room service, the net layer's rules, typed codes, the attract loop.
- Done when: `pnpm arcade test square-up src/engine/online src/engine/runtime.test.ts src/engine/panels.test.ts src/engine/flow` passes, `pnpm exec playwright test tests/online.spec.ts tests/scenarios.spec.ts` passes from the game folder, `pnpm arcade check square-up --skip-tests` is clean, and captures of the room panel and an online match on phone and desktop have been read.

### Phase 5: Ship

Demo: `pnpm arcade smoke square-up` green on desktop, phone and WebKit; cover and attract loop recorded; `game.json` published; `DESIGN.md` and `docs/repo-map.md` current.
Depends on: phase 4

| Lane | Size | Owns files | Reads | Tests | Model | Status | Branch | Done when |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| a | S | games/square-up/tests/smoke.spec.ts, games/square-up/DESIGN.md | | | sonnet | pending | | |

(Mostly inline: attract footage, performance and accessibility checks, the side-by-side review against the original.)

## Lane briefs for the first phase

#### Lane a brief

- Goal: implement the rules engine so every logic test passes: board generation, pair movement, clearing and falling, junk, the per-tick playfield, the instant replica path and the match layer.
- Interface: the signatures under Contracts for `generate.ts`, `pair.ts`, `resolve.ts`, `junk.ts`, `playfield.ts`, `active.ts`, `settle.ts`, `replica.ts`, `match.ts` and `hash.ts`, exactly as the scaffold stubs declare them. Use `grid.ts`, `scoring.ts`, `speed.ts`, `difficulty.ts` and `seeds.ts` as they are.
- Behavior: "Rules, settled" in this plan is the specification and the phase 1 test-case list is the checklist. Phase order after a lock is: clearing and settling until stable, then `move.settled`, then `cleared` if no triangles remain, else each queued junk batch (drop, settle), then an 8-tick `entering` phase, then spawn or top out. `settleLock` and `applyMove` run that same sequence with no waiting and emit the same events, so `settle.ts` holds one implementation of each step that both paths call. `applyMove` first applies inbox batches until `junkApplied` equals the record's, then places the piece, then compares `hashPlayfield` with the record. `applyFinish` lands batches the same way, then checks the phase equals the record's outcome and the hash matches; after a move that itself cleared the board it is a pure check. Board generation tries the colour `COLOURS[i % 3]` first for the i-th triangle, then the other two in order, at a random free cell in the level's rows, and retries another cell when no colour is legal; after 2000 failed tries it scans every cell in order and throws if none works.
- Decisions already made: timers and counters are integers in state; nothing reads a clock. Each playfield owns its rng objects, and `hashPlayfield` reads their `state()` values and skips the objects. Events are emitted on the tick they happen through the `EventSink` passed to `createPlayfield`, with `events.tick` left to the caller. Nothing in a playfield reads another playfield.
- Out of scope: the CPU player, tutorial, saves, any engine file, hold or multiple previews, a per-difficulty junk cap, and any change to the scaffold's implemented logic files or the tests.
- Done when: `pnpm arcade test square-up src/logic` passes and `pnpm arcade check square-up --skip-tests` is clean.

#### Lane b brief

- Goal: draw a playfield in the 90s shapes look and animate it: generated textures, the reusable `PlayfieldView`, and the effects that answer game events.
- Interface: `PlayfieldView` and the exports of `textures.ts` and `fx.ts` as stubbed. `PlayfieldView.sync(pf)` runs every frame and reads only the `Playfield` it is given; `onEvents` receives that seat's and match events drained since the last frame. Colours come only from `palette.ts`; lettering only from `pop-text.ts`.
- Behavior: the board is an off-white field with a faint grid, a 3px ink frame and a striped shadow panel offset by a third of a cell, as in mock frame Main. A settled square is flat colour with a 2px ink outline and a hard ink shadow down and right; a triangle is the same on an upward triangle; a linked pair is drawn as one block with a line across the join; the ghost is a dashed outline per half tinted with its colour; a clearing cell is black-and-white diagonal stripes. Motion: the falling pair moves between cells with a short ease (about 50 ms) and its shadow lags a frame; a lock squashes the pair for two frames; cleared cells stripe for the clear delay and pop outward with a few confetti shapes; squares that fall after a clear slide, not teleport; a chain step shows a starburst "chain x2" callout that is bigger each step; chains of 3 or more shake the board a few pixels; a top-out drops the stack's colour to grey row by row; a cleared board bursts confetti. Every tween is visual only and is skipped when `prefers-reduced-motion` is set or the runtime's `reducedMotion` flag is on, leaving the state changes instant. Effects never cover cells that are in play. Pool particles and reuse game objects: no allocation per frame in `sync`.
- Decisions already made: flat vector only, no gradients, glows, blur or soft shadows. Textures are generated at boot with Phaser graphics or canvas at the device pixel size the layout asks for, and regenerated when the cell size changes. The view keeps its own visual state and never writes to the playfield.
- Out of scope: the background kit, HUD, menus, audio, layout rules, and any logic file.
- Done when: `pnpm arcade see square-up --mobile --query stage=kit` and `--viewport 1440x900 --query stage=clearing` show boards that match mock frames Main and DesktopSolo for cells, ghost, clearing stripes and the callout, read from the run folder's frames, and `pnpm arcade check square-up --skip-tests` is clean.

#### Lane c brief

- Goal: draw the 90s kit around the board and the HUD, matching the mocks, and make the kit react to play.
- Interface: `KitView`, `HudView` and the drawing helpers in `kit-shapes.ts` as stubbed. Both lay themselves out from the `Layout` returned by `computeLayout`. Colours from `palette.ts`, lettering from `pop-text.ts`.
- Behavior: sky-blue ground with large triangles and striped or dotted circles bleeding off the edges, zigzags, squiggles, lightning bolts and half rings in the gutters, a sprinkle-pattern panel behind the HUD on desktop, and a checkerboard strip along the bottom, positioned as in mock frames Main (390 by 844) and DesktopSolo (1440 by 900) and scaled between. Kit shapes never overlap the board or HUD numbers. The HUD shows level, triangles left and score as outlined numbers with hard shadows and lower-case labels, plus the next pair. Reactions: a line clear makes the nearest two shapes hop; each chain step spins one and swaps a colour; a cleared board runs a full-screen burst; a slow idle drift (a few pixels over several seconds) keeps the screen alive. Numbers that change tick up with a brief scale pop. All motion is off under reduced motion. The ground colour and the set of large shapes change every five levels.
- Decisions already made: flat vector only. Decoration uses mint and the three game colours but never draws a square or triangle of board-cell size next to the board, so decoration cannot be mistaken for a piece.
- Out of scope: the board itself, callouts over the board, menus, audio, layout rules.
- Done when: the `stage=kit` captures at 390x844 and 1440x900 match the mocks' kit and HUD, and `pnpm arcade check square-up --skip-tests` is clean.

#### Lane d brief

- Goal: sound for the game, synthesized in code: effects for every event in the spec's feedback table and two original early-90s style music tracks with layers.
- Interface: `createAudio(ctx, settings): AudioPort` in `audio/index.ts` as stubbed, with `sfxFor(event): SoundSpec | null` in `sfx.ts` and `notesBetween(song, fromBeat, toBeat, layers): Note[]` in `sequencer.ts` as pure functions. Register the context with `ctx.registerAudioContext` and resume on the first gesture as Rush Racers does.
- Behavior: move and rotate are a short synth blip; a lock is a drum-machine tick (deeper for a hard drop); a line clear is a stab pitched by colour (pink, yellow, violet a third apart); each chain step raises the pitch a step; junk sent is a zap, junk queued a thud with the music ducked for 300 ms; a cleared board plays a short fanfare and a top-out a falling figure. Music: track a is a new jack swing groove near 104 bpm, track b a house groove near 122 bpm, each at least 16 bars, built from drum-machine kick, snare, hat, a bass line, chord stabs and a lead. `setIntensity(chain, danger)` adds the lead layer while a chain is running and a tension layer (faster hats, a rising pad) when danger passes 0.6, changing on the next bar. Sounds are scheduled against the audio clock from events drained after each tick and never feed back into logic. At most 8 voices at once; a repeated event inside 30 ms is dropped.
- Decisions already made: no audio files. Original melodies and rhythms only: nothing that echoes the 1990 game's two tracks or any other existing tune. With no WebAudio the port is silent and one warning is logged.
- Out of scope: a settings screen, volume sliders, a sound test screen, any file outside `src/engine/audio/`.
- Done when: its own tests pass (`pnpm arcade test square-up src/engine/audio`): `sfxFor` returns a sound for every event type in the feedback table and null for the rest, the colour pitches differ, `notesBetween` returns the same notes for a window however it is split, layers add notes without changing the base ones, and each track loops with no gap at its end. `pnpm arcade check square-up --skip-tests` is clean.

## Log

- Riley (2026-11-29, on the first scaffold capture): the game must match the design mocks. Every phase landing compares `arcade see` captures side by side with `games/square-up/design/*.jpg` before it tags, and differences are fixed or listed. Touch controls are skinned and shrunk in `view/touch-skin.ts` so the portrait board gets the mock's 36px cells.
- Plan critique (devil's advocate, opus, 8 findings, all applied): finish record and `applyFinish` for ends with no lock; hash test compares after `move.settled`; Classic and Modern lock timing pinned; junk timing, scoring ladder and line order pinned; stages built from literals; template leftovers deleted in the scaffold; phone captures run with `touch=1` and the canvas setup is stated; seat is the global seat number and the CPU works on grid copies. Kept against its suggestion: the versus half of `match.ts` stays in phase 1, so later phases add no playfield or match logic.
- Grill (2026-11-29): title Square Up, slug `square-up`; build all v1 Musts; land on main; sonnet lanes wherever the contract and tests are settled.
