# Rush Racers gameplay review

Status: done

The [delivery notes](rush-racers-racing.md) record the final decisions, tests and course timings.

Product proposal for the four listed 2D courses · 14 December 2026 · baseline `83a14c1`

**Retire the rechargeable speed dash. Give that speed back through the course, then make Jet Fins the burst a player can save for a pass.** Keep a timed defense against a Homing Squid even with empty pockets. The player who wins should be able to name the turn, trick or item that made the difference.

Start with Sunlit Shallows. On the approach to the surface you see a fin under the next ridge. If the vent is about to erupt, you can ride it over the shark. With a clear shot, you can sacrifice your squid to take the shark out. If the leader draws the charge, you can slip past during recovery and save the squid for them. Each choice leaves you in a different position for the next pass.

**Priority order**

Prove speed and useful item choices on Reef first. Fix Cloudreach's ring controls and line layout together. Then make a few enemies dangerous on purpose and give the cave a decision worth repeating. Keep the four worlds, character roster, pockets and the existing item families. Cut a proposed feature if it needs another button or an explanation in the middle of a turn.

This is a review of the current game and a proposal for playtesting. The observations below come from code, deterministic simulations and game captures. The 7/10 starting point is the player's assessment. All new timing values and acceptance targets are hypotheses.

## What the current game rewards

I ran 20 pairs of simulated races. The same expert steering and item policy drove the Rudy slot on Normal, seeds 1–5 per course. In the second run of each pair I suppressed the player's dash inputs only. Rivals kept their usual abilities. Times are medians in seconds.

| Course | Current | Dash suppressed | Median dashes | Wins with / without |
| --- | ---: | ---: | ---: | ---: |
| Sunlit Shallows | 151.1 | 211.2 | 97 | 5 / 1 |
| Bramble Run | 148.5 | 191.6 | 96 | 5 / 1 |
| Thunderhead Pass | 152.4 | 193.1 | 101 | 5 / 1 |
| Slingshot Alley | 149.4 | 196.8 | 98 | 5 / 2 |

At 60 ticks per second, a fresh charge every 90 ticks means roughly 100 chances to go faster in a 150-second race. The expert spent almost all of them. With catch-up active, the slower player still made the podium in 19 of 20 runs. Placement alone hides how much slower the game feels between presses. Simply deleting dash would leave a lot of empty travel.

<details>
<summary>How to reproduce the comparison</summary>

Use [the race harness](../../games/rush-racers/src/logic/balance/race-bots.ts) with `endsWhen: 'everyone'` and `BOT_PROFILES.expert`. As in [botDriver](../../games/rush-racers/src/logic/balance/bot-driver.ts), detach the player's AI memory. Feed idle until the phase reads racing, then restore memory just for each `rivalIntent` call with the player's RNG. Forward the whole intent to `stepWorld`, including `useSlot`. In the second arm only, set both `kick` and `kickHeld` false. Count `racer.kicked` and read finish tick divided by 60. The stock noDash bot also disables items. These pairs include changed paths, collisions, items and catch-up. They measure the cost of going without dash against today's field. They don't predict times once everyone changes.

</details>

## 1. Change what the player does with each thumb

Keep the stick for movement, Space or A for the selected item, and Q/E or the existing swap button to cycle. X, Shift or B becomes **timed defense**. Back stays Back in menus. Remove the speed chevrons, rechargeable pips and prompts to spend a dash. Keep the touch targets in place. Dim B when idle and hide it during races on foot, where kicks currently counter nothing. Restore it on leaving the race. Retain the current online input bits.

