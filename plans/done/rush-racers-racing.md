# Plan: Rush Racers, a better race

Status: done

Skill: deliver. Profile: deliver. On resume, re-read shared/lane-dag.md before anything else.
plan_graph: /Users/riley/.codex/plugins/cache/claude-essentials/ce/6.3.2/shared/scripts/plan_graph.py
Started: 2026-12-14. Timebox: none. Landing branch: deliver/rush-racers-racing.
Gate: `pnpm arcade check rush-racers && pnpm arcade test rush-racers @bars && pnpm arcade smoke rush-racers`. Filtered tests: `pnpm arcade test rush-racers <paths>`. Typecheck: `pnpm arcade check rush-racers --skip-tests`.
Runner: plain commands or rr suite for the full Vitest run.
Worktree setup: `pnpm install --frozen-lockfile --prefer-offline`.

## Spec

Adopt the accompanying gameplay review, already challenged by Astra. Give racers speed through driving, a useful inventory and readable threats. Protect space handling, squids and Easy. Treat exact tuning, item counts and individual prototype landmarks as playtest candidates. No new worlds, art packs, currencies or input bits. The user delegates approval to the release lead. A rating from people remains a follow-up.
Error model: an unavailable action preserves inventory and control state. Unknown course, save and network inputs continue through existing validators.

## Contracts (scaffold commit)

Keep stepRace, stepWorld and the network protocol. The coordinator owns the input boundary, AI, speed tuning outside flight, balance, inventory supply, cave, UI, audio, docs and release. The shared Racing contracts test defines initial failing behaviors. All lanes use the existing World, Intent and status interfaces. No dependency between lanes.

## Phases

### Phase 1: Racing and feedback
Scaffold: 2198adb76e833f77a1371caa9ecc6c39d3f5553b
Tag: rush-racers-racing-phase-1
Demo: play the four listed courses with direction, fire, cycle and a defensive B.
Test cases: buffered flap, cancel, line recovery, safe shark recovery, committed charge and eel escape, invalid pulls and lane placements, no passive burst speed, empty pockets, squash duplicate counter inputs, human and AI parity, online determinism, Easy, dark contrast, HUD and touch.

| Lane | Size | Owns files | Reads | Tests | Model | Status | Branch | Done when |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| a | M | games/rush-racers/src/logic/media/flight/, games/rush-racers/src/logic/courses/thunderhead-pass.ts, games/rush-racers/src/logic/pickups/rings.ts, games/rush-racers/src/logic/pickups/rings.test.ts | contracts | games/rush-racers/src/logic/racing-contracts.test.ts | astra | merged | t3/rush-racers-buffered-flap | ring lines flyable |
| b | M | games/rush-racers/src/logic/hazards/enemies/, games/rush-racers/src/logic/courses/sunlit-shallows.ts, games/rush-racers/src/engine/view/enemy-view.ts, games/rush-racers/src/engine/view/enemy-look.ts, games/rush-racers/src/engine/view/enemy-look.test.ts | contracts | games/rush-racers/src/logic/racing-contracts.test.ts | astra | merged | t3/reef-enemy-ambush | Reef pursuit and ambush |
| c | M | games/rush-racers/src/logic/powerups/, games/rush-racers/src/logic/pickups/clams.ts, games/rush-racers/src/logic/pickups/clams.test.ts, games/rush-racers/src/logic/ai/items.ts, games/rush-racers/src/logic/ai/items.test.ts | contracts | games/rush-racers/src/logic/racing-contracts.test.ts | astra | merged | t3/rush-racers-item-behavior | useful bursts and no waste |
| d | M | games/rush-racers/src/engine/view/how-to-play/, games/rush-racers/src/engine/screens/how-to-play.ts, games/rush-racers/src/engine/screens/how-to-play.test.ts, games/rush-racers/src/engine/scenes/how-to-play.ts, games/rush-racers/src/engine/worlds/reef/cast.ts, games/rush-racers/src/engine/worlds/reef/cast.test.ts, games/rush-racers/src/engine/worlds/farside/cast.ts, games/rush-racers/scenarios/how-to-play.ts | contracts | | astra | merged | t3/rush-racers-how-to-play | accurate lessons |

#### Lane a brief

Implement review §3. Tune the listed course for stick-only racing with no manual kick. Keep the raw physics kick interface for now. Flatter glide, forgiving timing, ensure an early second flap buffers once in last four ticks and cancels on Down and interruption. Add tests for real lines and perturbations. Check pilot with no kick. Target 150s by tuning the listed course cruise/winds. Move some balloons onto useful approaches. Keep strong bounces, dives and Easy. Update conflicting flap tests. Mutations include consuming twice, stale buffer, missing the second wave. Coordinator owns external state fields, hash and reset integration if needed.

#### Lane b brief

Implement review §4. Local authored Reef ambush eels and pursuing shark with robust movement, cues, harmless shark recovery, exit and counterplay. Preserve Easy and ordinary enemies. Test the real encounters with stepWorld and prove a readable avoidable hit. Mutations include an unannounced strike, infinite tracking, harmless charge and painful recovery. Keep outside courses stable. Update conflicting recovery expectations only. Coordinator owns dark cave and pace after merge.

#### Lane c brief

Implement review §2 item behavior. No passive fins, a useful deliberate burst preserving drift and vertical control, retain charges on impossible lanes, empty pulls or Meteor, no Easy human copy. Maintain same targeting rules for AI and player. Preserve regular counts unless evidence dictates. Keep existing API. Test through real gameplay, including invalid uses, intentional misses and strong winds. Mutations include losing momentum on diagonal, swallowing a charge and suppressing a valid shot. Migrate contradicted expectations in owned tests. Leave dash meter, course geometry, UI and lantern reveal timing to coordinator.

