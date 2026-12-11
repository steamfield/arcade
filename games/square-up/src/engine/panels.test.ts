import { createCodeEntry, editCodeEntry } from '@arcade/online';
import { describe, expect, it } from 'vitest';
import type { RunResult } from '../logic/best.ts';
import { DIFFICULTY_IDS } from '../logic/difficulty.ts';
import { NEW_GAME, type Settings } from '../logic/save.ts';
import type { ClientView, LobbyPeer } from '../net/contracts.ts';
import { joinPanel, onlineMenuPanel, roomPanel } from './flow/online-panels.ts';
import {
  gameResultPanel,
  matchOverPanel,
  pickChange,
  type VersusResult,
  versusSetupPanel,
} from './flow/versus-panels.ts';
import type { VersusPicks } from './flow/versus-setup.ts';
import {
  activate,
  difficultyPanel,
  gameOverPanel,
  levelClearPanel,
  moveCursor,
  type Panel,
  pausePanel,
  settingsPanel,
  titlePanel,
  tutorialPanel,
} from './panels.ts';

const SETTINGS: Settings = NEW_GAME.settings;

const RESULT: RunResult = {
  difficulty: 'fly',
  level: 9,
  score: 12_400,
  triangles: 32,
  bestChain: 4,
  ticks: 368 * 60,
};

const CPU_PICKS: VersusPicks = { kind: 'cpu', levels: ['fly', 'chill'], skill: 3, evenItOut: true };
const YOU_AND_CPU = [
  { name: 'you', kind: 'human' as const },
  { name: 'cpu', kind: 'cpu' as const },
];
/** You won a game to go 2 - 1 up, with no level change. */
const WON_GAME: VersusResult = { seats: YOU_AND_CPU, wins: [2, 1], winner: 0, nextHandicaps: null };

const ids = (panel: Panel) => panel.items.map((item) => item.id);