- **Approach.** A squid lock gets a directional marker. A distant or receding squid never spends an attempt. As it closes, a contracting outline shows the timing. Give B its own ready shape and a matching sound. Keep the current [dodge distances](../../games/rush-racers/src/logic/hazards/squids.ts) as starting values. They represent 24, 18 or 12 ticks of squid travel on Easy, Normal or Hard. Actual reaction time depends on closing speed. Give online players an earlier cue accounting for scheduled input delay.
- **Dodge.** A fresh press in the window can evade one closing squid. An early try during the visible timing cue briefly dims the control and delays a retry. Holding B never repeats. Test rapid presses against deliberate timing and reject a version that rewards mashing. No acceleration, terrain break, enemy bonk or general immunity. An unblocked hit still latches. In media with a shake, one fresh press cuts up to 30 ticks once control returns. Skip the prompt if the latch has already expired.
- **Other attacks.** Allow one 20-tick reduction per conventional Undertow or Tractor Beam where permitted. Preserve Snare Vine and the Jet Stream counter to Cloudreach's moving Headwind. One press answers one threat, with the closest dodgeable squid first, then a latch, then a pull. On foot retain shield and decoy defense against bees. Hide actions that are unavailable during stun, trap or recovery.
- **Rivals.** Remove straightaway dashes and the automatic dash into enemies from every pilot. Include the AI that takes over a disconnected human. Give rivals the same escape rules, with reaction times that let them miss. Retune their approach to hazards before raising the difficulty.

### Replace the lost pace before adding challenge

Keep an expert race close to two and a half minutes. First measure the time lost by section. Cut empty travel, connect fast routes and only raise cruise where a section still drags. A shortcut must work with empty pockets or have a clearly visible way around. Start with one timed split per world, measured between the same approach and exit at race speed.

| Course | Where speed should come from | What happens on a miss |
| --- | --- | --- |
| Reef | Extend existing current lanes on open stretches. At the highway fork, line up the fast current or dip for a clam. Use the vent at 402 to breach past the shark at 413. | Swim through the lower water. Gil gets extra lift on a sustained steep ascent, replacing his kick ability. |
| Thornwood | Extend tailwinds on clear ground, then recheck jump distances. Carry momentum across mushroom and beetle bounces. At column 239, the held jump rejoins the treetops. | Land in the trench with a route back. Keep short hops, buffered jumps and Skip's higher jump. |
| Cloudreach | Let gliding through a ring line hold speed and a clean dive exit gain it. Transfer the puff-breaking window to a horizontal Jet Pack burst. Keep the longer open route, Puffball and Admiral Pouch. | Recover on the lower road. A missed ring must leave the next one in reach. |
| Farside | Freeze thrust, drag, cruise, rebound, gravity wells, warp exits and black holes. Use longer solar wind on empty approaches and shorten empty travel if required. Zib alone gets a little more steering on steep vertical burns, even with empty pockets, within the same speed cap. | A wide orbit costs time. The pilot can still brake, coast or take the wide route without an item. |

Use [pearls and their equivalents](../../games/rush-racers/src/logic/pickups/pearls.ts) to price detours. Each adds 1% force up to ten and grants a brief 20% force boost. A damaging hit can spill three. A player leading through a pearl line takes the pickups from the next racer. Mark the route with persistent scenery too. Give a chaser a different way to gain ground, such as a clam on the inside of the next bend. Use the existing current and jump arcs to preserve momentum. Avoid adding another meter.

**Protect the chase at the new pace.** A [squid](../../games/rush-racers/src/logic/powerups/tuning.ts) travels at 160 px/s for six seconds. At 140 px/s a racer ten tiles ahead gives up only 120 of the 160 px gap. A flyer can already cruise at 180 in a tailwind. In a mobile replay, the gull locked at tick 2775 and was still chasing at 3100, over five seconds later. A long warning for something that cannot catch you trains you to ignore it.

Test launches two, five and ten tiles behind at ordinary pace, in fast lanes and out of bends. A clear midrange shot should catch a cruising, undefended target. A well-timed speed route should buy a real escape. Record closing time, visible warning and outcome, including interceptions by a shark or copy. Check the 150 px/s bubble and 180 px/s Headwind too. Start by changing the length of fast lanes. If a world still needs help, tune local pursuit speed and the warning together. Protect the Reef squid's steering and the feeling of a last-second escape. Settle this before changing catch-up or increasing item frequency.

## 2. Give people a reason to spend an item

Keep the three fixed pockets, Nib's fourth, place-weighted draws and the rule that a full racer leaves the box for someone else. The existing ten item families are enough. A pickup should suggest a use in the next few seconds. Preserve the selected item when another lands. A player who saves it should know what they are risking on the next hit.

