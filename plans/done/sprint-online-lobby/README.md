# Sprint: online lobby and live rival

Status: done

Skill: sprint (orchestrated through foreman/Codex at the user's request). Landing branch: `sprint/online-lobby`.
Gate: `pnpm arcade check` (no slug: packages change) and `pnpm arcade smoke` (all games).

## Spec

1. Rush Racers 3D off the landing page: `games/rush-racers-3d/game.json` status `draft` (also leaves the production build; the user chose this).
2. Shared online primitives in a new `packages/online` (`@arcade/online`): room transport (WebSocket and in-memory), room-link parsing, share/clipboard, keeping `?room=<code>` in the address bar, and the pure 4-cell room-code entry model now inside Rush Racers. Both games switch to it. Lobbies, sessions and codecs stay per game.
3. Square Up online lobby: a "join room" path that takes a typed code; the host's room shows an invite card (big code, copy invite link, how a friend joins) until a rival arrives; the address bar carries `?room=<code>` for host and guest; the start row says plainly what it waits for. Works on phones.
4. Square Up live rival: the rival's falling pair is drawn as it moves, from small "pose" frames sent when the local pair moves or turns, throttled, cosmetic only (never touches the replica or its hash).

## Phases

### Phase 1: shared package + live rival

| Lane | Owns files | Run | Status |
| --- | --- | --- | --- |
| a | `packages/online/`, both games' `src/net/transport/`, `src/engine/online/{room-link,page-ports}.ts`, Rush Racers `friends-screen.ts`, `biome.json` net import rule, `docs/repo-map.md` | foreman `online-pkg` | merged |
| c | Square Up `src/net/{codec,session,contracts}.ts`, `src/engine/view/` rival pair drawing, their tests | foreman `rival-pose` | merged |

### Phase 2: Square Up lobby UX (after lane a lands)

| Lane | Owns files | Run | Status |
| --- | --- | --- | --- |
| b | Square Up `src/engine/flow/online-*.ts`, `src/engine/online/`, `src/engine/panels.ts`, `view/panel-*.ts`, `capture-stages.ts`, `tests/online*.ts` | foreman `lobby-ux` | merged |

DESIGN.md and this file are the orchestrator's.

## Log

- Lanes a (online-pkg), c (rival-pose) and b (lobby-ux) merged. Final review: no blocks; fixed join-flow defects (version refusal, edits from rows, Backspace, stale taps), pose rate (spawn and input only, receiver extrapolates gravity: 62 -> 9 frames per 600 scripted ticks), render allocations, and determinism lint over packages/online.

## Follow-ups
