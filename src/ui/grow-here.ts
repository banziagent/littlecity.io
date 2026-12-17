// "Empty island. Grow a town here?" (ben, 2026-12-17). The menu has no Grow a town row of its own any
// more: a town comes with a new island (New island's first half, ./menu.ts). For the player who made an
// empty island and later wants a town on it, a small closable note beside the menu button offers one for
// as long as the island is empty: nothing on it but its starting trees. Shaping the land does not count
// (onlyStartingTrees looks at blocks, floors and edges only), so the town grows on the land as shaped.
//
// Grow opens the menu on "What kind of town?" for this island. The note keeps out of the way of
// everything else that is up: a growing town, the first visit, the menu, the tutorial hand, flying,
// somebody else's town, What's new. Closed, it stays closed for this island (by its seed), and so does
// it after the first visit's "Empty island instead": that player has just said no to a town.

import { t } from '@/i18n';
import { el, iconButton } from './dom';

const KEY = 'lc:grow-here.closed';

export interface GrowHereHost {
  /** The island holds nothing but its starting trees. Asked when the town changes, not every frame. */
  empty(): boolean;
  /** The island's seed: a note closed stays closed for this island. */
  seed(): number;
  /** Something else is up (a growing town, the menu, the tutorial, flying, a visit...): the note waits. */
  busy(): boolean;
  /** Opens the menu on the town kinds for this island. */
  grow(): void;
}

export interface GrowHere {
  readonly el: HTMLElement;
  /** True while the note is on screen. */
  readonly showing: boolean;
  /** Call when the town changes (an edit, a new island). */
  townChanged(): void;
  /** Once a frame: shows or hides the note. */
  frame(): void;
  /** No note for this island (the first visit's "Empty island instead"). */
  close(): void;
}

function closedSeed(): string | null {
  try {
    return localStorage.getItem(KEY);
  } catch {
    return null;
  }
}

export function createGrowHere(host: GrowHereHost): GrowHere {
  let empty = host.empty();
  let closed = closedSeed();
  const close = (): void => {
    closed = String(host.seed());
    try {
      localStorage.setItem(KEY, closed);
    } catch {
      // No storage: closed until the page closes.
    }
    card.hidden = true;
  };
  const card = el('div', { class: 'lc-card lc-welcome lc-grow-here', attrs: { 'data-ui': 'grow-here-note', role: 'status', hidden: '' } }, [
    el('span', { class: 'lc-grow-here-said', text: t('Empty island. Grow a town here?') }),
    el('button', {
      class: 'lc-text-btn lc-primary',
      text: t('Grow a town'),
      attrs: { type: 'button', 'data-ui': 'grow-here-grow' },
      on: { click: () => host.grow() },
    }),
    iconButton('close', t('Close'), { class: 'lc-welcome-close', attrs: { 'data-ui': 'grow-here-close' }, on: { click: close } }),
  ]);
  return {
    el: card,
    get showing() {
      return !card.hidden;
    },
    townChanged() {
      empty = host.empty();
    },
    frame() {
      const show = empty && closed !== String(host.seed()) && !host.busy();
      if (card.hidden === show) card.hidden = !show;
    },
    close,
  };
}