In 20 separate races using the standard expert bot from GO with the same courses, seeds, character and difficulty, the player gained something every race and never fired in 13. In four out of five races on each of Bramble Run and Slingshot Alley, the player gained just one item. Of 49 gains, 37 were a lantern, copy or shield. Only one was a homing item, a bee. There were no Riptides, Undertows or Cannonballs. This sample mostly tells us about an expert racing near the front. A shield can do its job without a press. It says little about the player in fourth.

### Put the choice on the course

- **Reef.** Keep the first clam at 22. At the highway fork, offer the high current with pearls or a short dip to a visibly marked Jet Fins pickup beside the slower clam line. Give this pickup one charge per racer, once per race. A full or duplicate inventory leaves that racer's pickup available. Tune the current to win a straight sprint. The fins let you choose where to pass after the routes meet. Time both to the next bend. Drop the marked pickup if it becomes the automatic best line.
- **Thornwood.** At the first raised crate near 48, use an acorn arc and a mark underneath to teach the head bump. Move a later crate onto the rising part of a natural jump. Keep a clean landing beyond it. Taking a crate should feel like a platforming success.
- **Cloudreach and Farside.** Place a balloon on the level approach to a ring group and another on the recovery route. Put a supply pod on the exit tangent of a wide orbit. Let the tight orbit save time. Give someone recovering from a miss a chance to act before the next obstacle.

[Ordinary boxes](../../games/rush-racers/src/logic/pickups/clams.ts) close for 90 ticks. Humans get one roll, rival slots up to two. Watch the fourth racer through the same approach as the leader. Test offset pairs on diverging lines before changing that economy. Aim for a useful first decision within 15 seconds of GO and a second, different opportunity before halfway on each course, including in a four-human pack. Count a meaningful defense as a decision. If a trailing racer still sees empty boxes, try individual availability at the worst bottleneck. Keep ordinary box competition elsewhere.

### What each item should do

**Fix a burst that can slow you down.** Today's [Jet Fins](../../games/rush-racers/src/logic/powerups/use.ts) hold 200 px/s along a normalized aim. Run and flight use only its horizontal part. Pressing Up and Right for a jump or flap gives about 141 px/s forward. Up alone gives zero. An ordinary tailwind already takes a flyer to 180. The new burst should always help on a clear straight, respect intentional braking and leave the player in control of the next turn.

| Item family | Decision and feedback | Change |
| --- | --- | --- |
| Jet Fins | Spend now to retake a place or keep one for the exit. | Try two bursts from a normal box. Remove the selected +15% force and faster kick cooldown that reward sitting on the last charge. Preserve faster forward momentum. Aim along facing on foot and in flight even while holding Up. Underwater follow the stick. In space add an impulse that preserves sideways drift and remains subject to wells. Keep gravity on a breach. Give each use a short wake with a definite end. Keep the ability to bonk an enemy during the burst. |
| Homing Squid | Fire at the rider ahead or clear a shark. | Keep acquisition, turn, latch, counts, ink and decoy interactions. Show a small target mark when a lock is available and a straight arrow otherwise. Preserve blind shots. Show the shooter a broken lock, decoy pop, shield block or latch. |
| Bubble Shield | Hold insurance in any slot or give it up to trap a rival. | Keep the rule. Show a shell around the portrait while protected. When selected, show the bubble going out. Stop prompting protected players to fire simply because time elapsed. |
| Puffer | Commit to a breakable wall or a crowd. | Outline breakable material in reach while selected. Match a pressed-in pose and impact sound to the actual break. Keep the slower inflated movement, so it costs something in the open. |
| Ink Sac | Cover the lane behind or cut a squid's lock. | Show the drop side. Keep Thornwood's forward Mud Pie and Farside's gravity bomb distinct with an arc or pull symbol. Only show an ink escape where ink actually exists. |
| Glow Lantern | Keep light and pearl attraction, or spend a charge to reveal the next opening. | Keep its close stun. Add a brief look ahead in darkness, lasting even after the last charge. Show what lit up without a full-screen flash. |
| Riptide | Make a fast lane now and risk towing the chaser. | Show the axis and clipped endpoint on selection. If solid terrain blocks even the first tile, keep the charge and show the obstruction. Preserve the Jet Stream answer to Headwind. |
| Undertow | Pull the field when a rival opens a gap. | Show how many racers qualify. With no legal target, retain the charge. Keep Headwind a forward shot that can miss. |
| Mimic | Draw a squid off your back. | Keep the passive and show the transfer of a lock. Remove Mimic from Easy human draws while rivals cannot attack that player. Keep it in competitive races. Defer the idea of tricking a shark with a copy. |
| Cannonball | Commit to the course's big play. | Keep Reef's invulnerable rush, the rolling Boulder, Meteor and curving Comet. Preview their direction or target with distinct shapes. Hold a Meteor charge if nobody qualifies. Never imply the three shots protect the shooter. |