describe('online panel contents', () => {
  const code = 'KQMR';
  const host: LobbyPeer = { id: 1, you: true, host: true, player: true, pick: 'chill', ready: false, ping: 19 };
  const rival: LobbyPeer = { id: 2, you: false, host: false, player: true, pick: 'fly', ready: false, ping: 42 };
  const options = [
    { id: 'pace', label: 'pace', value: 'classic' },
    { id: 'evenItOut', label: 'even it out', value: 'on' },
  ];
  const leave = { id: 'leave', label: 'leave' };

  function lobby(peers: LobbyPeer[], canStart = false): ClientView {
    return {
      status: 'lobby',
      reason: null,
      session: null,
      lobby: {
        you: peers.find((peer) => peer.you)?.id ?? 0,
        host: 1,
        peers,
        pace: 'classic',
        evenItOut: true,
        canStart,
      },
    };
  }

  it('explains the two ways to play online', () => {
    expect(onlineMenuPanel(null)).toEqual({
      id: 'online',
      title: 'versus online',
      message: 'play a friend on another device',
      stats: [],
      cursor: 0,
      steady: true,
      items: [
        { id: 'create', label: 'create room', hint: 'get a code to send a friend' },
        { id: 'join', label: 'join room', hint: "type a friend's code" },
        { id: 'back', label: 'back' },
      ],
    });
  });

  it.each([
    { name: 'empty', typed: '', cells: ['', '', '', ''], selected: 0, touch: false, cursor: -1 },
    { name: 'partial', typed: 'KM', cells: ['K', 'M', '', ''], selected: 2, touch: true, cursor: -1 },
    { name: 'full', typed: code, cells: [...code], selected: null, touch: false, cursor: 0 },
  ])('shows $name code entry with its instructions and focus', ({ typed, cells, selected, touch, cursor }) => {
    const entry = createCodeEntry();
    editCodeEntry(entry, { text: typed });
    expect(joinPanel(entry, touch, null, cursor)).toEqual({
      id: 'join',
      title: 'join room',
      stats: [],
      cursor,
      steady: true,
      codeTiles: { cells, selected },
      message: touch ? 'up and down pick a letter, left and right move' : 'type the 4-letter code your friend sent',
      items: [
        { id: 'join', label: 'join' },
        { id: 'back', label: 'back' },
      ],
    });
  });

  it.each([
    { canShare: false, label: 'copy invite link' },
    { canShare: true, label: 'share invite link' },
  ])('selects $label for the host alone', ({ canShare, label }) => {
    expect(roomPanel(lobby([host]), code, null, canShare)).toEqual({
      id: 'room',
      title: 'invite a friend',
      stats: [
        { label: 'you', value: 'chill' },
        { label: 'friend', value: 'not here yet' },
      ],
      cursor: 0,
      steady: true,
      codeTiles: { cells: [...code], selected: null },
      message: 'send the link, or they pick join room and type the code',
      items: [{ id: 'copy', label }, { id: 'level', label: 'your level', value: 'chill' }, ...options, leave],
    });
  });

  it.each([
    { ready: false, otherReady: false, reason: 'neither ready' },
    { ready: true, otherReady: false, reason: 'rival not ready' },
    { ready: false, otherReady: true, reason: "you're not ready" },
    { ready: true, otherReady: true, reason: null },
  ])('shows start for host ready=$ready, rival ready=$otherReady', ({ ready, otherReady, reason }) => {
    const panel = roomPanel(
      lobby(
        [
          { ...host, ready },
          { ...rival, ready: otherReady },
        ],
        reason === null,
      ),
      code,
      null,
    );
    expect(panel).toEqual({
      id: 'room',
      title: `room ${code}`,
      stats: [
        { label: `you, ${ready ? 'ready' : 'not ready'}, 19 ms`, value: 'chill' },
        { label: `rival, ${otherReady ? 'ready' : 'not ready'}, 42 ms`, value: 'fly' },
      ],
      cursor: 0,
      steady: true,
      items: [
        { id: 'ready', label: "i'm ready", value: ready ? 'yes' : 'no' },
        { id: 'level', label: 'your level', value: 'chill' },
        ...options,
        reason ? { id: 'start', label: 'start', value: reason } : { id: 'start', label: 'start' },
        leave,
      ],
    });
  });

  it.each([
    { ready: false, message: "host's pick: classic pace, even it out on" },
    { ready: true, message: "the host starts once you're both ready" },
  ])('shows the guest the next step when ready=$ready', ({ ready, message }) => {
    const panel = roomPanel(
      lobby([
        { ...host, you: false },
        { ...rival, you: true, ready },
      ]),
      code,
      null,
    );
    expect(panel).toEqual({
      id: 'room',
      title: `room ${code}`,
      stats: [
        { label: `you, ${ready ? 'ready' : 'not ready'}, 42 ms`, value: 'fly' },
        { label: 'rival, not ready, 19 ms', value: 'chill' },
      ],
      cursor: 0,
      steady: true,
      message,
      items: [
        { id: 'ready', label: "i'm ready", value: ready ? 'yes' : 'no' },
        { id: 'level', label: 'your level', value: 'fly' },
        leave,
      ],
    });
  });
});

/** Activates the settings row with this id in the given direction. */
function cycle(id: string, direction: -1 | 1, settings: Settings = SETTINGS) {
  const panel = settingsPanel(settings);
  const cursor = ids(panel).indexOf(id);
  return activate({ ...panel, cursor }, settings, direction);
}