#### Lane d brief

Teach item bursts and timed defense in all How to Play text, demos and corresponding cast descriptions. Cover keyboard and touch, no on-foot B or passive fins, flight puff via Jet Pack, Gil and Zib steep steering. Mutations include stale movement arrows, passive text and lesson order. Check scenario and see frames.

## Log

Initial four regression checks fail against the reviewed build. Coordinate release as one phase because all four courses share balance gates.

### Integration decisions

Played and captured the listed courses with the original drills kept available. The course selector and character picker are now described accurately by Change course. A results row uses BEHIND for a rival still racing at the human finish. Previous bests stay intact because the race distance and target duration are comparable. Players keep their settings and race history.

A timed turn or a burst beats the marked Reef encounters. Moving the pursuit from column 413 to 408 shows the fin before the vent decision. The lit path in the cave took 139 ticks through the test segment. The current took 92 on a clean pass and 144 on an eel strike. The original 60 Hz tests counted the last step from zero. These durations include the crossing step.

The new cruise pace and the removal of repeatable acceleration invalidated the old expert advantage over equally precise steering. Keep the four-win margin against a novice and the separate six-podium floor for steering alone. The flight course now leaves space below the opening spark and removes the overhang over a stuck recovery at 544. Running hesitation scales with the course tuning. Keep the original timing in the unlisted run drill.

Ten Normal seeds as Rudy with the same expert steering policy, in seconds. Plain steering strips all buttons. Defense adds only the contextual press. No jets allows the other items. The last column counts steering-only wins.

| Course | Plain steering | Defense | No jets | All | Plain wins |
| --- | ---: | ---: | ---: | ---: | ---: |
| Sunlit Shallows | 153.0 | 150.3 | 149.3 | 150.9 | 9 |
| Bramble Run | 146.6 | 146.6 | 144.3 | 143.6 | 8 |
| Thunderhead Pass | 146.1 | 146.1 | 146.1 | 146.0 | 10 |
| Slingshot Alley | 150.9 | 150.6 | 150.6 | 150.4 | 10 |

These are medians over seeds 1–10. Skipping Jet Fins added at most 0.7 seconds to the median, on Bramble Run. The steering-only pilot across all eight racers won 71 of 80 on Reef, 63 on foot, 78 in flight and 79 in space. The other 29 runs finished second. Every combination of course and character won at least five races. The simulations measure timing. Enjoyment still needs human playtests.

After the final puff fix the two-tile Normal target left Gil below the four-win margin. Both 2.1 and 2.5 tiles cleared the margin across the roster. We kept 2.1 so the pack stays closer. Easy’s minimum chase multiplier came down from 0.25 to 0.20 so a child has time to recover. Hard uses an 8.5-tile target after a run at eight left Gil with 16 of 30 wins against a floor of 17.

Marked supplies made the extra rival draw excessive on Easy and Normal. Removing the extra draw reduced Nib’s median from 15 to 10.5 uses in the 40-race sample. Easy flight now allows a ten-second pause and recovery to the podium in two of three scripted runs.

The full game check and 120 production smoke cases passed. The first difficulty run exposed excess item use and three flight balance misses. All affected files passed after tuning. The normal and hard pack have a fixed pace reference independent of measured par. A displayed or measured time should never change how a rival drives.

### Release review

The independent Astra code review found eight issues. Accepted all eight.

- A warning from behind could take priority over a head-on shot. The nearest ready dodge now wins in either projectile order.
- A disconnected player could cause false timeouts. Standings follow the same active human slots as the finish rule.
- The flight pilot still looked for a native dash. It plans a profitable puff route with a ready Jet Pack and selects that slot when lined up. The companion regression checks a non-Baron rival both with and without the pack, including the tile and the actual passage.
- A steering correction could lay a short current across the track. Item selection and firing now use the same stick direction.
- The steering-only gate now checks the first actual button input as well as the events. Forcing B failed it on tick 181.
- The pursuit tests show that a five-tile lead at cruise is vulnerable in flight and a tailwind can carry a flyer to safety.
- The audio test checks pitch through consecutive rings, a gap and a race restart.

The second review confirmed all eight fixes. It also caught a pilot with item use disabled committing to the puff route. The route now requires a pilot that can spend items. The regression failed with a broken puff and passed with the puff intact and the pilot turning back.

### Extended flight checks

The full Hard sample exposed a rare stalled route. On seed 145, another racer broke only the two bottom tiles of a puff wall at column 1388. Rudy kept aiming for a waypoint on the other side of the solid lip. A pilot that hits a puff now reads the new corner instead of holding the old target. The regression failed on a timeout and now requires a finish without a ten-second stall.

The game check caught a circular import between flight route planning and the projectile registry. Moving burst eligibility to the inventory module kept the two decisions consistent and removed the dependency on firing effects.

The course harness measured every character on Hard over seeds 1–200. All 6,400 finished. Rounded mean finish times were 8,982 ticks on Sunlit Shallows, 8,854 on Bramble Run, 9,047 on Thunderhead Pass and 9,119 on Slingshot Alley. With those par values, the fewest close wins for any character on any course was 25 of 30. The minimum is 16.

### Release decision

Approved for main under the user’s delegated release decision. The phase tag is the integrated candidate. The review fixes and final balance measurements follow it on the release branch. The game check, all 120 browser smoke cases and the 278 difficulty cases across the full run and affected reruns passed. The engineering checks support release. The human rating remains unmeasured.

## Follow-ups

Run independent human rating sessions as proposed in the review.