Use the same eligibility rules for previews, AI and firing. Keep a deliberate miss possible. A shot into an empty corridor may still be a good bet. An invalid activation spends no charge and starts no cooldown. Holding a full set of unusable items is a failure case to test. Apart from the Easy copy, delay weight and rival-roll changes until we measure pickups, uses, shield saves, passive value, losses and full-pocket skips by place. Prioritize Jet Fins, shield cues and the Easy draw. Then fix invalid uses and add previews one at a time. Keep only previews that help people act without drawing attention off the road.

## 3. Make a line of rings something you can learn

**The first wave is flyable, and one small timing error can lose most of it.** The [existing scenario](../../games/rush-racers/scenarios/flight-ring-boost.ts) proves two passes on unlisted Sky Test. On the listed Thunderhead Pass course, a mobile replay of the first Normal pair's dash-enabled run cleared all five rings at 206–222. At Sunbreak, it caught 424, missed the next four and rejoined at 454. None of the five dash-enabled runs collected 430, 436, 442 or 448.

I replayed the same approach with a different finish. From the first ring onward, I used only Right and held glides separated by short releases. With flaps at capture ticks 2895, 2959, 2992 and 3029, the game registered all eight rings from 424 to 466. Moving just the first flap to 2891, about 67 ms earlier, gave three of eight. Four ticks later than the clean run gave six of eight. The later flaps stayed fixed. These scripted inputs on a mobile viewport show how an early mistake can carry through the line. Human playtesting still needs to establish how easily people recover.

The first flat line spaces rings 64 px apart. At baseline cruise plus a tailwind (180 px/s) that's about 21 ticks between centers. A fresh flap at 150 px/s against 420 px/s² gravity takes about 21 ticks just to reach its apex, climbing roughly 28 px. On Easy, stronger flaps and lighter gravity make that rise much larger. Holding Up limits the fall but cannot trim that rise. During the 12-tick cooldown an early press can vanish. The first success also changes the speed for the next ring.

1. Record a comfortable path at the new pace. On the flat line let the player get level and hold glide. On the first wave, cue release to drop, then space the climb for a steady flap rhythm. Place the centers along those trajectories with the real boosts active. Let the next wave ask for a deliberate dive and pullout. Pair feather arcs with persistent swoop marks so following racers can read the turn after the leader collects the feathers.
2. Try the new geometry and timing cues first, then prototype a short tap for a small correction if overshoot persists. Releasing Up early trims only flap lift. Holding keeps today's full climb and then a flatter glide. Start by halving the current 50 px/s glide descent limit and check the low tunnels for unwanted lift. Remember a press in the last four ticks of cooldown and consume it once. Down cancels it. Clear it on hits, falls, cannons, respawn and race reset. Keep bounce clouds and updrafts powerful. Check Zip and Easy separately.
3. Keep one boost per racer per ring, refresh the 45-tick benefit, and let a miss cost one reward. Start with the actual tile overlap. Widen the opening together with the art only if clean-looking passes still miss. Give each pass a rising note and brighten the next ring. End the phrase after a short group with a flourish, never another speed multiplier.