describe('panel contents', () => {
  it('lists the items of every panel in order', () => {
    expect(ids(titlePanel(false))).toEqual(['solo', 'versusCpu', 'versusOnline', 'versusLocal', 'settings']);
    expect(ids(titlePanel(true))).toEqual(['solo', 'versusCpu', 'versusOnline', 'settings']);
    expect(ids(difficultyPanel(NEW_GAME))).toEqual([...DIFFICULTY_IDS]);
    expect(ids(settingsPanel(SETTINGS))).toEqual([
      'pace',
      'ghost',
      'track',
      'sound',
      'reducedMotion',
      'highContrast',
      'tutorial',
      'back',
    ]);
    expect(ids(pausePanel())).toEqual(['resume', 'retry', 'quit']);
    expect(ids(levelClearPanel(RESULT))).toEqual(['next']);
    expect(ids(gameOverPanel(RESULT, null, false))).toEqual(['retry', 'difficulty', 'title']);
  });

  it('shows the settings values in words', () => {
    const panel = settingsPanel({ ...SETTINGS, pace: 'modern', track: 'off', ghost: false, sound: true });
    const values = Object.fromEntries(panel.items.map((item) => [item.id, item.value]));
    expect(values).toMatchObject({
      pace: 'modern',
      ghost: 'off',
      track: 'off',
      sound: 'on',
      reducedMotion: 'off',
      highContrast: 'off',
    });
    expect(settingsPanel(SETTINGS).items.find((item) => item.id === 'track')?.value).toBe('track a');
  });

  it('shows each difficulty with its level and speed, a best only where one is saved, and the cursor on the saved pick', () => {
    const save = {
      settings: { ...SETTINGS, difficulty: 'fly' as const },
      solo: { best: { chill: { score: 4200, level: 3 }, fly: { score: 12_450, level: 9 } } },
    };
    const panel = difficultyPanel(save);
    expect(panel.items.map((item) => [item.id, item.value, item.hint])).toEqual([
      ['chill', 'level 1, low', 'best 4,200'],
      ['fresh', 'level 4, low', undefined],
      ['fly', 'level 7, medium', 'best 12,450'],
      ['rad', 'level 10, medium', undefined],
      ['wicked', 'level 14, high', undefined],
      ['gnarly', 'level 18, high', undefined],
    ]);
    expect(panel.cursor).toBe(2);
  });

  it('shows the run on the level-clear panel', () => {
    const panel = levelClearPanel({ ...RESULT, level: 7, ticks: 161 * 60 });
    expect(panel.title).toBe('level 7 clear');
    expect(panel.stats).toEqual([
      { label: 'triangles', value: '32' },
      { label: 'best chain', value: 'x4' },
      { label: 'time', value: '2:41' },
    ]);
  });

  it('says "new best" on game over only when isBest', () => {
    expect(gameOverPanel(RESULT, { score: 12_400, level: 9 }, true).note).toBe('new best');
    expect(gameOverPanel(RESULT, { score: 20_000, level: 9 }, false).note).toBeUndefined();
  });

  it('shows the score, level, chain and time on game over, plus the saved best when the run did not beat it', () => {
    expect(gameOverPanel(RESULT, { score: 12_400, level: 9 }, true).stats).toEqual([
      { label: 'score', value: '12,400' },
      { label: 'level', value: '9' },
      { label: 'best chain', value: 'x4' },
      { label: 'time', value: '6:08' },
    ]);
    expect(gameOverPanel(RESULT, { score: 20_000, level: 9 }, false).stats).toContainEqual({
      label: 'best',
      value: '20,000',
    });
  });

  it('uses the tutorial prompt as the title with a skip item', () => {
    const panel = tutorialPanel({ id: 'move', prompt: 'move with the arrows' });
    expect(panel.id).toBe('tutorial');
    expect(panel.title).toBe('move with the arrows');
    expect(ids(panel)).toEqual(['skip']);
  });
});

describe('moveCursor', () => {
  it('wraps in both directions and leaves the input alone', () => {
    const panel = pausePanel();
    expect(moveCursor(panel, -1).cursor).toBe(2);
    expect(moveCursor({ ...panel, cursor: 2 }, 1).cursor).toBe(0);
    expect(moveCursor(panel, 1).cursor).toBe(1);
    expect(panel.cursor).toBe(0);
  });
});

