/**
 * Where an item or the back key leads from each panel. `panels.ts` says what an item asks for;
 * this decides what the flow does with it given where the player is, such as Solo going to the
 * tutorial until it has been seen. The runtime carries the route out.
 */
import type { DifficultyId } from '../../logic/difficulty.ts';
import type { Settings } from '../../logic/save.ts';
import type { PanelAction, PanelId } from '../panels.ts';
import type { VersusKind, VersusPicks } from './versus-setup.ts';

/** A menu panel, shown on the menu scene. */
export type MenuPanelId = 'title' | 'difficulty' | 'settings';

/** What the flow does next. */
export type Route =
  | { to: 'menu'; panel: MenuPanelId }
  | { to: 'tutorial' }
  | { to: 'skipTutorial' }
  | { to: 'play'; difficulty: DifficultyId }
  | { to: 'retry' }
  | { to: 'next' }
  | { to: 'resume' }
  | { to: 'settings'; settings: Settings }
  | { to: 'versusSetup'; kind: VersusKind }
  | { to: 'picks'; picks: VersusPicks }
  | { to: 'startVersus' }
  | { to: 'nextGame' }
  | { to: 'rematch' }
  | { to: 'changeSetup' }
  | { to: 'online' }
  | { to: 'none' };

/**
 * The route for `action`, activated on panel `from`. Anything confirmed on the tutorial strip
 * skips it, whatever its one item reports, and Solo opens the tutorial while it is unseen.
 */
export function routeAction(action: PanelAction, from: PanelId, settings: Settings): Route {
  if (from === 'tutorial') return { to: 'skipTutorial' };
  switch (action.type) {
    case 'open':
      if (action.panel === 'difficulty' && from === 'title' && !settings.tutorialSeen) return { to: 'tutorial' };
      return { to: 'menu', panel: action.panel };
    case 'play':
      return { to: 'play', difficulty: action.difficulty };
    case 'tutorial':
      return { to: 'tutorial' };
    case 'settings':
      return { to: 'settings', settings: action.settings };
    case 'resume':
      return { to: 'resume' };
    case 'next':
      return { to: 'next' };
    case 'retry':
      return { to: 'retry' };
    case 'quit':
      return { to: 'menu', panel: 'title' };
    case 'versus':
      return { to: 'versusSetup', kind: action.kind };
    case 'startVersus':
    case 'nextGame':
    case 'rematch':
    case 'changeSetup':
    case 'online':
      return { to: action.type };
    case 'none':
      return { to: 'none' };
  }
}

/** Where Pause or Escape leads from panel `from`. Results panels ignore it. */
export function backRoute(from: PanelId): Route {
  switch (from) {
    case 'difficulty':
    case 'settings':
    case 'versusSetup':
      return { to: 'menu', panel: 'title' };
    case 'pause':
      return { to: 'resume' };
    case 'tutorial':
      return { to: 'skipTutorial' };
    default:
      return { to: 'none' };
  }
}