Prove each intended line on the listed course with ordinary inputs and no items, separately for routes that diverge. On the teaching line, target five of five with the nominal inputs and at least four with a flap shifted three ticks each way. On Sunbreak require a clean eight, at least six with the entry shifted four ticks either way, and a deliberate recovery within two rings after a miss. Check empty and capped feather counts, a stripped line, headwinds, a cannon exit and the strongest flap. Recheck the pilot with changed lift and actual speed before judging how often it misses. Keep a low route for learning and overtakes. Judge ease of use with players as well as the automated pilot.

## 4. Give the obstacles a move the player can read

**Start on Reef after removing automatic bonks.** Sunlit Shallows has 17 eels and three sharks. An eel can touch racers for 24 of 150 ticks and reaches two tiles only at peak extension. Sharks already charge. In the five dash-enabled Normal runs, 15 charges targeted the player and only one shark hit was recorded against that player. There were four eel hits against the player. Hits can include shield blocks and ordinary contact. None of these counts measures how often someone had to change course.

### Eels should guard a desirable line

The hole at 205 points horizontally out of a wall below the high current. Speeding up that cycle still leaves the upper route clear. First test a repositioned hole near the clam pair at 211 that guards one approach and leaves the other open. Repeat at one surface ridge (396 or 428). Keep the remaining holes rhythmic.

At the selected holes, start the warning when projected travel puts a racer in the strike lane near peak extension, about 48 ticks away. Show eyes and directional bubbles for 36 ticks. Commit to the existing two-tile sweep, retract, then rest through the pack. If the first sighting is too late for a full warning, skip the ambush. A second racer entering during a lunge needs a visible escape. Let players bait the lunge, slip past or burst through with an item.

### Let the shark gain on someone

The [shark](../../games/rush-racers/src/logic/hazards/enemies/shark.ts) already turns throughout its charge on Normal and Hard. It sees up to eight tiles ahead in a 45-degree half-angle with clear sight, warns for half a second, then covers at most 84 px in 36 ticks. That leaves a 44 px gap at maximum sight distance even against a stationary point. That works for an interception. It gives little room to close from behind.

- **Hall at 228.** Teach the head-on charge. Put its patrol across the pearl approach, with the floor current as a visible escape. Point the fin at the chosen racer. Show when the shark commits to the final straight and when it is safe to cut back. Make the short recovery visibly harmless if it invites a pass. Today contact during recovery still hurts.
- **Surface at 413.** Prototype one real pursuit. Let the patrol turn toward a racer that passes nearby, show a wake and keep the 30-tick warning. Test a short acceleration from behind, with enough time to close a two-tile gap measured at launch against an ordinary swimmer. For example, a 48 px/s advantage over 0.8 s closes about 38 px. Stop steering before contact, bound the chase to this stretch, slide at the surface and break off on rock or loss of target. A clean cross, breach or burst can escape. Keep two bonks or one squid to beat it.
- **Check the setup.** The vent at 402 cycles every four seconds, 11 tiles from the shark's home. Give an early fin cue before the decision and test arrivals across all vent phases. Where the vent is quiet, leave a steering exit below. If the timing rarely lines up, move the patrol or vent. Keep the shark at 778 unchanged in this pass.
- **Easy is the default.** Its shark explicitly skips the player as a target. Keep that protection, put a visible rival pursuit on the player's route when possible and teach the eel with a wider margin. Explain Easy's extra light and gentler opponents on the level selector. Normal introduces the player chase. Hard can track longer while leaving an escape. Keep hit stun unchanged.

For each authored encounter record a greedy run that gets caught, a cue-driven sidestep with empty pockets and an item play that wins time. Repeat with a tightly grouped pack and a trailing player. Count lane changes, near misses and successful defenses as well as damage. Reject overlapping eel, shark and terrain timing that closes every exit. Keep these changes local to the chosen encounters until each other world's creatures have been tested.

## 5. Make darkness change a route choice

Easy grants the human the lantern's extra 32 px on top of the normal 64 px light radius. A moving pool can lead by 16 px, and rivals, decoys and squids also carry light. Tightening every radius would hurt people who already struggle at speed.

