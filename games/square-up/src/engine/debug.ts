/**
 * What `window.__arcade.debugSummary()` and `debugState()` report: a few fields for the CLI summary
 * and scenario assertions, and the fuller state for `state.json`. A real match carries each seat's
 * `hash`, so two runs of the same input can be compared with one number per board.
 */
import { gridToAscii } from '../logic/grid.ts';
import { hashPlayfield } from '../logic/hash.ts';
import type { Playfield } from '../logic/playfield.ts';
import type { OnlineState } from './flow/online-state.ts';
import type { Panel } from './panels.ts';
import type { Runtime } from './runtime.ts';

function seatSummary(pf: Playfield, name: string | undefined) {
  return { name, phase: pf.phase, trianglesLeft: pf.trianglesLeft, score: pf.score, pieces: pf.pieceIndex };
}

/** `solo`, `cpu` (versus against the bot), `local` (two people, one keyboard) or `online`. */
function modeOf(rt: Runtime): 'solo' | 'cpu' | 'local' | 'online' {
  if (rt.match?.config.mode !== 'versus') return 'solo';
  if (rt.seats.some((seat) => seat.kind === 'remote')) return 'online';
  return rt.seats.some((seat) => seat.kind === 'cpu') ? 'cpu' : 'local';
}

/** The first seat a person on this browser steers: online the local seat, which may be 1; else 0. */
function localSeat(rt: Runtime): number {
  return Math.max(
    0,
    rt.seats.findIndex((seat) => seat.kind === 'human'),
  );
}

/** Versus online as scenarios read it: room, players, session view (with the rival's pose) and join entry. */
function onlineSummary(online: OnlineState, panel: Panel | null) {
  const view = online.client?.view;
  const tiles = panel?.id === 'join' ? panel.codeTiles : undefined;
  return {
    status: view?.status ?? 'menu',
    reason: view?.reason ?? null,
    code: online.code,
    message: online.message,
    join:
      tiles && panel
        ? {
            code: tiles.cells.join(''),
            focus: tiles.selected === null ? { item: panel.items[panel.cursor]?.id } : { tile: tiles.selected },
          }
        : null,
    canStart: view?.lobby.canStart ?? false,
    peers: (view?.lobby.peers ?? []).map(({ id, you, host, pick, ready, ping }) => ({
      id,
      you,
      host,
      pick,
      ready,
      ping,
    })),
    session: view?.session ?? null,
  };
}

/**
 * The small summary scenarios assert on: scene, save status, the panel's id, title, message and
 * selected item id (null when no panel is up), the match's mode, status and seats with their
 * names, and online the client's view.
 */
export function debugSummary(rt: Runtime, saveStatus: string): Record<string, unknown> {
  const { match, panel } = rt;
  return {
    scene: rt.scene,
    save: saveStatus,
    panel: panel?.id ?? null,
    title: panel?.title ?? null,
    message: panel?.message ?? null,
    selected: panel?.items[panel.cursor]?.id ?? null,
    ...(rt.online ? { online: onlineSummary(rt.online, panel) } : {}),
    ...(match
      ? {
          mode: modeOf(rt),
          status: match.status,
          level: match.handicaps[localSeat(rt)]?.level,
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
