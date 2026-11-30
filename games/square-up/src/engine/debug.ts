/**
 * What `window.__arcade.debugSummary()` and `debugState()` report: a few fields for the CLI summary
 * and scenario assertions, and the fuller state for `state.json`. A real match carries each seat's
 * `hash`, so two runs of the same input can be compared with one number per board.
 */
import { gridToAscii } from '../logic/grid.ts';
import { hashPlayfield } from '../logic/hash.ts';
import type { Playfield } from '../logic/playfield.ts';
import type { Runtime } from './runtime.ts';

function seatSummary(pf: Playfield, name: string | undefined) {
  return { name, phase: pf.phase, trianglesLeft: pf.trianglesLeft, score: pf.score, pieces: pf.pieceIndex };
}

/** `solo`, `cpu` (versus against the bot) or `local` (two people, one keyboard). */
function modeOf(rt: Runtime): 'solo' | 'cpu' | 'local' {
  if (rt.match?.config.mode !== 'versus') return 'solo';
  return rt.seats.some((seat) => seat.kind === 'cpu') ? 'cpu' : 'local';
}

/**
 * The small summary scenarios assert on: scene, save status, the panel's id and selected item id
 * (null when no panel is up), and the match's mode, status and seats with their names.
 */
export function debugSummary(rt: Runtime, saveStatus: string): Record<string, unknown> {
  const { match, panel } = rt;
  return {
    scene: rt.scene,
    save: saveStatus,
    panel: panel?.id ?? null,
    selected: panel?.items[panel.cursor]?.id ?? null,
    ...(match
      ? {
          mode: modeOf(rt),
          status: match.status,
          level: match.handicaps[0]?.level,
          wins: match.wins,
          seats: match.seats.map((pf, seat) => seatSummary(pf, rt.seats[seat]?.name)),
        }
      : {}),
  };
}

/** The full state: scene, save, stage, the panel, and per seat its summary, board, falling pair and hash. */
export function debugState(rt: Runtime): Record<string, unknown> {
  const { match } = rt;
  return {
    scene: rt.scene,
    save: rt.save,
    stage: rt.stage,
    panel: rt.panel,
    match: match && {
      status: match.status,
      game: match.game,
      wins: match.wins,
      handicaps: match.handicaps,
      tick: match.tick,
      seats: match.seats.map((pf, seat) => ({
        ...seatSummary(pf, rt.seats[seat]?.name),
        chain: pf.chain,
        next: pf.next,
        active: pf.active && { colours: pf.active.colours, placement: pf.active.placement },
        ascii: gridToAscii(pf.grid),
        // A staged playfield is a hand-built literal with made-up rng state; its hash means nothing.
        hash: rt.stage ? undefined : hashPlayfield(pf),
      })),
    },
  };
}