Prototype one fork in Reef's cave (788–837). A continuous chain of luminous shells marks a winding safe way. A broken pair of glints marks a short inner line past a **cycling** eel. Before the fork, dip off the pearl line to brush a bright shell. It sends a personal pulse ahead that shows whether the eel is hiding, winding up, lunging or retracting. The detour costs speed. If the eel just struck, cut inside. If its eyes are opening, stay on the lit bend. Put the pulse close enough to the split that the information is still useful on arrival.

The lantern's passive lights more of the approach. Firing it reveals the live crossing without leaving the fast line, even on the last charge. Selene sees the crossing unaided. Easy keeps generous lighting and a steady trail. The short route should win after a clean entry and lose after a collision. Test the same player twice with different eel phases. Knowing the map should help without answering the timing question.

Keep hazards, safe edges and warnings readable at maximum approach speed, even in silence. Use outlines on the route and a steady reveal under reduced motion. A rival with poor night sight should favor the marked path unless it earns the same information. If testers take the same path for the same reason as in daylight, cut the mechanic and shorten the dark stretch. Only expand on success. In Bramble Run, show both lips of every pit and use fireflies to show the higher landing. Keep Farside's Moon Shadow and late split readable at drift speed. Leave the sky's lightning as its own challenge.

## 6. Feedback during the race

The mobile capture at Sunbreak (tick 2900) showed a lock arrow on top of the section name and a shield selected while the use hint pulsed. In a staged Normal cave capture (race tick 14), FINAL STRETCH filled the space over a latched racer while PRESS B appeared during stun. These cases suggest a few precise changes.

- Give the driving lane to the racer. Threats take priority over section names, final stretch and tutorial hints. Move final stretch to the progress strip. Reserve the corridor ahead of the racer for gameplay. Keep the edge arrow clear of the touch controls.
- Reuse the dash space for the selected action. On gain or swap, show a short verb and direction beside its icon, such as BURST, DROP or THROW. Keep A's existing item icon. Show remaining charges and a short cooldown wipe. A full inventory gets one quiet indication at a missed box. Never auto-fire or auto-replace.
- A hit should answer what happened before the next turn. Show the source direction and a cracked shield, the actual lost item flying away, or the recovery state as appropriate. A shield still allows knockback today. Separate a block from a damaging hit in sound and art. Use the existing motion setting and pair each important sound with a shape. Check a four-slot racer in a four-player pack with name tags, touch controls, sound off and reduced motion.
- At results keep Race again first. Add one concrete highlight when available, such as the player's longest ring line or a successful decoy. Skip generic praise and another page. Rename the offline Character button to Change course when it goes to course selection.

## What changed after the challenge review

The Astra 6.3 `ce:devils-advocate` review checked the draft against the rules and both race samples. Its strongest objection was that a faster race could make the favorite item useless. The plan now checks whether attacks can close the gap before approving speed changes. It also separates a head-on strike from a chase that can close from behind, and calls for testing the vent across its whole cycle.

Three other decisions changed. Zib gets a steering perk without drawing an item. Easy drops the decoy from the human draw because its main defensive job is unavailable. The cave pulse costs a detour and reveals a live threat, so the shortcut stays interesting after the first visit. I kept a separate timed defense because a player with empty pockets should still have a chance against a squid.

## Build order and the 9/10 decision

1. **Private Reef prototype.** Compare present play against a fast baseline with no free speed button, timed defense, two Jet bursts and one pickup fork. Tune all four racers together. Keep today's obstacles first. Stop if it feels slower or if winning depends on drawing speed.
2. **Movement and item pass.** Prove the same rules on the other courses. Solve the teaching rings and Sunbreak, then recheck the full courses with jumps, drift and shortcuts. Include the HUD, item feedback, hints, How to Play and rival behavior with each rule. Avoid a partial public control change.
3. **Pressure and night.** Add daylight encounters one at a time. Prototype the cave fork last. Defer shark bait, the results highlight and further night mechanics until the main changes work. No extra inventory, crafting, new worlds or additional race buttons.

### Conditions for moving past the prototype

