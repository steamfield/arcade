# Square Up: product spec

> Status: DRAFT, revised after devil's-advocate product review, theme changed from the paint studio to 90s shapes (2026-11-29)
> Date: 2026-11-29
> Slug: `square-up`. Engine: Phaser 4.2.1 (2D). Online play reuses `apps/api`.
> Design mocks: https://claude.ai/artifact/2RTuNGQmfdTRKPj1Z2LNdn (a Design canvas; agents read it with the Artifact tool, `action: "read"`, and its frames are under `project/*.dc.html`). 90s shapes direction, chosen by Riley on 2026-11-29.

## TL;DR

A falling-pair colour-matching puzzle game that plays by the same base rules as the 1990 NES capsule-and-virus classic, drawn as 1990s Memphis-style shapes: you clear triangles off the board by dropping squares onto them. It supports solo play, versus against a CPU, two players on one device, and two players online through the room service Rush Racers already uses. Each player picks their own difficulty so a beginner and an expert can play an even match, and every board is generated from a fresh seed.

Why now: the arcade has two racing games and no puzzle game. A puzzle game is the cheapest genre to make look great in 2D, plays well on a phone in portrait, and fits the room service well: players only affect each other when a piece lands, so online play needs about one message per piece instead of 60 a second.

## Problem

### Who

1. The casual drop-in player who arrives from a shared link on a phone, has a few minutes, and wants something they already half-know how to play.
2. Two friends of different skill. One played the 1990 game for years; the other has never played a falling-block game. Any versus puzzle game they open today is a blowout, so they stop after one round.
3. The returning solo player who wants a score to beat, an opponent when no friend is around, and a board that is different every time.

### What

Players who loved the 1990 capsule game have no modern, free, browser-native version of that rule set: an 8x16 well, pre-placed targets, two-colour pairs, lines of four. The original's art is a flat 8-bit screen, its versus mode needs two people on one console, and its handicap (each player picks a level and speed) works but is presented as raw numbers, so mismatched friends don't know what to pick and the match is lopsided.

### Evidence

Thin, and stated as such. The 1990 game sold well and its descendants are still made, which shows the rule set lasts. Its versus mode was built around per-player handicaps, which shows mismatched skill was understood as the problem from the start. There is no player research for this arcade yet; the success criteria below are how we find out.

## The base rules (from the 1990 game, kept exactly)

These are the rules v1 must reproduce, and the "Classic feel" setting (below) is the reference the rules tests pin. Only names and art change. Items marked (verify) are details from memory or secondary sources that the build confirms against a primary source (a disassembly write-up or recorded play) before a logic test locks them in.

| Rule | 1990 behaviour | Our name |
| --- | --- | --- |
| Playfield | 8 columns by 16 rows; pieces enter at the top centre | the board |
| Targets | Fixed coloured cells placed at the start; they never fall | triangles |
| Piece | Two joined halves, each half one of 3 colours independently, so 9 combinations | a pair (two squares) |
| Colours | 3 | pink, yellow and violet, told apart by colour alone |
| Spawn | Horizontal, in the two centre columns of the top row; one next-piece preview | |
| Controls | Left, right, soft drop (down), rotate clockwise, rotate counter-clockwise. No hard drop, no hold | |
| Rotation | Pivots so the piece keeps its lower-left cell; turning to horizontal against a wall or block on the right shifts it one column left if that is free (verify exact kick) | |
| Landing | A landed piece can still slide sideways until the next gravity step, then locks (verify timing) | |
| Clearing | 4 or more cells of one colour in a horizontal or vertical line clear, targets and squares alike. Diagonals don't count | |
| Gravity after a clear | Any unsupported square falls; a still-joined horizontal pair falls only if both halves are unsupported. Falling squares can make new lines, which clear in turn (a chain) | |
| Level | Start level 0 to 20. Targets = 4 x (level + 1), so 4 at level 0 and 84 at level 20; above 20 stays at 84 | |
| Target height | Targets fill only the lower part of the playfield; the ceiling rises at high levels (about row 10 from the bottom up to level 14, rising to row 13 by level 19) (verify) | |
| Target placement | Random each board, colour counts balanced, and placement avoids ready-made matches; believed to forbid the same colour two cells away in any of the four directions (verify which rule) | |
| Speed | Low, Medium or High base gravity, chosen per player. Gravity also speeds up every 10 pieces within a level (verify step and cap) | |
| Level clear | All targets gone: next level, new board | |
| Game over | A new piece cannot spawn because its cells are occupied | |
| Score | Targets cleared in one move score 100, 200, 400, 800, 1600, 3200 for the 1st to 6th (and 3200 after), times 1 / 2 / 3 for Low / Medium / High. Squares score nothing | |
| Versus | Each player has their own playfield, level and speed. You win a game by clearing all your targets or when the other player tops out. First to 3 game wins takes the match | |
| Attacks | A move that clears 2 or more lines in total (counting a chain) drops that many single squares, up to 4, onto the opponent, in the colours of the lines cleared, before their next piece. They fall from the top into spread-out columns (verify column rule) | junk squares |
| Piece sequence in versus | Both players get the same sequence of pieces | |

