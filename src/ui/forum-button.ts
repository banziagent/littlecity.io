// Global Village's button (docs/superpowers/specs/2026-11-27-town-forum-design.md): the pill at the top
// centre that opens the forum, the heart and number of new likes and comments on the player's posts, and
// the forum's few lines in the Almanac, and "while you were away" (who visited, liked, copied and said something
// on the player's posts since they were last told; Derek, 2026-12-02). Owner: Interface.
//
// This is the only forum code in the start bundle. The forum itself (src/forum/) is fetched with a dynamic
// import() the first time the button is pressed, a post is asked for (?post=<id>) or My towns' Post is
// pressed. The requests made without the player asking are GET /v1/me/news and GET /v1/me/away, once a visit,
// after the town is on screen, and only when lc:forum says the player has posted something (then POST
// /v1/me/seen once the away card is shown). Nothing here touches a town.
//
// VITE_FORUM_URL (.env.production, like the PostHog key) is the server's address; empty means no forum at
// all: no button, no request, nothing. (In development, ?forum=<address> too: see devForum.)

import { num, t } from '@/i18n';
import { el } from './dom';
import { icon } from './icons';
import './forum-button.css';

/**
 * In development only (npm run dev, the browser tests; never in a build): ?forum=<address> points this page at a
 * forum server, so tests/e2e/forum.e2e.test.ts can start one on a free port while every other test has no forum.
 */
function devForum(): string {
  if (!import.meta.env.DEV) return '';
  try {
    return new URLSearchParams(location.search).get('forum') ?? '';
  } catch {
    return '';
  }
}

/** The forum server's address, without a trailing slash; '' when there is no forum in this build. */
export const FORUM_URL = (((import.meta.env.VITE_FORUM_URL as string | undefined) ?? '').trim() || (devForum() === 'preview' ? '' : devForum())).trim().replace(/\/+$/, '');

/**
 * The dev preview (yaoderek.github.io/littlecity-dev, tools/publish-dev.sh: built under /littlecity-dev/ with no
 * forum address; or any build with VITE_DEV_PREVIEW=1; or ?forum=preview in development): there is no Global
 * Village, but posting from fly mode can be tried. The Post dialog opens with the fly picture as it would, its
 * button says "Post (preview: not sent)" and nothing is sent; Global Village says it cannot be reached.
 */