- **Pace and skill.** Target a median expert time within 5% of each old course baseline on matched seeds. Compare four policies using identical steering skill and opponents. Run steering alone, steering plus defense, full play without Jet Fins, then full play. Time the same splits and record wins. Target less than a 5% median time penalty for deliberately skipping Jet Fins on Normal and at least one win without them in ten seeds per racer. If ignoring speed items sinks an otherwise strong player, rebalance the routes before the draws. Repeated B presses in empty space must produce exactly the same motion as no presses.
- **Balance.** Preserve the Easy completion and stun limits, Normal's six podiums in ten for the steering-only bot and Hard's close wins. Keep testing the existing Normal four-win expert advantage while separating out timing, route and item effects. Investigate a failure before changing that threshold. Run the [course checks](../../games/rush-racers/COURSES.md) and remeasure par with all eight characters and 200 Hard seeds per course. Check that Farside coast, wall rebound, well swing and warp exit follow identical trajectories with matching entry state and no burst on unchanged geometry. Check Zib’s revised vertical steering separately.
- **Reliability.** Update the flight pilot's puff route to depend on actual breaking ability, including item availability. Test jump links and respawns at the new pace. Verify a same-tick swap and use, a full fourth pocket, a lost charge, a missed dodge and two simultaneous threats. Exercise a four-human room, input delay, a non-host view and takeover. Track counters and reveal timers in deterministic state. Confirm matching world hashes across browsers. Re-record the top route and update deliberate hash pins after behavior settles.
- **Records.** Fastest times are [saved by course and difficulty](../../games/rush-racers/src/logic/records.ts). Separate incompatible old times from current comparisons. If the save changes, capture a v7 fixture before editing, migrate the old records and retain settings, last course, racer and race count. Keep online races unsaved. Update the game design and control guide when the new rules ship.

**Human playtest proposal.** Run two counterbalanced sessions per participant with 12 players, half touch and half keyboard, mixing first-time and returning players. Compare old and new Reef races, repeat the flight and cave sections, try the same orbit in both builds and finish with a friends race. Give each player a turn firing and evading a squid on Normal. Include a fresh Easy start. Record decisions before asking for ratings. Start with these thresholds for deciding whether to expand.

- At least 9 of 12 prefer the new race and can describe a place earned by steering or item timing. At least 5 of 6 touch players can use and switch an item without coaching by race two.
- At least 9 of 12 take four of the first five rings by attempt three. At least 9 recognize how to evade the shark and can describe both cave options. Check each group for a touch-specific failure.
- Require no drop in median ratings for the Homing Squid exchange or Farside handling. Call this a 9/10 candidate when the revised game earns a median of at least 9 and at least 9 of 12 choose another race without prompting. Use this small group to guide the next round of playtesting.

## Baseline checks

The 199 focused tests below passed, as did typecheck and lint. I checked mobile captures of the item well, cave, lock-on and Thunderhead Pass, plus the flight-ring-boost and well-swing scenarios. These checks describe the original build. The proposed changes still need implementation and playtesting.

<details>
<summary>Test paths and commands</summary>

```sh
pnpm arcade test rush-racers \
  src/logic/powerups/dash-meter.test.ts \
  src/logic/powerups/use.test.ts \
  src/logic/pickups/clams.test.ts \
  src/logic/pickups/rings.test.ts \
  src/logic/media/flight/physics.test.ts \
  src/logic/hazards/squids.test.ts \
  src/logic/hazards/enemies/eel.test.ts \
  src/logic/hazards/enemies/shark-levels.test.ts \
  src/engine/view/dark-math.test.ts \
  src/engine/view/hints.test.ts
pnpm arcade check rush-racers --skip-tests
```

</details>

<details>
<summary>Reproduce the eight, three and six-ring passes on the baseline</summary>

Run from the repo root at `83a14c1`. The shared approach selects Normal and flies to the dip. The three endings differ only in the timing of the first Up press after ring 424. In each run's `events.jsonl`, read `ring.passed` for `player` after tick 2880. The eight rings in course order have indices 46, 55, 63, 64, 56, 47, 42 and 43. The CLI summary aggregates all racers.