Randomness: a new seed for every board. Solo draws a new seed per level. In versus each game's seed is `matchSeed + gameIndex`, shared, so both players see the same piece sequence (the classic fairness rule) while each player's target layout comes from that seed and their own level. Logic keeps separate named rng streams for the piece sequence, each player's board generation and each player's junk square columns, and nothing cosmetic (triangle animation, particles) draws from any of them. A `?seed=` launch param reproduces any board for tests and bug reports.

## What "modern" means here

The rules stay; the experience around them changes.

| Product | What it does well | What we take |
| --- | --- | --- |
| The 1990 original | Tight rules, two music moods, per-player handicap | The rules and the handicap idea |
| Modern falling-block games with reactive visuals | Board, background and music react to every clear | Clears and chains drive the background shapes and the soundtrack |
| Chain-focused versus puzzlers | Big chain callouts, an incoming-attack tray shown before it lands | Chain counter, and an incoming tray above each playfield |
| Current free-to-play mobile variants of the original | Lives, energy, boosters, stage maps | Nothing. No timers, no currencies, no ads |
| Browser versus puzzle sites | Room links, instant rematch, ghost piece, adjustable key repeat | Room codes and links, one-press rematch, ghost piece, key repeat settings |

### Controls

Keyboard: arrows or WASD to move and soft drop, Z/X (or J/K) to rotate. Touch, phase 1: the existing `@arcade/input` touch overlay (d-pad plus two rotate buttons). Touch, once the input package supports it: drag on the playfield to move, tap either side to rotate, drag down to soft drop. Gamepad: d-pad and two face buttons, also pending the input package (see Dependencies).

Modern aids, all part of one ruleset choice:

- Ghost piece, showing where the pair will land. Changes nothing in the rules, so it is a per-player display setting in every mode.
- Hard drop and a lock delay after landing. These change the pace, so they are not "exact base rules". The lock delay resets on movement at most 15 times, and never totals more than 0.5 s, so a player can't stall a piece to hold off junk squares. Pinned in a logic test.
- On touch, hard drop is off by default, because an accidental hard drop from a soft-drop drag is the most common complaint about phone block games. When on, it is a two-finger tap, which nothing else uses.

In versus, Classic or Modern pace is one setting for the match, chosen in the room, not per player. That keeps the handicap table valid: it is tuned separately for each pace. Solo players pick either.