describe('activate', () => {
  const confirmOn = (panel: Panel, id: string) => activate({ ...panel, cursor: ids(panel).indexOf(id) }, SETTINGS, 0);

  it('maps each title item to its action', () => {
    const title = titlePanel(false);
    expect(confirmOn(title, 'solo')).toEqual({ type: 'open', panel: 'difficulty' });
    expect(confirmOn(title, 'versusCpu')).toEqual({ type: 'versus', kind: 'cpu' });
    expect(confirmOn(title, 'versusLocal')).toEqual({ type: 'versus', kind: 'local' });
    expect(confirmOn(title, 'versusOnline')).toEqual({ type: 'online' });
    expect(confirmOn(title, 'settings')).toEqual({ type: 'open', panel: 'settings' });
  });

  it('maps the versus buttons', () => {
    const setup = versusSetupPanel(CPU_PICKS);
    expect(confirmOn(setup, 'start')).toEqual({ type: 'startVersus' });
    expect(confirmOn(setup, 'back')).toEqual({ type: 'open', panel: 'title' });
    expect(confirmOn(gameResultPanel(WON_GAME), 'nextGame')).toEqual({ type: 'nextGame' });
    const over = matchOverPanel(WON_GAME);
    expect(confirmOn(over, 'rematch')).toEqual({ type: 'rematch' });
    expect(confirmOn(over, 'setup')).toEqual({ type: 'changeSetup' });
    expect(confirmOn(over, 'title')).toEqual({ type: 'open', panel: 'title' });
  });

  it('plays the confirmed difficulty', () => {
    for (const id of DIFFICULTY_IDS) {
      expect(confirmOn(difficultyPanel(NEW_GAME), id)).toEqual({ type: 'play', difficulty: id });
    }
  });

  it('maps the overlay items to their actions', () => {
    expect(confirmOn(pausePanel(), 'resume')).toEqual({ type: 'resume' });
    expect(confirmOn(pausePanel(), 'retry')).toEqual({ type: 'retry' });
    expect(confirmOn(pausePanel(), 'quit')).toEqual({ type: 'quit' });
    expect(confirmOn(levelClearPanel(RESULT), 'next')).toEqual({ type: 'next' });
    const over = gameOverPanel(RESULT, null, false);
    expect(confirmOn(over, 'retry')).toEqual({ type: 'retry' });
    expect(confirmOn(over, 'difficulty')).toEqual({ type: 'open', panel: 'difficulty' });
    expect(confirmOn(over, 'title')).toEqual({ type: 'open', panel: 'title' });
  });

  it('maps tutorial and settings-screen buttons', () => {
    const settings = settingsPanel(SETTINGS);
    expect(confirmOn(settings, 'tutorial')).toEqual({ type: 'tutorial' });
    expect(confirmOn(settings, 'back')).toEqual({ type: 'open', panel: 'title' });
    expect(confirmOn(tutorialPanel({ id: 'move', prompt: 'x' }), 'skip')).toEqual({ type: 'skipTutorial' });
  });

  it('cycles pace both ways', () => {
    expect(cycle('pace', 1)).toEqual({ type: 'settings', settings: { ...SETTINGS, pace: 'modern' } });
    expect(cycle('pace', -1)).toEqual({ type: 'settings', settings: { ...SETTINGS, pace: 'modern' } });
  });

  it('cycles music a, b, off and back', () => {
    const track = (value: Settings['track'], direction: -1 | 1) =>
      cycle('track', direction, { ...SETTINGS, track: value });
    expect(track('a', 1)).toEqual({ type: 'settings', settings: { ...SETTINGS, track: 'b' } });
    expect(track('b', 1)).toEqual({ type: 'settings', settings: { ...SETTINGS, track: 'off' } });
    expect(track('off', 1)).toEqual({ type: 'settings', settings: { ...SETTINGS, track: 'a' } });
    expect(track('a', -1)).toEqual({ type: 'settings', settings: { ...SETTINGS, track: 'off' } });
  });

  it('flips each toggle and changes nothing else', () => {
    for (const key of ['ghost', 'sound', 'reducedMotion', 'highContrast'] as const) {
      expect(cycle(key, 1)).toEqual({ type: 'settings', settings: { ...SETTINGS, [key]: !SETTINGS[key] } });
      expect(cycle(key, -1)).toEqual({ type: 'settings', settings: { ...SETTINGS, [key]: !SETTINGS[key] } });
    }
  });

  it('confirm on a settings value advances it', () => {
    const panel = settingsPanel(SETTINGS);
    expect(activate(panel, SETTINGS, 0)).toEqual({ type: 'settings', settings: { ...SETTINGS, pace: 'modern' } });
  });

  it('ignores left and right on rows without a value', () => {
    expect(activate(pausePanel(), SETTINGS, 1)).toEqual({ type: 'none' });
    expect(cycle('back', 1)).toEqual({ type: 'none' });
    expect(activate(difficultyPanel(NEW_GAME), SETTINGS, -1)).toEqual({ type: 'none' });
  });

  it('does not mutate the settings it is given', () => {
    const settings = structuredClone(SETTINGS);
    cycle('pace', 1, settings);
    expect(settings).toEqual(SETTINGS);
  });
});

