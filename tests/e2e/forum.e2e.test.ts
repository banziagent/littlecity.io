// Global Village in a real browser, against the real forum server (server/forum.ts) started here on a free
// port and a temporary folder. The game is pointed at it with ?forum=<address> (development only:
// src/ui/forum-button.ts), so every other browser test runs with no forum at all.
//
// Each player is a browser context of their own (their own localStorage, so their own identity).

import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import type { BrowserContext, Page } from 'playwright';
import { afterAll, beforeAll, describe, expect, test } from 'vitest';
import { startForum, type RunningForum } from '../../server/forum';
import { LEGACY_TOWNS } from '../../scenarios/core/grown-town-legacy';
import { pinCalendar, startApp, type App, type OpenOptions } from '../helpers/browser';

let app: App;
let forum: RunningForum;
let dataDir = '';
const SHOTS = path.resolve(__dirname, '../../.context/forum-shots');

const options = () => ({ dataDir, publicUrl: 'http://towns.test', gameUrl: 'http://game.test', adminPassword: '' });

beforeAll(async () => {
  dataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'lc-forum-e2e-'));
  forum = await startForum({ ...options(), port: 0 });
  app = await startApp();
  fs.mkdirSync(SHOTS, { recursive: true });
});
afterAll(async () => {
  await app?.close();
  await forum?.close();
  if (dataDir) fs.rmSync(dataDir, { recursive: true, force: true });
});

const TOWN_A = LEGACY_TOWNS[1]!;
const TOWN_B = LEGACY_TOWNS[2]!;
const SAVE_KEY = 'little-city.town.v1';

/** The address of the game with the forum on, a town of the player's own (#t=…) or none. */
function gameUrl(query = '', town: string | null = TOWN_A): string {
  return `/?forum=${encodeURIComponent(forum.url)}&dots=off${query}${town ? `#t=${town}` : ''}`;
}

/** Opens the game as a new player (a context of their own); the forum's button is on screen. */
async function player(query = '', town: string | null = TOWN_A, opts: OpenOptions = {}): Promise<{ page: Page; errors: string[]; ctx: BrowserContext }> {
  const { page, errors } = await app.open(gameUrl(query, town), opts);
  await page.waitForSelector('[data-ui="forum-card"]:not([hidden])', { timeout: 60_000 });
  return { page, errors, ctx: page.context() };
}

/** The same player opening the game again (a reload loses ?forum from the address, so the address is given again). */
async function again(page: Page, query = ''): Promise<void> {
  await page.goto(app.url + pinCalendar(gameUrl(query, null)));
  await page.waitForSelector('[data-ui="forum-card"]:not([hidden])', { timeout: 60_000 });
}

const openForum = async (page: Page): Promise<void> => {
  await page.click('[data-ui="forum"]');
  await page.waitForSelector('[data-ui="forum-sheet"]:not([hidden])');
};
const grid = (page: Page) => page.locator('[data-ui="forum-sheet"] [data-forum="grid"]');
const tab = async (page: Page, which: 'top' | 'new' | 'mine'): Promise<void> => {
  await page.click(`[data-tab="${which}"]`);
  await page.waitForSelector(`[data-tab="${which}"][aria-selected="true"]`);
  await page.waitForFunction(() => !document.querySelector('[data-forum="grid"] [data-forum="loading"]'));
};

/** Posts the town on screen; returns the new post's id. */
async function postTown(page: Page, name: string, caption: string): Promise<string> {
  await openForum(page);
  await page.click('[data-forum="post-mine"]');
  await page.waitForSelector('[data-forum="publish"]');
  await page.fill('[data-forum="pub-name"]', name);
  await page.fill('[data-forum="pub-caption"]', caption);
  await page.click('[data-forum="pub-post"]');
  await page.waitForSelector('[data-forum="publish"]', { state: 'detached' });
  await page.waitForSelector('[data-tab="new"][aria-selected="true"]');
  await page.waitForSelector('[data-forum="grid"] [data-post]');
  return (await grid(page).locator('[data-post]').first().getAttribute('data-post'))!;
}

/** Opens a post from the forum (open or not). */
async function openPost(page: Page, id: string): Promise<void> {
  if (!(await page.isVisible('[data-ui="forum-sheet"]'))) await openForum(page);
  await tab(page, 'new');
  await page.click(`[data-forum="grid"] [data-post="${id}"] .lc-forum-pic`);
  await page.waitForSelector(`[data-forum="post"][data-post="${id}"] [data-forum="say"]`);
}

async function api(method: string, route: string, secret?: string): Promise<{ status: number; json: Record<string, unknown> }> {
  const res = await fetch(forum.url + route, { method, headers: secret ? { authorization: `Bearer ${secret}` } : {} });
  return { status: res.status, json: (await res.json()) as Record<string, unknown> };
}

/** The town on screen, as data that compares exactly (the world's blocks, floors, edges and reshaped land). */
const worldKey = (page: Page): Promise<string> =>
  page.evaluate(() => {
    const w = (window as unknown as { __lc: { world(): { seed: number; blocks: Map<number, unknown>; floors: Map<number, unknown>; edges: Map<number, unknown>; terrainEdits?: Map<number, number> } } }).__lc.world();
    const sorted = (m?: Map<number, unknown>) => JSON.stringify([...(m ?? new Map()).entries()].sort((a, b) => a[0] - b[0]));
    return `${w.seed}|${sorted(w.blocks)}|${sorted(w.floors)}|${sorted(w.edges)}|${sorted(w.terrainEdits)}`;
  });