```sh
approach='_*25 down _*2 down _*2 down _*2 fire _*3 up _*2 up _*2 up _*2 fire _*25 fire _*25 fire _*181
right+dash*1 right+up*12 right*4 left*5 left+down*7 left*12 right+up*23 left+down*15 down*3
right+down*1 down*1 right+down*1 right*1 left*1 _*6 right+up*22 left+down*6 down*6 right+down*1
down*1 right+down*1 down*2 right*1 left*6 right+up*1 right+up+dash*1 right+up*4 left+up*2 right+up*1
left+up*1 right+up*4 left+up*2 right+up*4 up*1 left+up*3 right+down*3 down*1 left+down*1 left*1
left+down*1 left*1 _*4 right+down*2 right*2 right+dash*1 right*2 right+up*5 _*14 right*28 left*1
right+up*30 right+down*7 right*33 right+up*18 up*2 right+up*1 up*2 right*13 right+up*23 right+down*9
left+down*3 _*1 right*7 right+dash*1 right*15 left+up*8 right+up*13 right+dash*1 right+up*16 right*1
right+up*12 right*1 right+up*1 left+up*9 up*2 _*2 left+up*1 up*11 left*1 _*1 up*12 _*2 up*12 _*2
left+up*1 up*11 _*2 up*12 _*2 up*12 _*2 up*12 _*2 up*12 _*2 up*12 _*2 up*12 right*1 right+dash*1
right+up*12 right*2 right+up*12 right+down*56 right*6 right+dash*1 right*1 right+up*46
right+up+dash*1 right+up*10 right*1 right+up*12 right*1 right+up*16 right*1 right+up*12 right*2
right+up*12 right*2 right+up*12 right*2 right+up*12 right+dash*1 right*1 right+up*23 right+down*18
right*8 right+dash*1 right*2 right+up*29 right+down*17 right*10 right+up*13 right*1 right+up*12
right*2 right+up*8 left+up*4 left*2 left+up*2 up*7 left+up*1 up*2 _*2 up*3 left+up*1 up*5
right+up*23 right+up+dash*1 right+down*20 right*4 left*1 right*4 right+up*7 right+up+dash*1
right+up*21 left+up*2 right+up*27 right*1 right+up*23 right+up+dash*1 right+up*33 right*1
right+up*16 right*1 right+up*13 right*1 right+up*12 right*2 right+up*12 right*2 right+up*12 right*2
right+up*1 right+up+dash*1 right+up*51 right*1 right+up*42 right+up+dash*1 right+up*15 right*1
right+up*30 right+down*17 right*7 right+dash*1 right*1 right+up*15 right*1 right+up*12 right*2
right+up*12 right*2 right+up*36 right+up+dash*1 right+up*2 right*1 right+up*58 right*1 right+up*30
right+up+dash*1 right+up*14 right*1 right+up*53 right*1 right+up*13 right+down*17 right*11
right+dash*1 right*4 right+up*56 right*1 right+up*4 right+up+dash*1 right+up*53 right*1 right+up*44
right+up+dash*1 right+up*1 right*1 right+up*9 left+up*1 right+up*8 right+down*4 right*24 right+up*44
right+up+dash*1 right+up*15 right*1 right+up*58 right*1 right+up*2 right+up+dash*1 right+up*53
right*1 right+up*35 right+up+dash*1 right+up*22 right*2 right+up*39 right*1 right+up*42
right+up+dash*1 right+up*14 right*1 right+up*15 right+down*16 right*15 right+up*40 right+up+dash*1
right+up*18 right*1 right+up*43 right+up+dash*1 right+up*14 right*1 right+up*58 right*1 right+up*41
right+up+dash*1 right+up*12 right+down*16 right*10 right+up*12 right+down*11 right+down+dash*1
right+down*13 right*16'
for entry in 'right*4 right+up*63' 'right+up*67' 'right*8 right+up*59'
do
  pnpm arcade see rush-racers --mobile --seed 1 --query course=thunderhead-pass \
    --input "$approach $entry right right+up*32 right right+up*36 right right+up*87" \
    --at 2900,2960,3030,3100
done
```

</details>