describe('the versus panels', () => {
  const rows = (panel: Panel) => panel.items.map((item) => [item.id, item.label, item.value]);

  it('sets up versus cpu with your level, cpu skill and even it out', () => {
    const panel = versusSetupPanel(CPU_PICKS);
    expect(panel.title).toBe('versus cpu');
    expect(rows(panel)).toEqual([
      ['level', 'your level', 'fly'],
      ['skill', 'cpu skill', '3'],
      ['evenItOut', 'even it out', 'on'],
      ['start', 'start', undefined],
      ['back', 'back', undefined],
    ]);
  });

  it('sets up local versus with a level for each player in place of the cpu rows', () => {
    const panel = versusSetupPanel({ ...CPU_PICKS, kind: 'local', evenItOut: false });
    expect(panel.title).toBe('versus');
    expect(rows(panel)).toEqual([
      ['level', 'player 1', 'fly'],
      ['level2', 'player 2', 'chill'],
      ['evenItOut', 'even it out', 'off'],
      ['start', 'start', undefined],
      ['back', 'back', undefined],
    ]);
  });

  it('cycles the cpu skill from 1 to 5 and wraps both ways', () => {
    const skills = (start: number, direction: -1 | 1) => {
      let picks: VersusPicks | null = { ...CPU_PICKS, skill: start };
      const seen: number[] = [];
      for (let step = 0; step < 5 && picks; step++) {
        picks = pickChange({ ...versusSetupPanel(picks), cursor: 1 }, picks, direction);
        seen.push(picks?.skill ?? -1);
      }
      return seen;
    };
    expect(skills(1, 1)).toEqual([2, 3, 4, 5, 1]);
    expect(skills(1, -1)).toEqual([5, 4, 3, 2, 1]);
  });

  it('cycles levels through the six names and flips even it out, leaving start and back alone', () => {
    const panel = versusSetupPanel(CPU_PICKS);
    const at = (id: string) => ({ ...panel, cursor: ids(panel).indexOf(id) });
    expect(pickChange(at('level'), CPU_PICKS, 1)?.levels).toEqual(['rad', 'chill']);
    expect(pickChange(at('level'), { ...CPU_PICKS, levels: ['gnarly', 'chill'] }, 0)?.levels).toEqual([
      'chill',
      'chill',
    ]);
    expect(pickChange(at('evenItOut'), CPU_PICKS, -1)?.evenItOut).toBe(false);
    expect(pickChange(at('start'), CPU_PICKS, 1)).toBeNull();
    expect(pickChange(at('back'), CPU_PICKS, 0)).toBeNull();
  });

  it('names the game winner by seat name, and says draw when nobody won', () => {
    expect(gameResultPanel(WON_GAME)).toEqual({
      id: 'gameResult',
      title: 'you win',
      stats: [{ label: 'games', value: '2 - 1' }],
      items: [{ id: 'nextGame', label: 'next game' }],
      cursor: 0,
    });
    expect(gameResultPanel({ ...WON_GAME, winner: 1 }).title).toBe('cpu wins');
    const players = [
      { name: 'player 1', kind: 'human' as const },
      { name: 'player 2', kind: 'human' as const },
    ];
    expect(gameResultPanel({ ...WON_GAME, seats: players, winner: 1 }).title).toBe('player 2 wins');
    expect(gameResultPanel({ ...WON_GAME, wins: [1, 1], winner: null })).toMatchObject({
      title: 'draw',
      stats: [{ label: 'games', value: '1 - 1' }],
    });
  });

  it("shows each seat's level for the next game when even it out moved one", () => {
    const moved: VersusResult = {
      ...WON_GAME,
      nextHandicaps: [
        { level: 10, speed: 'medium' },
        { level: 7, speed: 'medium' },
      ],
    };
    expect(gameResultPanel(moved).stats).toEqual([
      { label: 'games', value: '2 - 1' },
      { label: 'you next', value: 'level 10, medium' },
      { label: 'cpu next', value: 'level 7, medium' },
    ]);
  });

  it('ends the match with the winner, the games, then rematch, change setup and title', () => {
    const over = matchOverPanel({ ...WON_GAME, wins: [3, 1] });
    expect(over).toMatchObject({
      id: 'matchOver',
      title: 'you win the match',
      stats: [{ label: 'games', value: '3 - 1' }],
    });
    expect(rows(over)).toEqual([
      ['rematch', 'rematch', undefined],
      ['setup', 'change setup', undefined],
      ['title', 'title', undefined],
    ]);
  });
});
