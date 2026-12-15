// Posting from fly mode (Derek, 1.1: "in fly mode you should still see Global Village and be able to post
// your POV from fly mode, so you get much more interesting pictures"). Owner: Interface.
//
// While flying, two round buttons stay at the top right: Global Village and a camera, "Post this view" (P on
// a keyboard). Either stops the eye where it is (fly mode's `held`: nothing drifts, the cursor is let go) and
// opens over the frozen view: the forum, or the Post dialog with the picture taken from the fly eye exactly as
// on screen (the picture is the canvas: no interface is ever in it). Retake flies freely for its three seconds
// and stops again; closing whatever is open flies on from the same eye. Visiting a town from the forum
// lands at once (src/app/main.ts, visitPost).
//
// This file is the decisions, with no DOM: what a press does in each fly phase, and when the eye stops and
// goes. The buttons are made in ./interface.ts.

import { t } from '@/i18n';
import type { FlyMode, FlyPhase } from './fly';

export type FlyPress = 'camera' | 'village';

/** Where fly mode is, as the buttons see it. */
export interface FlySeen {
  phase: FlyPhase;
  /** Stopped where it is (something open over the view). */
  held: boolean;
  /** Global Village (the forum, a post, the Post dialog, a retake) is open. */
  forumOpen: boolean;
}

/** What a press of the camera (or P) or of Global Village does: post this view, open the forum, or nothing. */
export function flyPress(at: FlySeen, press: FlyPress): 'post' | 'village' | null {
  // On the way in or out, held, or with the forum already over the view (a retake under way): nothing.
  if (at.phase !== 'flying' || at.held || at.forumOpen) return null;
  return press === 'camera' ? 'post' : 'village';
}

/** The two buttons are on screen: on the way in and while flying, not while something is open over them, not on the way out. */
export function flyButtonsShown(at: FlySeen): boolean {
  return (at.phase === 'in' || at.phase === 'flying') && !at.held && !at.forumOpen;
}

export interface FlyPostDeps {
  fly: Pick<FlyMode, 'phase' | 'held' | 'hold' | 'resume'>;
  forumOpen(): boolean;
  /** Someone's town is being visited: it cannot be posted ("Make a copy first."). */
  visiting(): boolean;
  /** The game's toast. */
  say(text: string): void;
  /** Opens Global Village; true once it is open (false: its code could not be fetched). */
  openForum(): Promise<boolean>;
  /** Opens the Post dialog for the town on screen; true once it is open. */
  publish(): Promise<boolean>;
  track(event: string): void;
}

export interface FlyPost {
  press(which: FlyPress): void;
  /** Global Village opened or closed: closed, the eye flies on. */
  forumChanged(open: boolean): void;
  /** Retake's three seconds began (true: fly freely, the cursor taken back, as this comes from the click) or ended (stop again, for the picture). */
  retaking(on: boolean): void;
}

export function createFlyPost(d: FlyPostDeps): FlyPost {
  const seen = (): FlySeen => ({ phase: d.fly.phase, held: d.fly.held, forumOpen: d.forumOpen() });
  return {
    press(which) {
      const act = flyPress(seen(), which);
      if (!act) return;
      if (act === 'post') {
        d.track('fly_post_opened');
        // As Post my town says it from the forum: the game's usual line, and on flying.
        if (d.visiting()) return d.say(t('Make a copy first.'));
      }
      d.fly.hold();
      void (act === 'post' ? d.publish() : d.openForum()).then((opened) => {
        if (!opened && !d.forumOpen()) d.fly.resume();
      });
    },
    forumChanged(open) {
      if (!open && d.fly.phase === 'flying') d.fly.resume();
    },
    retaking(on) {
      if (d.fly.phase !== 'flying') return;
      if (on) d.fly.resume({ lock: true });
      else d.fly.hold();
    },
  };
}
