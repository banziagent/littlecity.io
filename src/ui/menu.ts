// The ☰ menu (design section 7). Kept short (ben, 2026-12-17: "the hamburger menu has too many options"):
// the main list holds Grow a town, New island, My towns, Share and save, Settings and What's new, and everything
// else is one tap deeper, on a second screen in the same pop-up, as the kind screens always were.
//
// - Grow a town and New island work as before (design 15a and section 7): Grow a town asks where (this
//   island or a new one), then what kind of town; New island asks what kind of island.
// - Share and save: share link, postcard, town file out and in.
// - Settings: graphics (Auto, or one of the renderer's own levels held: src/render/quality.ts), sound
//   and how loud, the town's switches (Rebuild, Raiders, Town stats) and the language.
// (The dev tuning panel is not in the game: removed at Derek's request, 2026-11-20. It lives on in the
// gallery.)
//
// A choice whose work takes a while (finding an island of a kind) returns a
// promise: the menu stays open with that row marked as working and the rest
// put aside until it is done; closing the menu or Back calls it off.
// Owner: Interface.

import { LANG_NAMES, LANGS, t, type Lang } from '@/i18n';
import { ISLAND_KIND_NAMES, ISLAND_KINDS, type IslandKind } from '@/terrain/kinds';
import { CHARACTER_NAMES, CHARACTERS, type Character } from '@/townmaker/character';
import { el, iconButton, isPhone, setIcon } from './dom';
import { setDot } from './dots';
import { track } from '@/app/analytics';

/** The tip jar. On a wide screen a small link in the corner (interface.ts); on a phone, the menu's last row. */
export const COFFEE_URL = 'https://ko-fi.com/yaoderek';
/** The game's source (Derek, 2026-12-08: a GitHub icon beside the tip jar). */
export const GITHUB_URL = 'https://github.com/yaoderek/littlecity.io';

/** What a choice does; a promise keeps the menu open, working, until it settles. */
export type Work = void | Promise<unknown>;

/**
 * How the town is drawn (Settings, Graphics): `auto` lets the governor choose and change the level as
 * frames come (src/render/quality.ts); the others hold one level. `low` is the first rough level with
 * the life cut down to match (src/life/quality.ts), `balanced` the half-resolution ink, `sharp` the
 * sharpest the screen has.
 */
export type Graphics = 'auto' | 'low' | 'balanced' | 'sharp';
export const GRAPHICS: readonly Graphics[] = ['auto', 'low', 'balanced', 'sharp'];

export interface MenuActions {
  /** Fills this island with a grown town: of this kind, or (null) the kind the dice choose, as before. */
  growTown(kind: Character | null, signal: AbortSignal): Work;
  /** Grows a town on a new island: one that suits the kind asked for, or (null) any island and the dice's kind. */
  growNewIsland(kind: Character | null, signal: AbortSignal): Work;
  /**
   * Which kinds of town this island can grow: true, false, or null while the planner is still being
   * asked (then `ready` hears each answer).
   */
  townKindsHere(ready: (kind: Character, ok: boolean) => void): Record<Character, boolean | null>;
  /** The island holds more than its starting trees: leaving it says the town will be gone. */
  hasTown(): boolean;
  /** A new island of this kind, or (null) any. The signal says the player called it off. */
  newIsland(kind: IslandKind | null, signal: AbortSignal): Work;
  /** My towns: every town the player has made. Left out of the menu when absent. */
  myTowns?(): void;
  shareLink(): void;
  postcard(): void;
  downloadTown(): void;
  openTownFile(file: File): void;
  /** Sound on or off; the menu shows the current state. */
  sound(): boolean;
  setSound(on: boolean): void;
  /** How loud, 0–1: the background music (0 is off) and the game's sounds. Left out of the menu when absent. */
  musicVolume?(): number;
  setMusicVolume?(v: number): void;
  soundVolume?(): number;
  setSoundVolume?(v: number): void;
  /** The guide to special buildings, where it has no button of its own (a phone). Left out of the menu when false. */
  guide?(): void;
  showGuide?(): boolean;
  /** The town's numbers (who lives here, how they feel) on screen or not. Left out of the menu when absent. */
  stats?(): boolean;
  setStats?(on: boolean): void;
  /** Mischief (design section 13b): the town mends its own damage. Left out of the menu when absent. */
  rebuild?(): boolean;
  setRebuild?(on: boolean): void;
  /** The raid (src/life/raid): raiders come on their own now and then. Left out of the menu when absent. */
  raiders?(): boolean;
  setRaiders?(on: boolean): void;
  /** "What's new in 1.1" again (./whats-new.ts). Left out of the menu when absent. */
  whatsNew?(): void;
  /** The language the game speaks: the one in use, and the player's choice of another. Left out of the menu when absent. */
  language?: { current(): Lang; choose(lang: Lang): void };
  /** Graphics (Settings): the choice in use, and the player's choice of another. Left out of the menu when absent. */
  graphics?: { current(): Graphics; choose(g: Graphics): void };
  /** A red dot on this row (src/ui/dots.ts): something in it not tried yet. Asked as the row is drawn. */
  dot?(row: string): boolean;
  /** This row was chosen (its dot, if any, goes for good). */
  tried?(row: string): void;
}