const blockCount = (page: Page): Promise<number> => page.evaluate('window.__lc.world().blocks.size') as Promise<number>;
const keeperCurrent = (page: Page): Promise<string | null> => page.evaluate('window.__lc.keeper.current') as Promise<string | null>;

/** Places a piece in the middle of the window (the tray's Auto block is in hand from the start). */
async function build(page: Page): Promise<void> {
  const before = await worldKey(page);
  const box = page.viewportSize()!;
  for (const [dx, dy] of [[0, 0], [40, 30], [-60, 20], [20, -50], [-30, -30]]) {
    await page.mouse.click(box.width / 2 + dx!, box.height / 2 + dy!);
    await page.waitForTimeout(150);
    if ((await worldKey(page)) !== before) return;
  }
  throw new Error('nothing could be built');
}

const pageErrors = (errors: string[]): string[] => errors.filter((e) => !/Failed to load resource|ERR_CONNECTION_REFUSED|net::ERR/.test(e));

describe('Global Village', () => {
  test('a town posted (a name, a caption with Chinese and an emoji) is first under New and in Mine', async () => {
    const { page, errors } = await player();
    const caption = '我的港口 by the sea 🌊';
    const id = await postTown(page, 'mira', caption);
    expect(await grid(page).locator(`[data-post="${id}"] [data-forum="caption"]`).textContent()).toBe(caption);
    expect(await grid(page).locator(`[data-post="${id}"] .lc-forum-who`).textContent()).toBe('mira');
    await tab(page, 'mine');
    expect(await grid(page).locator('[data-post]').evaluateAll((cards) => cards.map((c) => c.getAttribute('data-post')))).toEqual([id]);
    const stored = await api('GET', `/v1/posts/${id}`);
    expect(stored.json).toMatchObject({ caption, name: 'mira', parent: null });

    // The card shows the small picture (made from the same frame as the full one), and it loads.
    const cardImg = grid(page).locator(`[data-post="${id}"] .lc-forum-pic img`);
    expect(await cardImg.getAttribute('src')).toMatch(new RegExp(`/pics/${id}\\.t\\.jpg$`));
    await cardImg.evaluate((img: HTMLImageElement) => (img.complete ? undefined : new Promise((done) => img.addEventListener('load', done, { once: true }))));
    expect(await cardImg.evaluate((img: HTMLImageElement) => [img.naturalWidth, img.naturalHeight])).toEqual([320, 200]);
    const full = fs.statSync(path.join(dataDir, 'pics', `${id}.jpg`)).size;
    const small = fs.statSync(path.join(dataDir, 'pics', `${id}.t.jpg`)).size;
    console.log(`forum pictures: full ${full} bytes, small ${small} bytes`);
    expect(small).toBeLessThan(full);
    expect(small).toBeLessThanOrEqual(40 * 1024);
    // The opened post keeps the full picture.
    await tab(page, 'new');
    await page.click(`[data-forum="grid"] [data-post="${id}"] .lc-forum-pic`);
    const postImg = page.locator(`[data-forum="post"][data-post="${id}"] .lc-forum-post-pic img`);
    await postImg.waitFor();
    const postSrc = (await postImg.getAttribute('src'))!;
    expect(postSrc).toMatch(new RegExp(`/pics/${id}\\.jpg$`));
    expect(postSrc).not.toMatch(/\.t\.jpg$/);
    expect(pageErrors(errors)).toEqual([]);
  });

  test('another player likes and comments; the poster sees the heart number after coming back, Mine says what is new, opening clears it', async () => {
    const a = await player();
    const id = await postTown(a.page, 'mira', 'likes please');
    await a.page.click('[data-forum="close"]');

    const b = await player('', TOWN_B);
    await openForum(b.page);
    await tab(b.page, 'new');
    await b.page.click(`[data-post="${id}"] [data-forum="like"]`);
    await b.page.waitForFunction((pid) => document.querySelector(`[data-post="${pid}"] [data-forum="like"]`)?.getAttribute('aria-pressed') === 'true', id);
    await openPost(b.page, id);
    await b.page.fill('[data-forum="name"]', 'tom');
    await b.page.fill('[data-forum="comment-text"]', 'what a harbour');
    await b.page.click('[data-forum="send"]');
    await b.page.waitForSelector('.lc-forum-comment:has-text("what a harbour")');
    // Liked: counted once on the server.
    expect((await api('GET', `/v1/posts/${id}`)).json).toMatchObject({ likes: 1, comments: 1 });

    await again(a.page);
    await a.page.waitForSelector('[data-ui="forum-badge"]:not([hidden])', { timeout: 20_000 });
    expect(await a.page.textContent('.lc-forum-badge-n')).toBe('2');
    await openForum(a.page);
    expect(await a.page.isHidden('[data-ui="forum-badge"]')).toBe(true);
    await tab(a.page, 'mine');
    expect(await a.page.textContent(`[data-post="${id}"] [data-forum="news"]`)).toBe('+1 ♥ · 1 new comment');
    // Gone for good: the server was told.
    await again(a.page);
    await a.page.waitForTimeout(3000);
    expect(await a.page.isHidden('[data-ui="forum-badge"]')).toBe(true);
  });

  test('while you were away: the poster coming back is told who visited (a visitor with no identity counted once), liked and copied; See my posts opens Mine; told once', async () => {
    const a = await player();
    const id = await postTown(a.page, 'mira', 'come and see');
    await a.page.click('[data-forum="close"]');

    const b = await player('', TOWN_B);
    await openPost(b.page, id);
    for (let i = 0; i < 2; i++) {
      // Back to my town brings the forum back on the post: the second visit is from there.
      await b.page.click('[data-forum="visit"]');
      await b.page.waitForSelector('[data-ui="banner"]:has-text("This is mira\'s town.")');
      await b.page.click('[data-ui="banner"] button:has-text("Back to my town")');
      await b.page.waitForSelector(`[data-forum="post"][data-post="${id}"]`);
    }
    // Visiting made no identity: the visit is counted by the visitor id the game keeps.
    expect(await b.page.evaluate(() => [localStorage.getItem('lc:forum'), /^[0-9a-z]{12}$/.test(localStorage.getItem('lc:visitor') ?? '')])).toEqual([null, true]);
    await b.page.click(`[data-forum="post"][data-post="${id}"] [data-forum="like"]`);
    await b.page.waitForFunction((pid) => document.querySelector(`[data-forum="post"][data-post="${pid}"] [data-forum="like"]`)?.getAttribute('aria-pressed') === 'true', id);

    await again(a.page);
    await a.page.waitForSelector('[data-ui="away"]', { timeout: 20_000 });
    expect(await a.page.textContent('[data-ui="away"] .lc-away-title')).toBe('While you were away');
    expect(await a.page.textContent('[data-away="visits"]')).toBe('1 person visited your town');
    expect(await a.page.textContent('[data-away="likes"]')).toBe('1 like');
    expect(await a.page.isVisible('[data-away="copies"]')).toBe(false);
    await a.page.waitForTimeout(600);
    await a.page.screenshot({ path: path.join(SHOTS, 'away.png') });
    await a.page.click('[data-ui="away"] button:has-text("See my posts")');
    await a.page.waitForSelector('[data-tab="mine"][aria-selected="true"]');
    expect(await a.page.isVisible('[data-ui="away"]')).toBe(false);
    // Told once: the next time, nothing new, no card.
    await again(a.page);
    await a.page.waitForTimeout(3000);
    expect(await a.page.isVisible('[data-ui="away"]')).toBe(false);
  });

  test('a comment with HTML in it shows as the characters typed; nothing runs', async () => {
    const { page, errors } = await player();
    let dialogs = 0;
    page.on('dialog', (d) => {
      dialogs++;
      void d.dismiss();
    });
    const id = await postTown(page, 'eve', '<b>not bold</b>');
    await openPost(page, id);
    const evil = '<img src=x onerror=alert(1)>';
    await page.fill('[data-forum="comment-text"]', evil);
    await page.click('[data-forum="send"]');
    await page.waitForSelector('[data-forum="comments"] .lc-forum-comment');
    expect(await page.textContent('[data-forum="comments"] .lc-forum-said')).toBe(evil);
    expect(await page.textContent(`[data-forum="post"] [data-forum="caption"]`)).toBe('<b>not bold</b>');
    expect(await page.locator('[data-ui="forum-sheet"] img[src="x"], [data-ui="forum-sheet"] b:not(.lc-forum-who)').count()).toBe(0);
    // Seen again from the server, in a fresh look at the post.
    await page.click('[data-forum="back"]');
    await openPost(page, id);
    expect(await page.textContent('[data-forum="comments"] .lc-forum-said')).toBe(evil);
    await page.waitForTimeout(500);
    expect(dialogs).toBe(0);
    expect(pageErrors(errors)).toEqual([]);
  });

  test('Visit, look round, Back to my town: the player\'s own town is exactly as it was, and the forum is back on the post', async () => {
    const poster = await player('', TOWN_B);
    const id = await postTown(poster.page, 'mira', 'come visit');

    const { page, errors } = await player();
    await page.waitForFunction('window.__lc.keeper.current !== null');
    const mine = await worldKey(page);
    const mineId = await keeperCurrent(page);
    await openPost(page, id);
    await page.click('[data-forum="visit"]');
    await page.waitForSelector('[data-ui="banner"]:has-text("This is mira\'s town.")');
    expect(await page.isHidden('[data-ui="forum-sheet"]')).toBe(true);
    const savedDuringVisit = await page.evaluate((k) => localStorage.getItem(k), SAVE_KEY);
    expect(await worldKey(page)).not.toBe(mine);
    await page.mouse.move(400, 300);
    await page.waitForTimeout(1200);
    // Nothing of the visit is written.
    expect(await page.evaluate((k) => localStorage.getItem(k), SAVE_KEY)).toBe(savedDuringVisit);

    await page.click('[data-ui="banner"] button:has-text("Back to my town")');
    await page.waitForSelector(`[data-forum="post"][data-post="${id}"]`);
    expect(await worldKey(page)).toBe(mine);
    expect(await keeperCurrent(page)).toBe(mineId);
    await page.waitForTimeout(1200);
    expect(await page.evaluate((k) => localStorage.getItem(k), SAVE_KEY)).toBe(savedDuringVisit);
    expect(pageErrors(errors)).toEqual([]);
  });

  test('Visit and build: the town is a copy of the player\'s at once (the banner goes, My towns has it, the player\'s own untouched), counted once; posting it says what it was built on', async () => {
    const poster = await player('', TOWN_B);
    const original = await postTown(poster.page, 'mira', 'copy me');

    const { page, errors } = await player();
    await page.waitForFunction('window.__lc.keeper.current !== null');
    const ownId = (await keeperCurrent(page))!;
    const ownSaved = await page.evaluate((k) => localStorage.getItem(k), SAVE_KEY);
    await openPost(page, original);
    expect(await page.locator('[data-forum="post"] [data-forum="copy"]').count()).toBe(0);
    expect(await page.locator('[data-forum="post"] [data-forum="visit"].lc-primary').count()).toBe(1);
    await page.click('[data-forum="visit"]');
    await page.waitForSelector('[data-ui="banner"]:has-text("This is mira\'s town.")');
    // Looking is not copying.
    await page.waitForTimeout(1200);
    expect(await keeperCurrent(page)).toBeNull();
    expect((await page.evaluate('window.__lc.keeper.list()')) as unknown[]).toHaveLength(1);
    const visited = await blockCount(page);
    // The first piece put down: the banner goes and the town is the player's, with the piece in it.
    await build(page);
    await page.waitForSelector('[data-ui="banner"]', { state: 'detached' });
    await page.waitForSelector('.lc-toasts :text("mira\'s town is yours now. It is in My towns.")');
    await page.waitForFunction((own) => window.__lc && (window as unknown as { __lc: { keeper: { current: string | null } } }).__lc.keeper.current !== null && (window as unknown as { __lc: { keeper: { current: string | null } } }).__lc.keeper.current !== own, ownId, { timeout: 20_000 });
    const towns = (await page.evaluate('window.__lc.keeper.list()')) as { id: string; name: string; from?: string; code: string }[];
    expect(towns).toHaveLength(2);
    expect(towns.find((t) => t.id !== ownId)).toMatchObject({ name: "mira's town", from: original });
    expect(await blockCount(page)).toBeGreaterThan(visited);
    expect(towns.find((t) => t.id === ownId)!.code).toBe(ownSaved);
    await expect.poll(async () => (await api('GET', `/v1/posts/${original}`)).json.copies).toBe(1);

    // The same player again, by the banner's Make a copy this time: still one.
    await openPost(page, original);
    await page.click('[data-forum="visit"]');
    await page.click('[data-ui="banner"] button:has-text("Make a copy")');
    await page.waitForSelector('[data-ui="banner"]', { state: 'detached' });
    await page.waitForTimeout(1000);
    expect((await api('GET', `/v1/posts/${original}`)).json.copies).toBe(1);

    // Posting the copy: built on mira's town, a link to the original.
    const copy = await postTown(page, 'tom', 'my take');
    expect((await api('GET', `/v1/posts/${copy}`)).json.parent).toEqual({ id: original, name: 'mira' });
    await openPost(page, copy);
    expect(await page.textContent('[data-forum="post"] [data-forum="parent"]')).toBe("built on mira's town");
    await page.click('[data-forum="post"] [data-forum="parent"]');
    await page.waitForSelector(`[data-forum="post"][data-post="${original}"] [data-forum="say"]`);
    expect(pageErrors(errors)).toEqual([]);
  });

  test('Retake takes a new picture after a few seconds of free camera', async () => {
    const { page } = await player();
    await openForum(page);
    await page.click('[data-forum="post-mine"]');
    await page.waitForSelector('[data-forum="publish"] img[src^="data:image/jpeg"]');
    const first = await page.getAttribute('[data-forum="publish"] img', 'src');
    await page.click('[data-forum="retake"]');
    await page.waitForSelector('[data-forum="retake-chip"]:not([hidden])');
    expect(await page.isHidden('[data-forum="publish"]')).toBe(true);
    await page.evaluate(() => {
      const v = (window as unknown as { __lc: { view: { getCamera(): { yaw: number; zoom: number }; setCamera(c: unknown): void } } }).__lc.view;
      const c = v.getCamera();
      v.setCamera({ ...c, yaw: c.yaw + 50, zoom: c.zoom * 1.6 });
    });
    await page.waitForSelector('[data-forum="retake-chip"]', { state: 'hidden', timeout: 8000 });
    await page.waitForSelector('[data-forum="publish"]');
    const second = await page.getAttribute('[data-forum="publish"] img', 'src');
    expect(second).toMatch(/^data:image\/jpeg/);
    expect(second).not.toBe(first);
  });

  test('fly mode: the camera (P) posts the view from the sky, the picture is the fly eye exactly as drawn (no interface, not the builder camera); Retake flies; after posting it flies on', async () => {
    const { page, errors } = await player();
    type Fly = { phase: string; held: boolean; debug(): { eye: number[] }; testPlace(e: number[], yaw: number, pitch: number): void };
    const fly = (): Promise<{ phase: string; held: boolean; eye: number[] }> =>
      page.evaluate(() => {
        const f = (window as unknown as { __lc: { ui: { fly: Fly } } }).__lc.ui.fly;
        return { phase: f.phase, held: f.held, eye: f.debug().eye };
      });
    await page.evaluate(() => (window as unknown as { __lc: { signals: { hold(p: string): void } } }).__lc.signals.hold('day'));
    await page.keyboard.press('f');
    await page.waitForFunction('window.__lc.ui.fly.phase === "flying"');
    // Low over the water, looking across at the town: a view the builder's camera never shows.
    await page.evaluate(() => (window as unknown as { __lc: { ui: { fly: Fly } } }).__lc.ui.fly.testPlace([10, 11, 36], -62, -20));
    await page.waitForSelector('[data-ui="fly-corner"]:not([hidden]) [data-ui="fly-post"]');
    expect(await page.isVisible('[data-ui="fly-village"]')).toBe(true);
    const eye = (await fly()).eye;

    await page.keyboard.press('p');
    await page.waitForSelector('[data-forum="publish"] img[src^="data:image/jpeg"]');
    // The eye stopped where it was, and stays there while the dialog is open.
    await page.waitForTimeout(400);
    expect(await fly()).toEqual({ phase: 'flying', held: true, eye });
    expect(await page.isHidden('[data-ui="fly-corner"]')).toBe(true);
    const picture = (await page.getAttribute('[data-forum="publish"] img', 'src'))!;

    /** The town alone as the page draws it now (the interface hidden), a PNG. */
    const bare = async (): Promise<Buffer> => {
      const style = await page.addStyleTag({ content: '.lc-ui { visibility: hidden !important; } .lc-forum-back { display: none !important; }' });
      await page.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))));
      const shot = await page.screenshot();
      await style.evaluate((n) => (n as Element).remove());
      return shot;
    };
    /**
     * Mean colour difference (0 to 255) of the picture and the screen's own middle 8:5, cut exactly as the
     * picture is (src/ui/files.ts townPictures), both seen at 320 × 200. `k` below 1 cuts a smaller middle: what a
     * picture drawn wider than the screen (another lens, a farther eye) would match instead.
     */
    const unlike = (shot: Buffer, k = 1): Promise<number> =>
      page.evaluate(
        async ([pic, png, k]) => {
          const load = async (src: string): Promise<HTMLImageElement> => {
            const img = new Image();
            img.src = src;
            await img.decode();
            return img;
          };
          const [a, b] = await Promise.all([load(pic), load(`data:image/png;base64,${png}`)]);
          const W = 320, H = 200;
          const px = (img: HTMLImageElement, cut: number): Uint8ClampedArray => {
            const c = document.createElement('canvas');
            c.width = W;
            c.height = H;
            const g = c.getContext('2d')!;
            g.imageSmoothingQuality = 'high';
            const sw = Math.min(img.width, img.height * 1.6) * cut, sh = sw / 1.6;
            g.drawImage(img, (img.width - sw) / 2, (img.height - sh) / 2, sw, sh, 0, 0, W, H);
            return g.getImageData(0, 0, W, H).data;
          };
          const pa = px(a, 1), pb = px(b, k);
          let sum = 0;
          for (let i = 0; i < pa.length; i += 4) sum += (Math.abs(pa[i]! - pb[i]!) + Math.abs(pa[i + 1]! - pb[i + 1]!) + Math.abs(pa[i + 2]! - pb[i + 2]!)) / 3;
          return sum / (W * H);
        },
        [picture, shot.toString('base64'), k] as const,
      );
    const screen = await bare();
    const asFlown = await unlike(screen);
    // The same picture against a middle cut 5% smaller: what a picture 5% wider than the screen would match.
    const ifWider = await unlike(screen, 0.95);

    // Retake: the dialog steps away and the eye flies for the seconds; then it stops again for the new picture.
    await page.click('[data-forum="retake"]');
    await page.waitForSelector('[data-forum="retake-chip"]:not([hidden])');
    expect((await fly()).held).toBe(false);
    await page.keyboard.down('w');
    await page.waitForTimeout(600);
    await page.keyboard.up('w');
    await page.waitForSelector('[data-forum="retake-chip"]', { state: 'hidden', timeout: 8000 });
    await page.waitForSelector('[data-forum="publish"]');
    const moved = await fly();
    expect(moved.held).toBe(true);
    expect(moved.eye).not.toEqual(eye);
    expect(await page.getAttribute('[data-forum="publish"] img', 'src')).not.toBe(picture);

    const pics = (): number => fs.readdirSync(path.join(dataDir, 'pics')).length;
    const before = fs.existsSync(path.join(dataDir, 'pics')) ? pics() : 0;
    await page.fill('[data-forum="pub-name"]', 'pilot');
    await page.click('[data-forum="pub-post"]');
    // Posted: the forum shuts and the eye flies on from where it stopped; the game's toast says so over the view.
    await page.waitForSelector('[data-ui="forum-sheet"]', { state: 'hidden' });
    await page.waitForSelector('[data-ui="toast"]:has-text("Posted")');
    expect(await fly()).toEqual({ phase: 'flying', held: false, eye: moved.eye });
    await page.waitForSelector('[data-ui="fly-corner"]:not([hidden])');
    expect(pics()).toBe(before + 2);

    // Landed, the builder's camera: the fly picture is nothing like it.
    await page.keyboard.press('Escape');
    await page.waitForFunction('window.__lc.ui.fly.phase === "off"');
    const asBuilt = await unlike(await bare());
    console.log(`fly picture against the screen's middle ${asFlown.toFixed(1)}, a 5% smaller middle ${ifWider.toFixed(1)}, the builder's view ${asBuilt.toFixed(1)}`);
    // Measured: about 4 (the town's life moves on a little), about 20 for 5% off in scale, about 40 for the builder's view.
    expect(asFlown).toBeLessThan(8);
    expect(ifWider).toBeGreaterThan(asFlown * 2.5);
    expect(asBuilt).toBeGreaterThan(asFlown * 4);
    expect(pageErrors(errors)).toEqual([]);
  });

  test('fly mode: Global Village opens over the stopped view, Escape closes it and the eye flies on; a visit from it lands', async () => {
    const { page, errors } = await player();
    await page.keyboard.press('f');
    await page.waitForFunction('window.__lc.ui.fly.phase === "flying"');
    // G: the cursor is captured while flying on a desktop, so the button has a key.
    expect(await page.textContent('[data-ui="fly-hint"]')).toContain('P to post this viewG Global Village');
    await page.keyboard.press('g');
    await page.waitForSelector('[data-ui="forum-sheet"]:not([hidden])');
    expect(await page.evaluate('window.__lc.ui.fly.held')).toBe(true);
    await page.keyboard.press('Escape');
    await page.waitForSelector('[data-ui="forum-sheet"]', { state: 'hidden' });
    expect(await page.evaluate('[window.__lc.ui.fly.phase, window.__lc.ui.fly.held]')).toEqual(['flying', false]);

    // A post of someone else's, visited from the forum opened in flight: landed at once, the visit's banner up.
    const other = await player('', TOWN_B);
    const id = await postTown(other.page, 'tom', 'from the ground');
    await page.click('[data-ui="fly-village"]');
    await openPost(page, id);
    await page.click('[data-forum="visit"]');
    await page.waitForSelector('[data-ui="banner"]:has-text("This is tom\'s town.")');
    expect(await page.evaluate('[window.__lc.ui.fly.phase, window.__lc.view.getEyeCamera()]')).toEqual(['off', null]);
    // Visiting: the camera says why it cannot post.
    await page.keyboard.press('f');
    await page.waitForFunction('window.__lc.ui.fly.phase === "flying"');
    await page.keyboard.press('p');
    await page.waitForSelector('[data-ui="toast"]:has-text("Make a copy first.")');
    expect(await page.evaluate('[window.__lc.ui.fly.held, window.__lc.ui.forum.isOpen]')).toEqual([false, false]);
    expect(pageErrors(errors)).toEqual([]);
  });

  test('the dev preview (no forum): the camera opens Post with the fly picture, its button says nothing is sent and nothing is; Global Village cannot be reached', async () => {
    const { page, errors } = await app.open(`/?forum=preview&dots=off#t=${TOWN_A}`);
    await page.waitForFunction('window.__lc?.ui?.fly !== undefined');
    expect(await page.isHidden('[data-ui="forum-card"]')).toBe(true);
    await page.keyboard.press('f');
    await page.waitForFunction('window.__lc.ui.fly.phase === "flying"');
    await page.waitForSelector('[data-ui="fly-corner"]:not([hidden]) [data-ui="fly-post"]');
    await page.keyboard.press('p');
    await page.waitForSelector('[data-forum="publish"] img[src^="data:image/jpeg"]');
    expect(await page.textContent('[data-forum="pub-post"]')).toBe('Post (preview: not sent)');
    const sent: string[] = [];
    page.on('request', (r) => void (r.method() !== 'GET' && sent.push(r.url())));
    await page.click('[data-forum="pub-post"]');
    await page.waitForSelector('[data-ui="toast"]:has-text("Preview: nothing was sent.")');
    expect(await page.evaluate('[window.__lc.ui.fly.phase, window.__lc.ui.fly.held]')).toEqual(['flying', false]);
    expect(sent).toEqual([]);
    await page.click('[data-ui="fly-village"]');
    await page.waitForSelector(`[data-ui="toast"]:has-text("Global Village can't be reached right now.")`);
    expect(await page.evaluate('[window.__lc.ui.fly.held, window.__lc.ui.forum]')).toEqual([false, null]);
    expect(pageErrors(errors)).toEqual([]);
  });

  test('the server stopped: the forum says it cannot be reached, Try again works once it is back, and the game plays on', async () => {
    const { page, errors } = await player();
    await openForum(page);
    await page.waitForSelector('[data-forum="grid"] [data-post], [data-forum="grid"] [data-forum="empty"]');
    await page.click('[data-forum="close"]');
    const port = forum.port;
    await forum.close();
    try {
      await openForum(page);
      await page.waitForSelector('[data-forum="unreachable"]', { timeout: 15_000 });
      expect(await page.textContent('[data-forum="unreachable"]')).toContain("Global Village can't be reached right now.");
    } finally {
      forum = await startForum({ ...options(), port });
    }
    await page.click('[data-forum="retry"]');
    await page.waitForSelector('[data-forum="grid"] [data-post]');
    await page.click('[data-forum="close"]');
    const before = await blockCount(page);
    await build(page);
    expect(await blockCount(page)).toBeGreaterThan(before);
    // No message outside the forum about it.
    expect(await page.locator('.lc-ui > .lc-toasts [data-ui="toast"]:has-text("reached")').count()).toBe(0);
    expect(pageErrors(errors)).toEqual([]);
  });

  test('?post=<id> opens a visit with its banner and leaves the address; a gone id says so and leaves the player home', async () => {
    const poster = await player('', TOWN_B);
    const id = await postTown(poster.page, 'mira', 'by link');

    const { page, errors } = await player(`&post=${id}`);
    await page.waitForSelector('[data-ui="banner"]:has-text("This is mira\'s town.")', { timeout: 20_000 });
    expect(page.url()).not.toContain('post=');

    const gone = await player('&post=zzzzzzzzzz&seed=11&gen=1', null);
    await gone.page.waitForSelector('[data-ui="toast"]:has-text("That town is gone.")', { timeout: 20_000 });
    expect(await gone.page.evaluate('window.__lc.world().seed')).toBe(11);
    expect(await gone.page.locator('[data-ui="banner"]').count()).toBe(0);
    expect(pageErrors([...errors, ...gone.errors])).toEqual([]);
  });

  test('a player with no town of their own visits, presses Back, and has their fresh island', async () => {
    const poster = await player('', TOWN_B);
    const id = await postTown(poster.page, 'mira', 'for a newcomer');
    const { page } = await player('&seed=13&gen=1', null);
    const fresh = await worldKey(page);
    expect(await keeperCurrent(page)).toBeNull();
    await openPost(page, id);
    await page.click('[data-forum="visit"]');
    await page.waitForSelector('[data-ui="banner"]:has-text("Back to my town")');
    expect(await worldKey(page)).not.toBe(fresh);
    await page.click('[data-ui="banner"] button:has-text("Back to my town")');
    await page.waitForSelector(`[data-forum="post"][data-post="${id}"]`);
    expect(await worldKey(page)).toBe(fresh);
    expect(await page.evaluate('window.__lc.world().seed')).toBe(13);
  });

  test('visiting while a town is growing: the growth does not carry into the town visited; no tutorial hand and no first-visit note there; a town set growing in the visit makes it a copy', async () => {
    const poster = await player('', TOWN_B);
    const id = await postTown(poster.page, 'mira', 'look, do not grow');
    const theirs = await worldKey(poster.page);

    // A first visit: a town starts growing by itself on the new player's island. The tutorial hand is on.
    const { page, errors } = await player('&seed=7&tutorial=on', null, { welcome: true });
    await page.waitForFunction('window.__lc.ui.growth.active', null, { timeout: 30_000 });
    await openPost(page, id);
    await page.click('[data-forum="visit"]');
    await page.waitForSelector('[data-ui="banner"]:has-text("This is mira\'s town.")');
    // The town on screen is the post's, block for block, and stays so.
    expect(await page.evaluate('window.__lc.ui.growth.active')).toBe(false);
    expect(await worldKey(page)).toBe(theirs);
    await page.waitForTimeout(6000);
    expect(await worldKey(page)).toBe(theirs);
    expect(await page.evaluate('window.__lc.ui.debug().tutorial.showing')).toBe(false);
    expect(await page.locator('[data-ui="welcome"]').isVisible()).toBe(false);

    // The player sets a town growing in the town they are visiting: from its first piece the town is a copy
    // of theirs (the banner goes), and their own, the one that had been growing, is in My towns, whole.
    await page.evaluate(`(() => { const w = window.__lc.world(); const edits = []; for (let x = 2; x < 40 && edits.length < 400; x++) for (let z = 2; z < 40 && edits.length < 400; z++) edits.push({ type: 'placeFloor', cell: x | (z << 6) | (1 << 12), floor: 'path' }); window.__lc.ui.growth.start(edits); })()`);
    expect(await page.evaluate('window.__lc.ui.growth.active')).toBe(true);
    await page.waitForSelector('[data-ui="banner"]', { state: 'detached' });
    await page.waitForFunction('window.__lc.keeper.current !== null', null, { timeout: 20_000 });
    expect(await worldKey(page)).not.toBe(theirs);
    await expect.poll(async () => ((await page.evaluate('window.__lc.keeper.list()')) as { name: string; from?: string }[]).map((t) => t.from ?? null).sort()).toEqual([id, null].sort());
    expect(pageErrors(errors)).toEqual([]);
  });

  test('after ten pieces put down by hand: "Nice town! Share it with Global Village?", once a town; Post my town opens the dialog; a new island asks again', async () => {
    const { page, errors } = await player('&seed=13&gen=1', null);
    const box = page.viewportSize()!;
    /** Clicks about the middle of the window until `n` more pieces are down. */
    const place = async (n: number): Promise<void> => {
      const start = (await page.evaluate('window.__lc.world().nextSeq')) as number;
      for (let i = 0; i < 60 && ((await page.evaluate('window.__lc.world().nextSeq')) as number) - start < n; i++) {
        await page.mouse.click(box.width / 2 + ((i % 6) - 3) * 34, box.height / 2 + (Math.floor(i / 6) - 2) * 26);
        await page.waitForTimeout(60);
      }
      expect(((await page.evaluate('window.__lc.world().nextSeq')) as number) - start).toBeGreaterThanOrEqual(n);
    };
    await place(9);
    expect(await page.locator('[data-ui="banner"]:has-text("Nice town!")').count()).toBe(0);
    await place(1);
    await page.waitForSelector('[data-ui="banner"]:has-text("Nice town! Share it with Global Village?")');
    await page.click('[data-ui="banner"] button:has-text("Post my town")');
    await page.waitForSelector('[data-forum="pub-caption"]');
    await page.click('[data-forum="pub-cancel"]');
    await page.keyboard.press('Escape');
    // Once a town: not again after more pieces, nor on the next visit to the same town.
    await place(3);
    expect(await page.locator('[data-ui="banner"]:has-text("Nice town!")').count()).toBe(0);
    await again(page);
    await place(11);
    expect(await page.locator('[data-ui="banner"]:has-text("Nice town!")').count()).toBe(0);
    // A new island is a new town: it asks again after its own ten pieces.
    await again(page, '&seed=14&gen=1');
    await place(9);
    expect(await page.locator('[data-ui="banner"]:has-text("Nice town!")').count()).toBe(0);
    await place(1);
    await page.waitForSelector('[data-ui="banner"]:has-text("Nice town! Share it with Global Village?")');
    expect(pageErrors(errors)).toEqual([]);
  });

  test('deleting one\'s own comment and one\'s own post', async () => {
    const { page } = await player();
    const id = await postTown(page, 'mira', 'soon gone');
    await openPost(page, id);
    await page.fill('[data-forum="comment-text"]', 'a note to self');
    await page.click('[data-forum="send"]');
    await page.waitForSelector('.lc-forum-comment:has-text("a note to self")');
    await page.click('.lc-forum-comment [data-forum="comment-delete"]');
    await page.waitForSelector('.lc-forum-comment', { state: 'detached' });
    expect((await api('GET', `/v1/posts/${id}`)).json.comments).toBe(0);
    await page.click('[data-forum="post"] [data-forum="delete"]');
    await page.click('[data-forum="delete-yes"]');
    await page.waitForSelector('[data-forum="post"]', { state: 'detached' });
    expect(await grid(page).locator(`[data-post="${id}"]`).count()).toBe(0);
    expect((await api('GET', `/v1/posts/${id}`)).status).toBe(404);
  });

  test('the forum over the game: its banner and messages wait under it; scrolling the sheet leaves the camera alone', async () => {
    const { page } = await player();
    await page.evaluate(() => (window as unknown as { __lc: { ui: { feedback: { banner(t: string, b: unknown[]): void } } } }).__lc.ui.feedback.banner('A banner of the game', []));
    await openForum(page);
    await page.waitForSelector('[data-forum="grid"] [data-post]');
    expect(await page.isVisible('[data-ui="banner"]:has-text("A banner of the game")')).toBe(false);
    const cam = JSON.stringify(await page.evaluate('window.__lc.view.getCamera()'));
    const box = (await grid(page).boundingBox())!;
    await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
    await page.mouse.wheel(0, 600);
    await page.mouse.wheel(0, -300);
    await page.waitForTimeout(300);
    expect(JSON.stringify(await page.evaluate('window.__lc.view.getCamera()'))).toBe(cam);
    await page.click('[data-forum="close"]');
    expect(await page.isVisible('[data-ui="banner"]:has-text("A banner of the game")')).toBe(true);
  });

  for (const lang of ['zh', 'fr', 'de'] as const) {
    test(`a 375 px phone in ${lang}: the button, the feed, a post and Post my town, nothing clipped or overlapping`, async () => {
      const phone = { width: 375, height: 740, scale: 2, hasTouch: true, isMobile: true };
      const { page, errors } = await player(`&lang=${lang}`, TOWN_A, phone);
      /** Every visible element under `root` lies inside the window, and no text overflows its box. */
      const fits = (root: string) =>
        page.evaluate((sel) => {
          const bad: string[] = [];
          for (const e of document.querySelectorAll<HTMLElement>(`${sel}, ${sel} *`)) {
            const r = e.getBoundingClientRect();
            if (r.width === 0 || r.height === 0 || getComputedStyle(e).visibility === 'hidden') continue;
            // Inside a scrolled list, only what is in view counts.
            if (r.bottom < 0 || r.top > window.innerHeight) continue;
            if (r.left < -0.5 || r.right > window.innerWidth + 0.5) bad.push(`${e.className || e.tagName} outside: ${Math.round(r.left)}..${Math.round(r.right)}`);
            const clipsText = e.matches('button, .lc-forum-tab, h2, label, .lc-text-btn') && e.scrollWidth > e.clientWidth + 1;
            if (clipsText) bad.push(`${e.className || e.tagName} clips "${e.textContent}"`);
          }
          return bad;
        }, root);
      const overlap = (a: string, b: string) =>
        page.evaluate(
          ([x, y]) => {
            const r1 = document.querySelector(x!)!.getBoundingClientRect(), r2 = document.querySelector(y!)!.getBoundingClientRect();
            return r1.left < r2.right && r2.left < r1.right && r1.top < r2.bottom && r2.top < r1.bottom;
          },
          [a, b],
        );

      expect(await fits('[data-ui="forum-card"]')).toEqual([]);
      expect(await overlap('[data-ui="forum-card"]', '.lc-corner-right')).toBe(false);
      expect(await overlap('[data-ui="forum-card"]', '.lc-corner-left')).toBe(false);
      const box = (await page.locator('[data-ui="forum"]').boundingBox())!;
      expect(box.width).toBeGreaterThanOrEqual(44);
      expect(box.height).toBeGreaterThanOrEqual(44);
      await page.screenshot({ path: path.join(SHOTS, `e2e-${lang}-button.png`) });

      await page.tap('[data-ui="forum"]');
      await page.waitForSelector('[data-forum="grid"] [data-post]');
      await page.waitForTimeout(500);
      expect(await fits('[data-forum="sheet"]')).toEqual([]);
      await page.screenshot({ path: path.join(SHOTS, `e2e-${lang}-feed.png`) });

      const first = (await grid(page).locator('[data-post]').first().getAttribute('data-post'))!;
      await page.tap(`[data-post="${first}"] .lc-forum-pic`);
      await page.waitForSelector('[data-forum="post"] [data-forum="say"]');
      await page.waitForTimeout(500);
      expect(await fits('[data-forum="post"]')).toEqual([]);
      await page.screenshot({ path: path.join(SHOTS, `e2e-${lang}-post.png`) });
      // The box to write in, focused: it and Send are in sight.
      await page.tap('[data-forum="comment-text"]');
      await page.waitForTimeout(500);
      for (const sel of ['[data-forum="comment-text"]', '[data-forum="send"]']) {
        const r = (await page.locator(sel).boundingBox())!;
        const vv = (await page.evaluate('({ top: visualViewport.offsetTop, height: visualViewport.height })')) as { top: number; height: number };
        expect(r.y).toBeGreaterThanOrEqual(vv.top);
        expect(r.y + r.height).toBeLessThanOrEqual(vv.top + vv.height + 0.5);
      }
      await page.tap('[data-forum="back"]');

      await page.tap('[data-forum="post-mine"]');
      await page.waitForSelector('[data-forum="publish"] img[src^="data:image/jpeg"]');
      await page.waitForTimeout(400);
      expect(await fits('[data-forum="publish"]')).toEqual([]);
      await page.screenshot({ path: path.join(SHOTS, `e2e-${lang}-publish.png`) });
      expect(pageErrors(errors)).toEqual([]);
    });
  }
});
