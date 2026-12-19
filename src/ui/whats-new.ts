// "What's new in Little City" (1.1 for the loyal players; 1.2, data centers): a card shown once to every player on their first
// visit after the update; a first-time player sees it after their welcome (./welcome.ts) has gone. The welcome card's size and place: a title, a short list (a
// small picture rendered from the game, a title, one line and "Try it" for each), and "Got it". The menu's
// "What's new" opens it again. Owner: Interface.
//
// The list is data (WHATS_NEW below): an item shows once its `ready` flag is on, so a feature still being
// built has its slot here already and is switched on in the change that brings it.

import { t } from '@/i18n';
import { el, iconButton } from './dom';

/** The update this card is about; a browser that has seen it keeps this in WHATS_NEW_KEY. */
export const WHATS_NEW_VERSION = '1.2';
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
  /**
   * public/whatsnew/<picture>.webp, a still rendered from the game: 240 × 150, shown 120 × 75 beside its words
   * on a card of several; on a card of one, 640 × 400, shown across the card's width.
   */
  picture?: string;
  try?: WhatsNewTry;
}

export const WHATS_NEW: readonly WhatsNewItem[] = [
  // ── 1.2: data centers (Derek: one item, one paragraph, one Try it) ──
  {
    id: 'data-center',
    ready: true,
    title: () => t('Introducing data centers'),
    line: () => t('Stack marble of one colour exactly six blocks high on nine or more squares that join, in any shape. Townspeople will come to protest, and sometimes its robot fights back.'),
    picture: 'data-centers',
    try: { kind: 'almanac', entry: 'data-center' },
  },
];

/** The items on the card here. */
export function shownItems(items: readonly WhatsNewItem[], here: { forum: boolean }): WhatsNewItem[] {
  return items.filter((i) => i.ready && (!i.needsForum || here.forum));
}

/**
 * On opening the game: show the card to every player who has not seen this version yet, first-time players
 * too (Derek, 2026-12-15: "it should show to all players, not just returners"; a first-time player sees it
 * once their welcome has gone), or nothing (seen already; or storage cannot be read). 'mark' (remember it
 * without showing) is kept for callers but no longer returned.
 */
export function whatsNewDue(storage: Pick<Storage, 'getItem'> | null, version = WHATS_NEW_VERSION): 'show' | 'mark' | 'none' {
  try {
    if (!storage) return 'none';
    return storage.getItem(WHATS_NEW_KEY) === version ? 'none' : 'show';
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

/**
 * The card: its items, "Try it" on each that has one, "Got it" and the corner's close to put it away. One item
 * (1.2) is laid out as one piece: the picture across the card, the title and its paragraph under it, and at the
 * foot "Try it" bottom left and "Got it" bottom right, the same size.
 */
export function whatsNewCard(items: readonly WhatsNewItem[], actions: { tryIt(item: WhatsNewItem): void; close(): void }): HTMLElement {
  const base = (import.meta.env?.BASE_URL as string | undefined) ?? '/';
  const title = t('What’s new in Little City 1.2');
  const ok = el('button', { class: 'lc-text-btn lc-primary', text: t('Got it'), attrs: { type: 'button', 'data-ui': 'whats-new-ok' }, on: { click: () => actions.close() } });
  const closer = iconButton('close', t('Close'), { class: 'lc-welcome-close', attrs: { 'data-ui': 'whats-new-close' }, on: { click: () => actions.close() } });
  if (items.length === 1) {
    const item = items[0]!;
    return el('div', { class: 'lc-card lc-welcome lc-whatsnew lc-whatsnew-one', attrs: { role: 'dialog', 'aria-label': title, 'data-ui': 'whats-new', 'data-whatsnew': item.id } }, [
      closer,
      el('strong', { text: title }),
      ...(item.picture ? [el('img', { class: 'lc-whatsnew-hero', attrs: { src: `${base}whatsnew/${item.picture}.webp`, alt: '', width: '320', height: '200', draggable: 'false' } })] : []),
      el('b', { class: 'lc-whatsnew-title', text: item.title() }),
      ...(item.line ? [el('p', { class: 'lc-whatsnew-line', text: item.line() })] : []),
      el('div', { class: 'lc-whatsnew-actions' }, [
        ...(item.try
          ? [el('button', { class: 'lc-text-btn lc-whatsnew-try', text: t('Try it'), attrs: { type: 'button', 'data-ui': `whats-new-try-${item.id}` }, on: { click: () => actions.tryIt(item) } })]
          : []),
        ok,
      ]),
    ]);
  }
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
  return el('div', { class: 'lc-card lc-welcome lc-whatsnew', attrs: { role: 'dialog', 'aria-label': title, 'data-ui': 'whats-new' } }, [
    closer,
    el('strong', { text: title }),
    el('ul', { class: 'lc-whatsnew-items' }, rows),
    el('div', { class: 'lc-whatsnew-actions' }, [ok]),
  ]);
}