export interface Menu {
  /** The ☰ button. */
  readonly button: HTMLButtonElement;
  /** The pop-up, hidden until the button is pressed. */
  readonly el: HTMLElement;
  /** The hidden file chooser behind "Open a town file"; it lives beside the menu, not in it. */
  readonly file: HTMLInputElement;
  readonly isOpen: boolean;
  open(): void;
  close(): void;
}

/** Where a music or sounds switch brings its level back to when the slider had turned it all the way down. */
const CHANNEL_BACK = 0.4;

/** "harbour town" → "Harbour town". */
const capital = (s: string): string => s[0]!.toUpperCase() + s.slice(1);

/** Why a kind of town cannot be grown on the island there is (shown on hover over its greyed row, or when it is pressed). */
export const whyNotHere = (): Record<Character, string> => ({
  harbour: t('This island has no coast for a harbour.'),
  marble: t('This island has no room for a forum.'),
  castle: t('This island has no room for a castle.'),
  market: t('This island has no room for a market.'),
  river: t('This island has no river long enough.'),
  farming: t('This island has no room for farms.'),
  hill: t('This island has no high ground.'),
  gardens: t('This island has no room for gardens.'),
});

export function createMenu(actions: MenuActions): Menu {
  const panel = el('div', { class: 'lc-pop lc-menu', attrs: { role: 'menu', hidden: '', 'data-ui': 'menu' } });
  const button = iconButton('menu', t('Menu'), {
    class: 'lc-round',
    attrs: { 'aria-haspopup': 'menu', 'aria-expanded': 'false', 'data-ui': 'menu-button' },
  });
  const file = el('input', { attrs: { type: 'file', accept: '.littlecity,.txt,text/plain', hidden: '', 'data-ui': 'town-file' } });
  file.addEventListener('change', () => {
    const chosen = file.files?.[0];
    file.value = '';
    if (chosen) actions.openTownFile(chosen);
  });

  /** The choice under way, while its work takes a while. */
  let pending: AbortController | null = null;
  const callOff = (): void => {
    pending?.abort();
    pending = null;
    panel.classList.remove('lc-working');
  };

  /** Runs a choice: the menu closes at once, or when its work is done. */
  const choose = (row: HTMLButtonElement, run: (signal: AbortSignal) => Work): void => {
    callOff();
    const ctl = new AbortController();
    const work = run(ctl.signal);
    if (!(work instanceof Promise)) return api.close();
    pending = ctl;
    row.classList.add('lc-busy');
    row.setAttribute('aria-busy', 'true');
    panel.classList.add('lc-working');
    const done = (): void => {
      if (pending !== ctl) return;
      pending = null;
      api.close();
    };
    work.then(done, done);
  };

  const item = (id: string, iconId: string, label: string, run: () => void, keepOpen = false): HTMLButtonElement => {
    const row = iconButton(iconId, label, {
      class: 'lc-menu-item',
      showLabel: true,
      attrs: { role: 'menuitem', 'data-menu': id },
      on: {
        click: () => {
          actions.tried?.(id);
          if (!keepOpen) api.close();
          run();
        },
      },
    });
    if (actions.dot?.(id)) setDot(row, true);
    return row;
  };

  /** A row of a kind screen: its icon and a bare label. */
  const kindItem = (id: string, iconId: string, label: string, run: (signal: AbortSignal) => Work): HTMLButtonElement => {
    const row: HTMLButtonElement = iconButton(iconId, label, {
      class: 'lc-menu-item',
      showLabel: true,
      attrs: { role: 'menuitem', 'data-menu': id },
      on: { click: () => choose(row, run) },
    });
    return row;
  };

  const back = (id: string, to: () => void): HTMLElement =>
    el('div', { class: 'lc-confirm-buttons' }, [
      el('button', {
        class: 'lc-text-btn',
        text: t('Back'),
        attrs: { type: 'button', 'data-menu': id },
        on: {
          click: () => {
            callOff();
            to();
          },
        },
      }),
    ]);

  /**
   * The line under a kind screen's question when the player leaves the town there is now: it is kept
   * in My towns where there is My towns, and gone where there is not.
   */
  const leaving = (): HTMLElement | null =>
    actions.hasTown() ? el('small', { text: actions.myTowns ? t('The town you have now stays in My towns.') : t('The town you have now will be gone.') }) : null;

  /** A screen of its own in the pop-up: a heading, its rows, and Back. */
  const screen = (ui: string, title: string, rows: (HTMLElement | null)[], backId: string, to: () => void, wide = false): HTMLElement =>
    el('div', { class: `lc-confirm lc-choice${wide ? ' lc-kinds lc-kinds-wide' : ''}`, attrs: { 'data-ui': ui } }, [el('p', { text: title }), ...rows, back(backId, to)]);

  /** A small heading over a group of rows on a second screen. */
  const section = (text: string): HTMLElement => el('small', { class: 'lc-menu-section', text });

  const showItems = (): void => {
    panel.replaceChildren(
      ...(actions.guide && actions.showGuide?.() ? [item('guide', 'guide', t('Almanac'), actions.guide)] : []),
      item('grow', 'grow', t('Grow a town'), showGrow, true),
      item('new', 'island', t('New island'), showIslandKinds, true),
      ...(actions.myTowns ? [item('towns', 'towns', t('My towns'), actions.myTowns)] : []),
      el('div', { class: 'lc-menu-rule' }),
      item('share-save', 'share', t('Share and save'), showShare, true),
      item('settings', 'tune', t('Settings'), showSettings, true),
      ...(actions.whatsNew ? [item('whats-new', 'sparkle', t('What’s new'), actions.whatsNew)] : []),
      // Phones only: Derek, 2026-11-25, wanted it in the menu there, not on the town.
      ...(isPhone()
        ? [
            el('div', { class: 'lc-menu-rule' }),
            item('coffee', 'coffee', t('Buy me a coffee'), () => {
              track('coffee_clicked', { from: 'menu' });
              window.open(COFFEE_URL, '_blank', 'noopener');
            }),
            item('github', 'github', t('Open source on GitHub'), () => {
              track('github_clicked', { from: 'menu' });
              window.open(GITHUB_URL, '_blank', 'noopener');
            }),
          ]
        : []),
    );
  };

  /** Share and save, second screen: the link and the postcard, then the town file out and in. */
  const showShare = (): void => {
    panel.replaceChildren(
      screen(
        'share-save',
        t('Share and save'),
        [
          item('share', 'share', t('Share link'), actions.shareLink),
          item('postcard', 'postcard', t('Postcard'), actions.postcard),
          el('div', { class: 'lc-menu-rule' }),
          item('download', 'download', t('Save town to a file'), actions.downloadTown),
          item('open', 'open', t('Open a town file'), () => file.click()),
        ],
        'share-back',
        showItems,
      ),
    );
  };

  /** A switch row: its label says its state ("Raiders: off"), and pressing it flips it with the menu left open. */
  const toggle = (id: string, iconId: string, label: (on: boolean) => string, get: () => boolean, set: (on: boolean) => void): HTMLButtonElement => {
    const row: HTMLButtonElement = item(
      id,
      iconId,
      label(get()),
      () => {
        const next = !get();
        set(next);
        row.querySelector('.lc-btn-label')!.textContent = label(next);
        row.setAttribute('aria-label', label(next));
      },
      true,
    );
    return row;
  };

  /** What each graphics choice is called, and the line under the choices that says what it does. */
  const graphicsNames = (): Record<Graphics, string> => ({ auto: t('Auto'), low: t('Low'), balanced: t('Balanced'), sharp: t('Sharp') });
  const graphicsLines = (): Record<Graphics, string> => ({
    auto: t('Adjusts to your device as you play.'),
    low: t('Fewer pixels and less going on, for slower devices.'),
    balanced: t('Softer lines, steadier frames.'),
    sharp: t('Always the sharpest picture. Needs a strong device.'),
  });

  /** Graphics: four choices side by side, the one in use marked, and a line saying what it does. */
  const graphicsRow = (graphics: NonNullable<MenuActions['graphics']>): HTMLElement[] => {
    const line = el('small', { class: 'lc-graphics-line', attrs: { 'data-ui': 'graphics-line', role: 'status' } });
    const buttons = new Map<Graphics, HTMLButtonElement>();
    const show = (now: Graphics): void => {
      for (const [g, b] of buttons) b.setAttribute('aria-checked', String(g === now));
      line.textContent = graphicsLines()[now];
    };
    for (const g of GRAPHICS) {
      buttons.set(
        g,
        el('button', {
          class: 'lc-graphics-choice',
          text: graphicsNames()[g],
          attrs: { type: 'button', role: 'menuitemradio', 'data-menu': `graphics-${g}` },
          on: {
            click: () => {
              graphics.choose(g);
              show(g);
            },
          },
        }),
      );
    }
    const group = el('div', { class: 'lc-graphics', attrs: { role: 'group', 'aria-label': t('Graphics'), 'data-ui': 'graphics' } }, [...buttons.values()]);
    show(graphics.current());
    return [section(t('Graphics')), group, line];
  };

  /** Settings, second screen: graphics, sound, the town's switches, and the language. */
  const showSettings = (): void => {
    // Music and sounds, a row each (ben, 2026-12-17): the icon before the name is that one's switch (to
    // nothing, and back to the level it had), the slider after it its level. Each switch is for its own
    // row alone. A player who had turned all sound off before (the old Sound: off) hears nothing until
    // they turn one on: then only that one comes back, the other stays silent.
    type Channel = { refresh(): void; mute(): void };
    const channels: Channel[] = [];
    const channel = (id: 'music' | 'sound', iconOn: string, iconOff: string, name: string, on: string, off: string, get: () => number, put: (v: number) => void): HTMLElement => {
      let level = get();
      let before = level > 0 ? level : CHANNEL_BACK;
      const heard = (): boolean => level > 0 && actions.sound();
      const range = el('input', {
        attrs: { type: 'range', min: '0', max: '100', step: '5', value: String(Math.round(level * 100)), 'aria-label': id === 'music' ? t('Music volume') : t('Sounds volume'), 'data-ui': `volume-${id}` },
      });
      const button = iconButton(heard() ? iconOn : iconOff, heard() ? on : off, { class: 'lc-menu-mute', attrs: { 'data-menu': id } });
      const row = el('div', { class: 'lc-menu-volume' }, [button, el('span', { class: 'lc-menu-volume-label', text: name }), range]);
      const show = (): void => {
        const now = heard();
        setIcon(button, now ? iconOn : iconOff);
        button.setAttribute('aria-pressed', String(!now));
        button.setAttribute('aria-label', now ? on : off);
        button.title = now ? on : off;
        row.classList.toggle('lc-menu-volume-off', !now);
      };
      const set = (v: number): void => {
        level = v;
        range.value = String(Math.round(v * 100));
        put(v);
        // Moving a level up where all sound was off turns sound on, with the other one kept silent.
        if (v > 0 && !actions.sound()) {
          for (const c of channels) if (c !== self) c.mute();
          actions.setSound(true);
        }
        for (const c of channels) c.refresh();
      };
      const self: Channel = {
        refresh: show,
        mute() {
          if (level > 0) before = level;
          level = 0;
          range.value = '0';
          put(0);
          show();
        },
      };
      channels.push(self);
      button.addEventListener('click', () => {
        actions.tried?.(id);
        if (heard()) self.mute();
        else set(level > 0 ? level : before);
      });
      range.addEventListener('input', () => set(Number(range.value) / 100));
      show();
      return row;
    };
    const music =
      actions.musicVolume && actions.setMusicVolume
        ? channel('music', 'music', 'music', t('Music'), t('Music: on'), t('Music: off'), actions.musicVolume, actions.setMusicVolume)
        : null;
    const sounds =
      actions.soundVolume && actions.setSoundVolume
        ? channel('sound', 'sound-on', 'sound-off', t('Sounds'), t('Sound: on'), t('Sound: off'), actions.soundVolume, actions.setSoundVolume)
        : // Without levels to set: the old switch for all sound.
          toggle('sound', 'sound-on', (on) => (on ? t('Sound: on') : t('Sound: off')), actions.sound, actions.setSound);
    const rebuild =
      actions.rebuild && actions.setRebuild ? toggle('rebuild', 'mend', (on) => (on ? t('Rebuild: on') : t('Rebuild: off')), actions.rebuild, actions.setRebuild) : null;
    const raiders =
      actions.raiders && actions.setRaiders ? toggle('raiders', 'raid', (on) => (on ? t('Raiders: on') : t('Raiders: off')), actions.raiders, actions.setRaiders) : null;
    const stats =
      actions.stats && actions.setStats ? toggle('stats', 'people', (on) => (on ? t('Town stats: on') : t('Town stats: off')), actions.stats, actions.setStats) : null;
    const town = [rebuild, raiders, stats].filter((r): r is HTMLButtonElement => r !== null);
    panel.replaceChildren(
      screen(
        'settings',
        t('Settings'),
        [
          ...(actions.graphics ? [...graphicsRow(actions.graphics), el('div', { class: 'lc-menu-rule' })] : []),
          section(t('Sound')),
          music,
          sounds,
          ...(town.length > 0 ? [el('div', { class: 'lc-menu-rule' }), section(t('Town')), ...town] : []),
          ...(actions.language ? [el('div', { class: 'lc-menu-rule' }), item('language', 'language', t('Language'), showLanguages, true)] : []),
        ],
        'settings-back',
        showItems,
      ),
    );
  };

  /** Grow a town, second screen: where. On this island (over whatever is here) or on a new one. */
  const showGrow = (): void => {
    // The planner's word on the kinds that may fall back takes a moment: ask now, while the player reads.
    actions.townKindsHere(() => {});
    panel.replaceChildren(
      el('div', { class: 'lc-confirm lc-choice', attrs: { 'data-ui': 'grow-choice' } }, [
        el('p', { text: t('Grow a town') }),
        item('grow-here', 'grow', t('On this island'), () => showTownKinds('here'), true),
        item('grow-new', 'island', t('On a new island'), () => showTownKinds('new'), true),
        back('grow-back', showItems),
      ]),
    );
  };

  /**
   * Grow a town, third screen: what kind. Surprise me first (the dice, as before), then the eight
   * kinds. On this island a kind it cannot grow is shown greyed; on a new island every kind is
   * offered and an island is found to suit it.
   */
  const showTownKinds = (where: 'here' | 'new'): void => {
    const rows = new Map<Character, HTMLButtonElement>();
    // Why a greyed kind cannot be grown here: said on hover (the row's title) and, for a finger, in a line
    // under the list when the row is pressed. The row is aria-disabled, not disabled, so both can happen.
    const why = el('small', { class: 'lc-kind-why', attrs: { 'data-ui': 'kind-why', role: 'status', hidden: '' } });
    const mark = (kind: Character, ok: boolean | null): void => {
      const row = rows.get(kind)!;
      row.disabled = ok === null;
      row.setAttribute('aria-disabled', String(ok !== true));
      if (ok === null) row.setAttribute('aria-busy', 'true');
      else row.removeAttribute('aria-busy');
      row.dataset.can = ok === null ? 'checking' : String(ok);
      row.title = ok === false ? whyNotHere()[kind] : '';
    };
    const grow = (kind: Character | null) => (signal: AbortSignal) => (where === 'here' ? actions.growTown(kind, signal) : actions.growNewIsland(kind, signal));
    for (const kind of CHARACTERS) {
      const row = kindItem(`town-${kind}`, `town-${kind}`, t(capital(CHARACTER_NAMES[kind])), grow(kind));
      // A kind this island cannot grow: pressing it says why, and grows nothing.
      row.addEventListener(
        'click',
        (e) => {
          if (row.dataset.can !== 'false') return;
          e.stopImmediatePropagation();
          e.preventDefault();
          why.textContent = whyNotHere()[kind];
          why.removeAttribute('hidden');
        },
        true,
      );
      rows.set(kind, row);
    }
    const any = kindItem('town-any', 'dice', t('Surprise me'), grow(null));
    any.classList.add('lc-kind-any');
    const screen = el('div', { class: 'lc-confirm lc-choice lc-kinds lc-kinds-wide', attrs: { 'data-ui': 'town-kinds', 'data-where': where } }, [
      el('p', { text: t('What kind of town?') }),
      where === 'new' ? leaving() : null,
      el('div', { class: 'lc-kind-grid' }, [any, ...rows.values()]),
      why,
      back('town-back', showGrow),
    ]);
    panel.replaceChildren(screen);
    if (where === 'here') {
      const can = actions.townKindsHere((kind, ok) => {
        if (panel.contains(screen)) mark(kind, ok);
      });
      for (const kind of CHARACTERS) mark(kind, can[kind]);
    }
  };

  /** New island, second screen: what kind of island (saying what becomes of the town there is now). */
  const showIslandKinds = (): void => {
    panel.replaceChildren(
      el('div', { class: 'lc-confirm lc-choice lc-kinds', attrs: { 'data-ui': 'confirm' } }, [
        el('p', { text: t('What kind of island?') }),
        leaving(),
        kindItem('new-yes', 'dice', t('Surprise me'), (signal) => actions.newIsland(null, signal)),
        ...ISLAND_KINDS.map((kind) => kindItem(`island-${kind}`, `isle-${kind}`, t(ISLAND_KIND_NAMES[kind]), (signal) => actions.newIsland(kind, signal))),
        back('new-back', showItems),
      ]),
    );
  };

  /** Language, a screen under Settings: each language in its own name, the one in use marked. Choosing another saves the town and reloads. */
  const showLanguages = (): void => {
    const language = actions.language!;
    const now = language.current();
    panel.replaceChildren(
      screen(
        'languages',
        t('Language'),
        LANGS.map((lang) => {
          const row = item(`lang-${lang}`, lang === now ? 'tick' : 'language', LANG_NAMES[lang], () => {
            if (lang !== now) language.choose(lang);
          });
          row.setAttribute('lang', lang === 'zh' ? 'zh-Hans' : lang);
          if (lang === now) row.setAttribute('aria-current', 'true');
          return row;
        }),
        'language-back',
        showSettings,
      ),
    );
  };

  const api: Menu = {
    button,
    el: panel,
    file,
    get isOpen() {
      return !panel.hasAttribute('hidden');
    },
    open() {
      showItems();
      panel.removeAttribute('hidden');
      button.setAttribute('aria-expanded', 'true');
    },
    close() {
      callOff();
      panel.setAttribute('hidden', '');
      button.setAttribute('aria-expanded', 'false');
    },
  };
  button.addEventListener('click', () => (api.isOpen ? api.close() : api.open()));
  return api;
}
