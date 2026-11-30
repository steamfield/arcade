/**
 * The versus panels as plain data, like the rest in `panels.ts`: the setup panel and how its rows
 * change the picks, the result after each game, and match over. Kept apart from `panels.ts` so
 * each file stays one screen's worth of panels.
 */
import type { Handicap } from '../../logic/difficulty.ts';
import type { Panel, PanelItem, PanelStat } from '../panels.ts';
import type { SeatInfo } from '../seats.ts';
import { cyclePick, type PickRow, type VersusPicks } from './versus-setup.ts';

/** What the result and match-over panels show. */
export interface VersusResult {
  seats: readonly SeatInfo[];
  /** Games won per seat. */
  wins: readonly number[];
  /** The seat that won the game (or the match), or null for a draw. */
  winner: number | null;
  /** Each seat's handicap for the next game when Even it out moved one; otherwise null. */
  nextHandicaps: readonly Handicap[] | null;
}

const PICK_ROWS: readonly string[] = ['level', 'level2', 'skill', 'evenItOut'] satisfies PickRow[];

function levelItem(id: 'level' | 'level2', label: string, value: string): PanelItem {
  return { id, label, value };
}

/**
 * The setup for `picks.kind`: for cpu your level, cpu skill, even it out; for local player 1's and
 * player 2's levels and even it out; then start and back.
 */
export function versusSetupPanel(picks: VersusPicks): Panel {
  const [first, second] = picks.levels;
  const seatRows: PanelItem[] =
    picks.kind === 'cpu'
      ? [levelItem('level', 'your level', first), { id: 'skill', label: 'cpu skill', value: String(picks.skill) }]
      : [levelItem('level', 'player 1', first), levelItem('level2', 'player 2', second)];
  return {
    id: 'versusSetup',
    title: picks.kind === 'cpu' ? 'versus cpu' : 'versus',
    stats: [],
    items: [
      ...seatRows,
      { id: 'evenItOut', label: 'even it out', value: picks.evenItOut ? 'on' : 'off' },
      { id: 'start', label: 'start' },
      { id: 'back', label: 'back' },
    ],
    cursor: 0,
  };
}

/**
 * The picks after activating the setup panel's selected row: `direction` -1 or 1 cycles it and 0
 * (confirm) steps it forward. Null when the selected row is not a pick (start, back).
 */
export function pickChange(panel: Panel, picks: VersusPicks, direction: -1 | 0 | 1): VersusPicks | null {
  const id = panel.items[panel.cursor]?.id;
  if (panel.id !== 'versusSetup' || !id || !PICK_ROWS.includes(id)) return null;
  return cyclePick(picks, id as PickRow, direction === 0 ? 1 : direction);
}

/** "you win" for the seat called you, otherwise "<name> wins". */
function winTitle(seats: readonly SeatInfo[], winner: number): string {
  const name = seats[winner]?.name ?? `seat ${winner + 1}`;
  return name === 'you' ? 'you win' : `${name} wins`;
}

function gamesStat(wins: readonly number[]): PanelStat {
  return { label: 'games', value: wins.join(' - ') };
}

function levelStats(result: VersusResult): PanelStat[] {
  if (!result.nextHandicaps) return [];
  return result.nextHandicaps.map((handicap, seat) => ({
    label: `${result.seats[seat]?.name ?? `seat ${seat + 1}`} next`,
    value: `level ${handicap.level}, ${handicap.speed}`,
  }));
}

/** After a game: who won it (or "draw"), the games so far, the next levels when they moved; next game. */
export function gameResultPanel(result: VersusResult): Panel {
  return {
    id: 'gameResult',
    title: result.winner === null ? 'draw' : winTitle(result.seats, result.winner),
    stats: [gamesStat(result.wins), ...levelStats(result)],
    items: [{ id: 'nextGame', label: 'next game' }],
    cursor: 0,
  };
}

/** The match winner and the final games; rematch, change setup, title. */
export function matchOverPanel(result: VersusResult): Panel {
  const title = result.winner === null ? 'match over' : `${winTitle(result.seats, result.winner)} the match`;
  return {
    id: 'matchOver',
    title,
    stats: [gamesStat(result.wins)],
    items: [
      { id: 'rematch', label: 'rematch' },
      { id: 'setup', label: 'change setup' },
      { id: 'title', label: 'title' },
    ],
    cursor: 0,
  };
}