export const PREVIEW_POST =
  !FORUM_URL && (/\/littlecity-dev\//.test((import.meta.env.BASE_URL as string | undefined) ?? '') || (import.meta.env.VITE_DEV_PREVIEW as string | undefined) === '1' || devForum() === 'preview');

/** Who the player is on the forum (design, "Who a player is"): its own localStorage key, never part of a town. */
export const FORUM_KEY = 'lc:forum';
/** A forum request with no answer by then has failed: the game carries on. */
export const FORUM_TIMEOUT_MS = 10_000;

export interface ForumIdentity {
  id: string;
  secret: string;
  /** The name the player chose (asked the first time they post or comment). */
  name?: string;
  /** They have posted a town (the button asks for news only then). */
  posted?: boolean;
}

/** The identity kept in lc:forum, or null for none (or one that cannot be read). */
export function readIdentity(storage: Pick<Storage, 'getItem'> | null): ForumIdentity | null {
  try {
    const v = JSON.parse(storage?.getItem(FORUM_KEY) ?? 'null') as Partial<ForumIdentity> | null;
    if (!v || typeof v.id !== 'string' || typeof v.secret !== 'string' || !v.id || !v.secret) return null;
    return { id: v.id, secret: v.secret, ...(typeof v.name === 'string' && v.name ? { name: v.name } : {}), ...(v.posted === true ? { posted: true } : {}) };
  } catch {
    return null;
  }
}

export type ForumTab = 'top' | 'new' | 'mine';

/** A post's town, as the forum hands it to the game. */
export interface PostTown {
  id: string;
  /** The poster's name. */
  name: string;
  code: string;
}

/** What the game does for the forum (src/app/main.ts). */
export interface ForumAppHost {
  /** The town on screen, for posting: its town code, whether anything is built in it, the post it was copied from, and whether it is someone's town being visited. */
  town(): { code: string; worth: boolean; from: string | null; visiting: boolean };
  /**
   * A picture of what the player sees now: 640 × 400, a JPEG data URL, and a small one of the same frame
   * (320 × 200, for the feed's cards; null if it could not be made); null if the canvas cannot give one.
   */
  picture(): { full: string; thumb: string | null } | null;
  /**
   * Opens a post's town to look at (visiting mode, the banner with Make a copy and Back to my town; the first
   * thing the player changes there makes the copy for them); a reason
   * if it cannot be opened. `then.back` reopens the forum on the post after Back to my town; `then.copied`
   * counts a copy made from the banner or by building.
   */
  visit(post: PostTown, then: { back(): void; copied(): void }): string | null;
  /** Fly mode is on (the picture is the fly eye's; posting says so, and a post from it goes back to flying). */
  flying?(): boolean;
}

/** Everything the forum module is given. */
export interface ForumDeps {
  base: string;
  app: ForumAppHost;
  storage: Storage | null;
  /** A short message at the top (the game's toast). */
  say(text: string): void;
  /** The number on the button: cleared when the forum is opened. */
  setBadge(n: number): void;
  /** The forum is open or closed (the interface hides what would sit over it). */
  changed?(open: boolean): void;
  /** The copy-by-hand box for a link (the game's feedback.linkBox). */
  linkBox?(text: string, link: string): void;
  /** Retake's free seconds began (true) or ended (false), the picture about to be taken again (fly mode flies, then stops). */
  retaking?(on: boolean): void;
  /** The dev preview (PREVIEW_POST): the Post dialog sends nothing. */
  preview?: boolean;
}

/** What the forum module (src/forum/sheet.ts) gives back. */
export interface ForumController {
  readonly el: HTMLElement;
  readonly isOpen: boolean;
  open(tab?: ForumTab): void;
  openPost(id: string): void;
  /** ?post=<id>: fetch the post and visit it straight away. */
  visitLink(id: string): void;
  /** The Post my town dialog for the town on screen; false if it could not open (a town being visited: it says why). */
  publish(): boolean;
  /** Closes what is open: a dialog, then a post, then the forum. True if anything was open. */
  back(): boolean;
  close(): void;
}

export interface ForumButtonOptions {
  base: string;
  app: ForumAppHost;
  storage: Storage | null;
  say(text: string): void;
  /** The copy-by-hand box for a link (the game's feedback.linkBox). */
  linkBox?(text: string, link: string): void;
  /** Where the sheet goes when it is first made. */
  parent: HTMLElement;
  /** For tests: fetch. */
  fetch?: typeof fetch;
  changed?(open: boolean): void;
  /** Retake's free seconds began or ended (see ForumDeps). */
  retaking?(on: boolean): void;
  /** The dev preview (PREVIEW_POST): no button on the ground, no requests; the forum cannot be reached; the Post dialog sends nothing. */
  preview?: boolean;
  /** Puts "while you were away" on screen (where the banners go); without it the card is never shown. */
  showAway?(card: HTMLElement, news: AwayNews): void;
}

/** What happened on the player's posts since they were last told (GET /v1/me/away). */
export interface AwayNews {
  visits: number;
  likes: number;
  copies: number;
  comments: number;
}

/** Reads the server's answer; null if it is not one, or if nothing happened. */
export function readAway(raw: unknown): AwayNews | null {
  if (!raw || typeof raw !== 'object') return null;
  const r = raw as Record<string, unknown>;
  const n = (v: unknown): number => (typeof v === 'number' && Number.isFinite(v) && v > 0 ? Math.floor(v) : 0);
  const news = { visits: n(r.visits), likes: n(r.likes), copies: n(r.copies), comments: n(r.comments) };
  return news.visits + news.likes + news.copies + news.comments > 0 ? news : null;
}

/**
 * "While you were away": a card with a line for each thing that happened (none for a zero), See my posts (the
 * forum on Mine) and Nice! to put it away.
 */
export function awayCard(news: AwayNews, actions: { see(): void }): HTMLElement {
  // The number stands out: the line is split round it (as the language wrote it, digit grouping and all).
  const row = (iconId: string, text: string, kind: string, n: number): HTMLElement => {
    const shown = num(n);
    const at = text.indexOf(shown);
    const words = at < 0 ? [el('span', { text })] : [el('span', { text: text.slice(0, at) }), el('b', { class: 'lc-away-n', text: shown }), el('span', { text: text.slice(at + shown.length) })];
    return el('li', { class: 'lc-away-row', attrs: { 'data-away': kind } }, [el('span', { class: 'lc-away-icon', html: icon(iconId) }), el('span', { class: 'lc-away-text' }, words)]);
  };
  const rows: HTMLElement[] = [];
  if (news.visits) rows.push(row('people', t({ one: '{n} person visited your town', other: '{n} people visited your town' }, { n: news.visits }), 'visits', news.visits));
  if (news.likes) rows.push(row('heart', t({ one: '{n} like', other: '{n} likes' }, { n: news.likes }), 'likes', news.likes));
  if (news.copies) rows.push(row('towns', t({ one: '{n} copy made of your town', other: '{n} copies made of your town' }, { n: news.copies }), 'copies', news.copies));
  if (news.comments) rows.push(row('talk', t({ one: '{n} comment', other: '{n} comments' }, { n: news.comments }), 'comments', news.comments));
  const card = el('div', { class: 'lc-card lc-away', attrs: { role: 'status', 'data-ui': 'away' } }, [
    el('h3', { class: 'lc-away-title', text: t('While you were away') }),
    el('ul', { class: 'lc-away-rows' }, rows),
  ]);
  const button = (label: string, primary: boolean, run: () => void): HTMLButtonElement =>
    el('button', {
      class: `lc-text-btn${primary ? ' lc-primary' : ''}`,
      text: label,
      attrs: { type: 'button' },
      on: {
        click: () => {
          card.remove();
          run();
        },
      },
    });
  card.append(el('div', { class: 'lc-away-actions' }, [button(t('See my posts'), true, actions.see), button(t('Nice!'), false, () => undefined)]));
  return card;
}

export interface ForumButton {
  /** The card at the top centre holding the button. */
  readonly el: HTMLElement;
  readonly button: HTMLButtonElement;
  readonly isOpen: boolean;
  /** Opens the forum; the promise says whether it did (its code may not be fetched, offline). */
  open(tab?: ForumTab): Promise<boolean>;
  openPost(id: string): void;
  visitLink(id: string): void;
  /** The Post my town dialog; the promise says whether it opened. */
  publish(): Promise<boolean>;
  /** Escape: closes the innermost thing open; true if anything was. */
  back(): boolean;
  setBadge(n: number): void;
  /** Once a frame: shown or not, and the one deferred request for news. */
  frame(): void;
}

/** "♥ 12" on the button: 100 or more is "99+". */
export function badgeText(n: number): string {
  return n >= 100 ? '99+' : String(Math.max(0, Math.floor(n)));
}

/** The loading drawing (index.html) is still over the town. */
function loading(): boolean {
  return typeof document !== 'undefined' && document.querySelector('.lc-loading:not([data-state="done"])') !== null;
}

export function createForumButton(opts: ForumButtonOptions): ForumButton {
  const label = t('Global Village');
  const badgeCount = el('span', { class: 'lc-forum-badge-n' });
  const badge = el('span', { class: 'lc-forum-badge', attrs: { hidden: '', 'data-ui': 'forum-badge' } }, [el('span', { class: 'lc-forum-badge-heart', html: icon('heart') }), badgeCount]);
  const button = el('button', { class: 'lc-btn lc-forum-btn', title: label, attrs: { type: 'button', 'aria-label': label, 'data-ui': 'forum' } }, [
    el('span', { class: 'lc-btn-icon', html: icon('village') }),
    el('span', { class: 'lc-forum-btn-label', text: label }),
    badge,
  ]);
  const card = el('div', { class: 'lc-card lc-forum-pill', attrs: { hidden: '', 'data-ui': 'forum-card' } }, [button]);

  let controller: ForumController | null = null;
  let loadingModule: Promise<ForumController | null> | null = null;
  const load = (): Promise<ForumController | null> =>
    (loadingModule ??= import('@/forum/sheet')
      .then((m) => {
        controller = m.createForum({
          base: opts.base,
          app: opts.app,
          storage: opts.storage,
          say: opts.say,
          ...(opts.linkBox ? { linkBox: opts.linkBox } : {}),
          setBadge: (n) => api.setBadge(n),
          ...(opts.changed ? { changed: opts.changed } : {}),
          ...(opts.retaking ? { retaking: opts.retaking } : {}),
          ...(opts.preview ? { preview: true } : {}),
        });
        opts.parent.append(controller.el);
        return controller;
      })
      .catch(() => {
        // The forum's code could not be fetched (offline): say so, and try again next press.
        loadingModule = null;
        opts.say(t("Global Village can't be reached right now."));
        return null;
      }));
  /** Runs with the forum's module loaded; the promise is what `run` said, or false if it could not be loaded. */
  const withForum = (run: (c: ForumController) => boolean | void): Promise<boolean> => {
    if (controller) return Promise.resolve(run(controller) !== false);
    return load().then((c) => (c ? run(c) !== false : false));
  };
  button.addEventListener('click', () => void withForum((c) => c.open()));

  let shownOnce = false;
  let newsAsked = false;
  /** "While you were away", if anything happened: shown, then the server is told so it starts counting again. */
  const askAway = (f: typeof fetch, me: ForumIdentity): void => {
    if (!opts.showAway) return;
    const stop = new AbortController();
    const timer = setTimeout(() => stop.abort(), FORUM_TIMEOUT_MS);
    const auth = { Authorization: `Bearer ${me.secret}` };
    void f(`${opts.base}/v1/me/away`, { headers: auth, signal: stop.signal })
      .then((r) => (r.ok ? (r.json() as Promise<unknown>) : null))
      .then((raw) => {
        const news = readAway(raw);
        if (!news || controller?.isOpen) return;
        opts.showAway!(awayCard(news, { see: () => api.open('mine') }), news);
        return f(`${opts.base}/v1/me/seen`, { method: 'POST', headers: { ...auth, 'Content-Type': 'application/json' }, body: JSON.stringify({ what: 'away' }) });
      })
      .catch(() => undefined)
      .finally(() => clearTimeout(timer));
  };
  const askNews = (): void => {
    newsAsked = true;
    const me = readIdentity(opts.storage);
    if (!me?.posted) return;
    const f = opts.fetch ?? (typeof fetch === 'function' ? fetch.bind(globalThis) : null);
    if (!f) return;
    askAway(f, me);
    const stop = new AbortController();
    const timer = setTimeout(() => stop.abort(), FORUM_TIMEOUT_MS);
    // No answer: no number, no message.
    void f(`${opts.base}/v1/me/news`, { headers: { Authorization: `Bearer ${me.secret}` }, signal: stop.signal })
      .then((r) => (r.ok ? (r.json() as Promise<{ likes?: unknown; comments?: unknown }>) : null))
      .then((news) => {
        if (!news || controller?.isOpen) return;
        const n = (Number(news.likes) || 0) + (Number(news.comments) || 0);
        api.setBadge(n);
      })
      .catch(() => undefined)
      .finally(() => clearTimeout(timer));
  };

  const api: ForumButton = {
    el: card,
    button,
    get isOpen() {
      return controller?.isOpen ?? false;
    },
    open: (tab) => {
      // The dev preview has no Global Village: the usual line.
      if (opts.preview) {
        opts.say(t("Global Village can't be reached right now."));
        return Promise.resolve(false);
      }
      return withForum((c) => c.open(tab));
    },
    openPost: (id) => void withForum((c) => c.openPost(id)),
    visitLink: (id) => void withForum((c) => c.visitLink(id)),
    publish: () => withForum((c) => c.publish()),
    back: () => controller?.back() ?? false,
    setBadge(n) {
      const on = n > 0;
      badge.toggleAttribute('hidden', !on);
      button.classList.toggle('lc-forum-has-badge', on);
      badgeCount.textContent = on ? badgeText(n) : '';
      button.setAttribute('aria-label', on ? t('Global Village: {n} new', { n: badgeText(n) }) : label);
    },
    frame() {
      // Not under the loading drawing; and once the town has been on screen, the loading drawing does not come back.
      if (!shownOnce && !loading()) shownOnce = true;
      // (Fly mode puts it away with the rest of the interface: ui.css, .lc-flying.) None on the dev preview.
      const show = shownOnce && !opts.preview;
      if (card.hasAttribute('hidden') === show) card.toggleAttribute('hidden', !show);
      if (shownOnce && !newsAsked && !opts.preview) askNews();
    },
  };
  return api;
}

/** Global Village in the Almanac: what it is and how to get there (shown only where there is a forum). */
export function forumGuideSection(): HTMLElement {
  return el('section', { class: 'lc-guide-group lc-guide-forum', attrs: { 'data-group': 'forum' } }, [
    el('h3', {}, [el('span', { text: t('Global Village') })]),
    el('ul', { class: 'lc-guide-list' }, [
      el('li', { class: 'lc-guide-entry', attrs: { 'data-entry': 'global-village' } }, [
        el('div', { class: 'lc-guide-picture lc-guide-forum-icon', html: icon('village') }),
        el('div', { class: 'lc-guide-words' }, [
          el('h4', {}, [el('span', { text: t('Everyone’s towns') })]),
          el('p', { text: t('Press Global Village at the top to see towns other players have posted. Like them, say something, visit them, or make a copy to build on.') }),
          el('p', { text: t('Post my town shares the town on screen with everyone. Nobody can change your own town.') }),
        ]),
      ]),
    ]),
  ]);
}
