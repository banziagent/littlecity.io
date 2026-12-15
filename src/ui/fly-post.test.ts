// Posting from fly mode: what the camera (and P) and Global Village do in each fly phase, and when the eye
// stops and flies on (src/ui/fly-post.ts).

import { describe, expect, test } from 'vitest';
import type { FlyPhase } from './fly';
import { createFlyPost, flyButtonsShown, flyPress, type FlyPostDeps } from './fly-post';

const PHASES: FlyPhase[] = ['off', 'in', 'flying', 'out'];

describe('a press in each phase', () => {
  test('only while flying, not held, with nothing open: the camera posts, Global Village opens', () => {
    for (const phase of PHASES) {
      for (const held of [false, true]) {
        for (const forumOpen of [false, true]) {
          const free = phase === 'flying' && !held && !forumOpen;
          expect(flyPress({ phase, held, forumOpen }, 'camera')).toBe(free ? 'post' : null);
          expect(flyPress({ phase, held, forumOpen }, 'village')).toBe(free ? 'village' : null);
        }
      }
    }
  });

  test('the buttons are on screen on the way in and while flying, never held, with the forum over them, or on the way out', () => {
    expect(flyButtonsShown({ phase: 'off', held: false, forumOpen: false })).toBe(false);
    expect(flyButtonsShown({ phase: 'in', held: false, forumOpen: false })).toBe(true);
    expect(flyButtonsShown({ phase: 'flying', held: false, forumOpen: false })).toBe(true);
    expect(flyButtonsShown({ phase: 'flying', held: true, forumOpen: false })).toBe(false);
    // A retake: flying freely again, the forum still open under its chip.
    expect(flyButtonsShown({ phase: 'flying', held: false, forumOpen: true })).toBe(false);
    expect(flyButtonsShown({ phase: 'out', held: false, forumOpen: false })).toBe(false);
  });
});

/** Fly mode, the forum and the game's toast, as plain records of what was asked. */
function rig(start: { phase?: FlyPhase; visiting?: boolean; opens?: boolean } = {}) {
  const log: string[] = [];
  const fly = {
    phase: start.phase ?? ('flying' as FlyPhase),
    held: false,
    hold() {
      if (this.phase !== 'flying') return;
      this.held = true;
      log.push('hold');
    },
    resume(opts: { lock?: boolean } = {}) {
      if (!this.held) return;
      this.held = false;
      log.push(opts.lock ? 'resume+lock' : 'resume');
    },
  };
  let open = false;
  const opening = (what: string) => (): Promise<boolean> => {
    log.push(what);
    open = start.opens ?? true;
    return Promise.resolve(open);
  };
  const deps: FlyPostDeps = {
    fly,
    forumOpen: () => open,
    visiting: () => start.visiting ?? false,
    say: (text) => log.push(`say: ${text}`),
    openForum: opening('forum'),
    publish: opening('publish'),
    track: (event) => log.push(`track: ${event}`),
  };
  const close = (): void => {
    open = false;
    post.forumChanged(false);
  };
  const post = createFlyPost(deps);
  return { post, fly, log, close, setOpen: (o: boolean) => void (open = o) };
}

describe('the camera and Global Village while flying', () => {
  test('the camera: counted, the eye stops, the Post dialog opens; closing it flies on', async () => {
    const r = rig();
    r.post.press('camera');
    await Promise.resolve();
    expect(r.log).toEqual(['track: fly_post_opened', 'hold', 'publish']);
    expect(r.fly.held).toBe(true);
    // Pressed again while the dialog is open: nothing.
    r.post.press('camera');
    expect(r.log).toHaveLength(3);
    r.close();
    expect(r.fly.held).toBe(false);
    expect(r.log.at(-1)).toBe('resume');
  });

  test('Global Village: the eye stops, the forum opens over the view; closed, it flies on', () => {
    const r = rig();
    r.post.press('village');
    expect(r.log).toEqual(['hold', 'forum']);
    r.close();
    expect(r.log).toEqual(['hold', 'forum', 'resume']);
  });

  test('Retake flies freely (the cursor taken back from the click) and stops again for the picture', () => {
    const r = rig();
    r.post.press('camera');
    r.post.retaking(true);
    expect(r.fly.held).toBe(false);
    expect(r.log.at(-1)).toBe('resume+lock');
    r.post.retaking(false);
    expect(r.fly.held).toBe(true);
    expect(r.log.at(-1)).toBe('hold');
  });

  test('a town being visited cannot be posted: the usual line, and the eye flies on', () => {
    const r = rig({ visiting: true });
    r.post.press('camera');
    expect(r.log).toEqual(['track: fly_post_opened', 'say: Make a copy first.']);
    expect(r.fly.held).toBe(false);
  });

  test('the forum could not be loaded (offline): the eye flies on', async () => {
    const r = rig({ opens: false });
    r.post.press('village');
    await Promise.resolve();
    await Promise.resolve();
    expect(r.fly.held).toBe(false);
    expect(r.log).toEqual(['hold', 'forum', 'resume']);
  });

  test('not flying (on the way in, out, or off): the presses do nothing, and nothing stops', () => {
    for (const phase of ['off', 'in', 'out'] as const) {
      const r = rig({ phase });
      r.post.press('camera');
      r.post.press('village');
      r.post.retaking(true);
      r.post.forumChanged(false);
      expect(r.log).toEqual([]);
    }
  });
});