Hold, a second preview, and other rule changes are out (see Won't).

## Art direction and UX

The bar: someone who sees a screenshot should want to play it, and someone playing should be able to read the board in a glance. The look is 1990s Memphis-style graphic design: flat bright shapes, hard black shadows, stripes, dots and squiggles. It replaces the earlier paint studio direction, which went through four rounds of mocks without producing a look worth building.

### Concept: shapes

The rules are drawn literally. The targets are triangles and the pieces you drop are squares, so a new player can tell what to clear without reading anything. A piece is two squares joined into one block with a line across the join. Shape alone says what a cell is, and colour alone says what it matches; nothing carries an icon.

### Palette and readability

Three game colours: pink (`#ff3f8e`), yellow (`#ffdd1f`) and violet (`#6b3cf0`). They were chosen to differ in lightness as well as hue (yellow lightest, pink in the middle, violet darkest), so they stay apart in grayscale and for most colour-blind players; the shape kit frame in the mocks shows them with colour removed. Settings still offer a high-contrast palette. The ground is sky blue (`#24c4f4`), the board is off-white with a faint grid, mint (`#7df2d6`) is a decoration-only accent that never appears on the board, and everything is outlined in near-black ink (`#14121f`).

### How each state looks

| State | Look |
| --- | --- |
| Square (settled) | Flat colour, 2px ink outline, hard ink shadow offset down and right |
| Triangle (target) | The same treatment on an upward triangle |
| Falling pair | Two squares joined, one outline, one shadow |
| Landing spot | A dashed outline per half, tinted with that half's colour |
| Clearing | The shape turns to black-and-white diagonal stripes for the clear delay, with a starburst callout for chains |
| Junk squares (versus) | Ordinary squares, shown in an incoming tray before they fall |

Everything is flat vector art with no gradients, glows or soft shadows. It can be drawn with Phaser graphics or a small texture atlas, with no shader.

### The 90s kit

Around the board: large triangles and circles bleeding off the screen edges, striped and dotted fills, zigzags, squiggles, lightning bolts, half rings, a sprinkle-pattern panel behind the HUD, and a checkerboard strip along the bottom. The board's own shadow is a striped panel. On a phone in portrait the board fills most of the screen and the kit shows only in the gutters. Background shapes sit still during play and react to clears and chains (a hop, a spin, a colour swap), off under reduced motion. Level bands change the ground colour and which large shapes are on screen.

### Feedback, scaled to the event

Every action answers within a tick or two, and the size of the answer matches the size of the event:

| Event | Visual | Sound |
| --- | --- | --- |
| Move, rotate | The pair snaps a cell; its shadow lags one frame | A short synth blip |
| Land | A two-frame squash | A drum-machine tick |
| Line of four | Shapes stripe out and pop; nearby confetti hops | A sampled stab, pitched by colour |
| Chain step N | A starburst "chain x2", "x3" callout, bigger each step | Pitch rises each step |
| Junk sent | Squares fly from your board to the opponent's tray | A zap |
| Junk incoming | Squares stack in your incoming tray | A thud; music ducks briefly |
| Near the top | The board's striped shadow flashes | A tension layer |
| Last triangle | The background kit does a full-screen burst | A short fanfare |

Screen shake only for chains of 3 or more and for incoming junk, capped and off under reduced motion. Effects never cover cells. Clear and chain animations are exactly as long as the logic's clear and fall delays.

### Screens

Every screen has one obvious primary action, and every screen works with keyboard, touch and gamepad.

- Title: the attract demo plays on the board behind the logo. Menu items are sticker-style panels with hard shadows.
- Difficulty: six named steps, each a panel with a thumbnail of that board's density and its pace.
- Play HUD: level, triangles left and score as outlined numbers with hard shadows, the next pair, and in versus the incoming tray and games won.
- Pause: a sprinkle-pattern panel covers the board, which also hides it.
- Game over and level results: a panel over the board with triangles cleared, best chain and time, then Next level and Retry.
- Versus room: two boards side by side with each player's name and difficulty above their board. Player identity is shown by name, never by one of the three game colours.

### Controls on a phone

A round d-pad under the left thumb (left, right, down to fall faster) and two turn buttons under the right thumb, one per direction, using the existing `@arcade/input` touch overlay. The mocks show an up arrow on the d-pad; the base rules have no hard drop, so up is unused in Classic.

### Type and sound

Two typefaces, self-hosted: Dela Gothic One for numbers, names and callouts (filled, ink-outlined, with a hard shadow), and Archivo 600 in lower case for labels. Music is original early-90s style (new jack swing or house drum machines and synth stabs), two tracks the player picks between, with stems that layer in as chains build and as the stack nears the top.

### Things this look must avoid

Gradients, glows, glass panels and soft shadows. Pixel art too: the arcade site is a pixel-art cabinet, but this game is flat vector. Avoid the 1990 original's look (see the design rules under Theme).

### How the look gets checked

The gameplay mocks are at https://claude.ai/artifact/2RTuNGQmfdTRKPj1Z2LNdn: a phone solo frame, a desktop solo frame mid-chain, a desktop online versus frame with junk incoming, and a shape kit. They are the reference for every capture review; when the direction changes, update the mocks first and this section second.

- Every phase capture is checked in grayscale and with a deuteranopia simulation.
- Performance budget: 60 fps on a mid-range phone, at most about 150 pooled particles, and assets under about 4 MB before the title screen to stay inside the arcade's 5-second load target.

### Theme design rules (staying clear of the original)

- No narrow-necked container: the playfield is a plain rectangular board.
- No side panel of three animated creatures, no magnifier, no character throwing the next piece in, no pills, medicine, doctors or viruses, and no music that echoes the original's two tracks.
- The art and audio get a side-by-side review against the original before shipping.

## Difficulty and handicap

The 1990 handicap is the right mechanism: each player independently picks a start level (target count) and a speed. We keep it and make it usable.

- Each player picks a named difficulty: Chill, Fresh, Fly, Rad, Wicked, Gnarly. Each name is a level and speed pair (Chill = level 1 Low, Fresh = 4 Low, Fly = 7 Medium, Rad = 10 Medium, Wicked = 14 High, Gnarly = 18 High). An "Exact" option exposes the raw level 0 to 20 and speed.
- In versus each player's pick is shown next to their name, so the handicap is open and agreed.
- "Even it out" (on by default): after each game in a match, only the winner moves up one step. One step per game, in one direction, avoids the overshoot of moving both players. There is no clamp: a badly wrong first pick keeps correcting for as long as one player keeps winning.

The target is an even match, not an even game: the weaker player should win 40 to 60 percent of first-to-3 matches. (At 40 percent per game, the weaker side wins a first-to-3 match only about 32 percent of the time, so per-game evenness is not enough.)

How the table is set: a CPU player with skill settings (search depth, reaction delay, mistake rate) plays thousands of headless matches against itself at mismatched skills, the way Rush Racers' difficulty project tunes its AI. That is the first tuning pass only, because a bot with a high mistake rate doesn't play like a human beginner who doesn't yet understand chains. The pass/fail gate is human playtests of mismatched pairs.

Attacks are the other source of lopsided matches: an expert's chains bury a beginner. Fewer targets means fewer turns exposed, which helps. If playtests show it is not enough, the next lever is a per-difficulty cap on junk squares received per move (Chill receives at most 2). That changes a rule, so it waits for evidence.

## Modes and screens

Title: Solo, Versus CPU, Versus (this device), Versus (online), Settings. One press from the title to playing. Each versus entry appears on the title when its phase lands; phase 1's title has Solo and Settings only.

1. First board: the first time anyone presses Solo, they get a short interactive board (move and rotate a pair, make a line of four, set off a two-step chain), skippable, about 30 seconds. Shown again only from Settings.
2. Solo, Classic: pick difficulty, play level after level until top-out. Score, best score per difficulty and highest level saved through `@arcade/save`.
3. Versus CPU: the solo player's way into versus. Pick your difficulty and the CPU's skill (5 skill levels); same match rules as versus with a friend.
4. Versus, this device: two playfields side by side, keyboard split (WASD + F/G, arrows + K/L), or gamepads once supported. Desktop and tablet in landscape; hidden on phones.
5. Versus, online: create a room or open a room link, both players pick difficulty and press ready, first to 3 games, one-press rematch. Your playfield is full size; the opponent's is a smaller live view beside it.

Layout: on a ~390x844 phone in portrait, the main playfield is slightly narrower than full width, with the opponent's mini view, next piece and incoming tray in a column beside it. That layout is checked with an `arcade see --viewport 390x844` capture before art is committed to it; if the mini view's cells come out under about 10 px, it shows only a fill level and incoming junk squares instead of the full grid. Desktop landscape: playfield centred with panels to either side. `game.json` orientation: `any`.

## Online play: one message per piece, not per tick

Rush Racers runs lockstep: every browser simulates every racer, so each sends its input 60 times a second whether or not anything changed. This game does not need that, because players never touch each other's playfields directly. The only interaction is junk squares, which only happen when a piece locks.

### The model

- Each browser runs its own playfield locally with no input delay and is the authority for it.
- Each browser also runs a replica of the opponent's playfield from the same seed, advanced only by the opponent's messages. The simulation is deterministic and integer-only, so the replica only needs to know where each piece ended up, not how it got there.
- `lock` (binary, about 13 bytes), sent each time a piece locks: piece index, final column, row and rotation (the row matters because a piece can slide under an overhang), the tick it locked on, which received junk square batches were applied before it spawned, and a 32-bit hash of the playfield after it settled. The replica animates the piece into place and checks the hash. A mismatch ends the match as out of sync, as Rush Racers does.
- `blocked` (binary), sent when a spawn fails, carrying the junk square batch that caused it, so the replica reaches the same game-over.
- Junk squares need no message of their own: the receiver's replica of the attacker computes them from the `lock`. They queue in the incoming tray and drop before the receiver's next spawn, and the receiver reports the batch in its next `lock`, so the attacker's replica applies it at the same point. Columns come from the receiver's junk square stream, so both replicas agree.
- `watermark` (binary, 5 bytes), sent every 2 seconds while no `lock` has gone out: "I have reached tick N". It is the heartbeat, and the room counts binary messages as hearing a peer.

### Clocks, results and fairness

Each browser starts its clock when the `start` relay reaches it, so the two start times differ by the latency difference, and a slow or hidden tab loses ticks. Ticks therefore can't decide close finishes.

- A game ends on your screen when your own playfield finishes (cleared or topped out), or when the opponent's replica does. Before showing a result, you wait until you have heard a `lock` or `watermark` from the opponent at or past your finish tick. If both players finished within one watermark window of each other, the game is a draw and replays with the next seed.
- A hidden tab (`visibilitychange`) during a game forfeits that game after 3 seconds, with a warning on the opponent's screen in the meantime. This stops a player gaining thinking time, or holding off junk squares, by switching tabs.
- An opponent silent for 8 seconds (no `lock` or `watermark`) forfeits the game in progress.
- The client never sends the room's `kick`. It isn't needed, since nothing waits on the opponent's inputs.

### Matches, rooms and departures

The room service already provides room codes and links, join and leave, host, version and build-id checks, relaying typed JSON and binary messages, and a race phase from `start` to `end`. Its protocol is game-agnostic: it relays any `type`, and only the names say "race". How this game uses it:

- One room race is one whole match. The host's `start` carries the match seed, the pace setting and each player's difficulty. Game boundaries, results, Even it out changes and the next game's difficulty travel in-band as JSON messages between the two players.
- `end` is sent only when the match is over. The room stops relaying binary to and from a peer once it has sent `end`, so a per-game `end` would drop the other player's last messages and the two screens could show different winners. Sending `end` at match end also puts the room back in its lobby phase, so a rematch `start` is accepted.
- An opponent's `left` during a match: you win the game in progress and the match, and you send `end` so the room returns to the lobby. A player can't rejoin a match in progress, because a rejoin is a new peer that waits in the lobby.
- The room accepts up to 4 sockets. A third person opening the link sees "This room is full" and the client closes its own socket. Only the two players in the match can start a rematch; if the host leaves, the room's host is the other player.

### Cost

At normal pace each player sends about one message a second (a `lock`, or a `watermark` when idle). A 6-minute match is around 720 binary messages plus a few dozen JSON messages, under 40 Durable Object requests at the 20-to-1 WebSocket rate. Lockstep for the same time would be about 2,200. Whether the transport's 2-second ping counts toward requests is to be confirmed: Rush Racers uses the WebSocket auto-response, which answers without waking the object, but the billing page needs checking. Either way the free plan's 100,000 requests a day stops being a constraint.

What this gives up: the opponent's view updates once per piece rather than showing their falling pair live, and a modified client could lie about its own playfield. For friends sharing a link, both are acceptable. If playtests want a live opponent piece, a small "piece moved" event on input changes only (a few a second) can be added without changing the model.

## Scope

### Must (v1)

- [ ] Logic reproducing every base rule above, with each (verify) item resolved and pinned by a logic test using ASCII playfields
- [ ] Seeded generation with separate named streams; `?seed=` reproduces a board
- [ ] Solo Classic with named difficulties, score, best scores and highest level saved
- [ ] First-board tutorial
- [ ] CPU player (pure `src/logic/`, headless) and Versus CPU with 5 skill levels
- [ ] The 90s shapes look from "Art direction and UX": squares, triangles, the 90s kit, the feedback table, every screen listed there, reduced motion
- [ ] Original early-90s style music (two tracks with layered stems) and synth effects
- [ ] Keyboard controls and the existing touch overlay; ghost piece; Classic and Modern pace with the capped lock delay
- [ ] Versus on one device, first to 3, per-player difficulty, Even it out
- [ ] Versus online through `apps/api` with `lock`, `blocked` and `watermark`, the result and forfeit rules, rematch
- [ ] Phone portrait and desktop landscape layouts, the portrait one checked by capture

### Should (v1 if time, else next)

- [ ] Gesture touch controls and gamepad, once `@arcade/input` supports them
- [ ] Daily board: one seed per UTC day, best score saved locally (it is a date seed and a screen)
- [ ] Key repeat (delay and rate) settings
- [ ] Live opponent piece in online versus

### Could

- [ ] Endless mode where targets slowly rise from the bottom
- [ ] One signature twist of our own in a separate "Party" ruleset (a charged flare that clears a column, for example), kept out of Classic

### Won't (this version)

- Hold, multiple previews, other rule changes in Classic: the point is the original rules
- 3 or 4 player online: the room supports it, but the screen and attack routing need their own design
- Accounts, online leaderboards, matchmaking with strangers: no server-side storage or identity in this arcade
- Rejoining a match after a disconnect
- Anti-cheat beyond the hash check: friends only
- Spectators
- Lives, energy, boosters, currencies or ads

## Phasing

Solo lands first, as a finished game, and the two-player phases add to it without reworking it. Each phase is playable and shippable on its own.

0. Style frames. The three frames and the motion test from "How looks amazing gets checked", approved before production art starts. Rules work can begin alongside.
1. Solo, finished. Rules, generation, controls, saves, the first board, Solo Classic at every difficulty, the full 90s shapes look, audio, phone and desktop layouts. Inside the phase, rules are built and tested on plain rendering while the art lane works from the approved frames, and the phase lands when both are done. Published at the end of this phase.
2. Versus on one device and Versus CPU: the bot, a second playfield, junk squares, first to 3, difficulty picks, Even it out, the bot-tuned handicap table. Proves attacks and handicap with no network.
3. Versus online: `lock`, `blocked`, `watermark`, replicas, hash check, result and forfeit rules, room flow adapted from Rush Racers' screens.
4. Polish and Should items: gestures and gamepad (after the input package change), daily board, key repeat.

### Built for two players from phase 1

Phase 1 ships one player, but its structure is the two-player structure with one seat filled, so phases 2 and 3 add seats rather than rewrite the game. Concretely, phase 1 must:

- Model a match, not a board. Logic has a `Playfield` unit (grid, active pair, its own rng streams, its own gravity and lock state, score) and a match layer above it that holds one or more seats and steps them. Solo is a match with one seat. Nothing in a playfield reads another playfield or any global.
- Give every playfield a junk square inbox and outbox from the start. In solo the outbox is discarded and the inbox stays empty, and a logic test drives the inbox directly so junk square landing (columns, colours, dropping before the next spawn) is built and tested in phase 1, not bolted on later.
- Emit the online message as a logic event. Each lock emits an event with exactly the fields the `lock` message will carry (piece index, column, row, rotation, tick, applied junk square batches, playfield hash), and a failed spawn emits the `blocked` fields. Phase 1 has a test that rebuilds a playfield from a seed plus those events alone and checks the hash matches. That test is the online replica, written before there is a network.
- Drive each seat through one interface. A seat takes its intents (move, rotate, drop) from a source: local input, the CPU, or a remote replica. Phase 1 has only local input, but the playfield never knows which source it has.
- Separate the piece sequence stream from each seat's board stream, as the rules section says, so two seats can share a sequence and differ in board.
- Render through a reusable playfield view. The engine draws a playfield from a `Playfield` state with its own position and scale, so the second playfield and the opponent's mini view are new instances of the same view. The HUD and incoming tray take a seat id rather than assuming one player.
- Name input actions per seat. Phase 1 binds seat 1 only; phase 2 adds seat 2's bindings (and checks whether one `createInput` can carry both).
- Keep difficulty a per-seat setting, and keep the save schema's settings and best scores keyed so versus records can be added in a migration without moving solo data.

The test for this section: phase 2 should change no file in the playfield logic except to add tests.

## Success criteria

| Metric | Target | How we measure |
| --- | --- | --- |
| A new player finishes their first real level | 70% of first sessions at Chill or Fresh clear their first level | Playtests (no analytics today) |
| Mismatched friends keep playing | A beginner and expert pair start a second match in 3 of 5 playtests | Playtests |
| Handicap evenness | The weaker side wins 40 to 60% of first-to-3 matches, bots first and then human pairs | Headless simulation suite, then playtests (the gate) |
| Online cost | Under 50 Durable Object requests per 6-minute match, watermarks and pings included | Room logs during smoke and playtests |
| Online responsiveness | Zero input delay on your own playfield; opponent's view within 250 ms of their lock on a normal connection | Two-browser smoke test, ping readings |
| Phone readiness | Playable start to finish in portrait on the smoke phone profile, 60 fps on a mid-range phone | Smoke, manual check |

## Assumptions and risks

| Assumption | Confidence | Validation |
| --- | --- | --- |
| Per-player level and speed, with Even it out, can make a beginner vs expert match even | Medium | Bot simulation, then mismatched-pair playtests |
| Modern pace (hard drop, capped lock delay) keeps the game's balance | Medium | Separate tuning per pace; playtests in both |
| The (verify) rules can be confirmed from public sources | High | Disassembly write-ups and recorded play exist for this game |
| One message per lock is enough for an opponent view that feels alive | Medium | Online playtest; live-piece event is the fallback |
| A short first board is enough teaching for someone who has never played a falling-block game | Medium | First-session playtests |

| Risk | Likelihood | Impact | Mitigation |
| --- | --- | --- | --- |
| The game reads as a copy of the 1990 original | Medium | High | Theme design rules above; side-by-side art and audio review before shipping |
| Modern effects hurt readability | Medium | High | Readability rules in Look and feel; reduced motion; `arcade see` capture review |
| Opponent liveness: a frozen tab with an open socket looks connected forever | High if unaddressed | Medium | `watermark` heartbeat, 8-second silence forfeit, hidden-tab forfeit |
| Results disagree between the two screens near a simultaneous finish | Medium | High | Wait for the opponent past your finish tick; draw within one watermark window; `end` only at match end |
| Portrait layout doesn't fit both playfields legibly | Medium | Medium | Capture check at 390x844; fall back to a fill-level mini view |

## Dependencies

- `apps/api` room service: used as is. No protocol change is needed under this design.
- `@arcade/input`: today it handles keyboard and an on-screen touch overlay, with no gamepad or gesture support, and AGENTS.md routes all input through it. Two players on one keyboard is two sets of actions in one `createInput`, which should work today (to confirm). Gamepad and playfield gestures are a `packages/input` change in their own PR, with `pnpm arcade check` and `pnpm arcade smoke` across every game. Until that lands, v1 uses keyboard and the existing overlay.
- `@arcade/save` for scores and settings; original acoustic music and foley (not the chip-music tooling).

## Open questions

- [ ] Title and slug for the 90s shapes theme; "Wet Paint" no longer fits (owner: Riley, before the game is scaffolded)
- [ ] The difficulty names (Chill, Fresh, Fly, Rad, Wicked, Gnarly) came from the paint theme and need 90s replacements (owner: Riley)
- [ ] The paint theme's "every level paints a picture" gallery was dropped with the theme. Does solo need a replacement keepsake beyond score? (owner: Riley)
- [ ] Modern or Classic pace as the default for solo (owner: Riley, after the first playtest)
- [ ] First to 3 (as the original) or first to 2 for online matches, which run longer with network waits (owner: Riley)

## Handoff

### For technical planning

Problem: mismatched friends and casual players have no modern, free, browser version of the 1990 capsule-and-virus rule set with a handicap that makes versus matches even.

Goal: a published 2D game at `/games/square-up/` with solo, Versus CPU, one-device versus and online versus, each player choosing their own difficulty, every board seeded fresh.

Scope: the Must list and the Won't list above.

Technical constraints: `src/logic/` is deterministic and engine-free as in every game; the playfield simulation must be bit-identical across browsers because online replicas depend on it (integer-only logic, separate named rng streams). The online model is event-per-lock, not lockstep, so Rush Racers' `session.ts` is not reused; its client, lobby, transports and room screens are the starting point. Phone portrait at 60 fps. Solo lands first, built to the "Built for two players from phase 1" rules so the versus phases add seats without reworking the playfield.

### For design

Design mocks: https://claude.ai/artifact/2RTuNGQmfdTRKPj1Z2LNdn

Experience qualities: obvious (the first board teaches it, the playfield explains itself), fast (one press to play, no lag on your own pieces), and loud (every screen looks like a 90s poster, and the background reacts to every clear).

Reference products: the 1990 original for rules and handicap only; modern reactive-visual block puzzlers for how clears drive the whole scene; chain-focused versus puzzlers for chain callouts and incoming-attack trays.

Key interactions: a pair landing, a line clearing, a chain building, junk squares arriving in your tray, the last triangle clearing.

## Research sources

- [Dr. Mario (game), Super Mario Wiki](https://www.mariowiki.com/Dr._Mario_(game))
- [Dr. Mario, Wikipedia](https://en.wikipedia.org/wiki/Dr._Mario)
- [Dr. Mario (NES), The Cutting Room Floor](https://tcrf.net/Dr._Mario_(NES))
- [Dr. Mario, Hard Drop wiki](https://www.harddrop.com/wiki/Dr._Mario)
- [Garbage delay in 2-player Dr. Mario, TetrisConcept forum](https://tetrisconcept.net/threads/garbage-delay-in-2-player-dr-mario.836/)
