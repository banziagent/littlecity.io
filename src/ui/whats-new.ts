// "What's new in Little City 1.1" (for the loyal players): a card shown once to a returning player (a saved
// town, or an earlier visit written in storage) on their first visit after the update, never to a first-time
// player (they get the welcome, ./welcome.ts). The welcome card's size and place: a title, a short list (a
// small picture rendered from the game, a title, one line and "Try it" for each), and "Got it". The menu's
// "What's new" opens it again. Owner: Interface.
//
// The list is data (WHATS_NEW below): an item shows once its `ready` flag is on, so a feature still being
// built has its slot here already and is switched on in the change that brings it.

import { t } from '@/i18n';
import { el, iconButton } from './dom';

/** The update this card is about; a browser that has seen it keeps this in WHATS_NEW_KEY. */
export const WHATS_NEW_VERSION = '1.1';
export const WHATS_NEW_KEY = 'lc:whatsnew';

/**
 * Written only by a browser that has played before (any one of them makes a returning player): the first
 * visit's welcome (welcome.ts), the saved town and the town library (src/world/save.ts SAVE_KEY,
 * src/app/towns.ts, src/app/library.ts), the tutorial (tutorial.ts), the forum identity (forum-button.ts),
 * the red dots (dots.ts).
 */
export const RETURNING_KEYS = ['lc:welcomed', 'little-city.town.v1', 'little-city.town.id', 'little-city.towns.v1', 'lc:tutorial', 'lc:forum', 'lc:dots'] as const;

/** What an item's "Try it" does. */
export type WhatsNewTry = { kind: 'fly' } | { kind: 'almanac'; entry: string };

export interface WhatsNewItem {
  id: string;
  /** On the card only once its feature is in the game: switched on in the change that brings it. */
  ready: boolean;
  /** Only where there is Global Village (a build with a forum address, not a scenario). */
  needsForum?: boolean;
  title(): string;
  line?(): string;
  /** public/whatsnew/<picture>.webp: 240 × 150, shown 120 × 75 (a still rendered from the game). */
  picture?: string;
  try?: WhatsNewTry;
}

export const WHATS_NEW: readonly WhatsNewItem[] = [
  {
    id: 'fly-post',
    ready: true,
    needsForum: true,
    title: () => t('Post from the sky'),
    line: () => t('Fly over your town and post the view to Global Village.'),
    picture: 'fly-post',
    try: { kind: 'fly' },
  },
  // ── SLOT: agent "pieces" (feat/v11-pieces). When the three are on the tray: ready: true, a line
  //    (t(), all 9 languages), picture: 'new-pieces' (public/whatsnew/new-pieces.webp, 240 × 150) and
  //    try: { kind: 'almanac', entry: 'monument' }.
  {
    id: 'new-pieces',
    ready: false,
    title: () => t('New buildings: the Monument, the Flag, the Cannon'),
  },
  // ── SLOT: the quarry, sawpit and barracks in the Almanac. When they are: ready: true, a line, a
  //    picture and try: { kind: 'almanac', entry: '<the first one’s id>' }.
  {
    id: 'new-almanac',
    ready: false,
    title: () => t('New in the Almanac: quarry, sawpit, barracks'),
  },
];

/** The items on the card here. */
export function shownItems(items: readonly WhatsNewItem[], here: { forum: boolean }): WhatsNewItem[] {
  return items.filter((i) => i.ready && (!i.needsForum || here.forum));
}

/**
 * On opening the game: show the card, remember it as seen without showing it (a first-time player: they
 * get the welcome, and never this card), or nothing (seen already; or storage cannot be read).
 */
export function whatsNewDue(storage: Pick<Storage, 'getItem'> | null, version = WHATS_NEW_VERSION): 'show' | 'mark' | 'none' {
  try {
    if (!storage) return 'none';
    if (storage.getItem(WHATS_NEW_KEY) === version) return 'none';
    return RETURNING_KEYS.some((k) => storage.getItem(k) !== null) ? 'show' : 'mark';
  } catch {
    return 'none';
  }
}

export function rememberWhatsNew(storage: Pick<Storage, 'setItem'> | null, version = WHATS_NEW_VERSION): void {
  try {
    storage?.setItem(WHATS_NEW_KEY, version);
  } catch {
    // Not remembered: it may show once more next visit.
  }
}

/** The card: its items, "Try it" on each that has one, "Got it" and the corner's close to put it away. */
export function whatsNewCard(items: readonly WhatsNewItem[], actions: { tryIt(item: WhatsNewItem): void; close(): void }): HTMLElement {
  const base = (import.meta.env?.BASE_URL as string | undefined) ?? '/';
  const rows = items.map((item) => {
    // The picture on the left; to its right the title, the line, and Try it under them.
    const words = el('div', { class: 'lc-whatsnew-words' }, [
      el('b', { class: 'lc-whatsnew-title', text: item.title() }),
      ...(item.line ? [el('p', { class: 'lc-whatsnew-line', text: item.line() })] : []),
    ]);
    if (item.try) {
      words.append(
        el('button', {
          class: 'lc-text-btn lc-whatsnew-try',
          text: t('Try it'),
          attrs: { type: 'button', 'data-ui': `whats-new-try-${item.id}` },
          on: { click: () => actions.tryIt(item) },
        }),
      );
    }
    return el('li', { class: 'lc-whatsnew-item', attrs: { 'data-whatsnew': item.id } }, [
      item.picture
        ? el('img', { class: 'lc-whatsnew-pic', attrs: { src: `${base}whatsnew/${item.picture}.webp`, alt: '', width: '120', height: '75', draggable: 'false' } })
        : el('span', { class: 'lc-whatsnew-pic' }),
      words,
    ]);
  });
  const title = t('What’s new in Little City 1.1');
  return el('div', { class: 'lc-card lc-welcome lc-whatsnew', attrs: { role: 'dialog', 'aria-label': title, 'data-ui': 'whats-new' } }, [
    iconButton('close', t('Close'), { class: 'lc-welcome-close', attrs: { 'data-ui': 'whats-new-close' }, on: { click: () => actions.close() } }),
    el('strong', { text: title }),
    el('ul', { class: 'lc-whatsnew-items' }, rows),
    el('div', { class: 'lc-whatsnew-actions' }, [
      el('button', { class: 'lc-text-btn lc-primary', text: t('Got it'), attrs: { type: 'button', 'data-ui': 'whats-new-ok' }, on: { click: () => actions.close() } }),
    ]),
  ]);
}
