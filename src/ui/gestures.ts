// Reading the pointer (design section 7, "Actions"). Owner: Interface.
//
//   Action          Mouse / trackpad                 Touch
//   use the tool    click (within 5 px)              tap (within 10 px, lifted before the long press)
//   erase           right click                      long press 450 ms (a ring fills under the finger)
//   orbit           left drag                        two-finger twist (turn); two fingers up or down together (tilt)
//   pan             right drag                       one-finger drag, or two fingers moving
//   zoom            scroll or pinch                  pinch
//   paint a run     Shift + drag                     (not in v1)
//   shape the land  drag (Raise, Dig, Level held)    one-finger drag (Raise, Dig, Level held)
//   pick up, throw  press on it, drag, let go (Hand)  the same, one finger (Hand)
//
// While a land tool is held (sink.dragPaints), a plain drag that starts on
// the land paints a stroke instead of turning the camera: the drag shapes
// the ground, as the tool promises. A drag that starts on the sea or beside
// the island still orbits (pans, by touch); Shift-drag paints from anywhere;
// right drag pans. A click or tap is still a click.
//
// Touch follows the phone map and city-builder habit: one finger slides the
// picture; two fingers pinch to zoom, twist to turn and slide together to pan,
// or, moved up or down side by side, tilt. Which of the two the fingers mean is
// chosen once, after both have moved a little (INPUT.twoFingerSlop), and the
// twist only starts turning past INPUT.twistStart, so a plain pinch never spins.
//
// createGestures() is the recogniser: it is fed plain pointer samples and
// calls a sink with what they mean. It knows nothing about the DOM or the
// town, so it is tested with made-up samples and a made-up clock.
// attachPointer() (./pointer.ts) feeds it from real pointer events.

import { INPUT } from '@/style/input';

export interface PointerSample {
  /** Pointer id: one per finger; the mouse always has the same one. */
  id: number;
  type: 'mouse' | 'touch';
  /** CSS pixels from the canvas's top-left. */
  x: number;
  y: number;
  /** Which button went down or up: 0 left, 1 middle, 2 right. Ignored for touch. */
  button: number;
  shift: boolean;
  /** Milliseconds, from any steady clock (event.timeStamp). */
  t: number;
}

/** What the gestures mean. Positions are CSS pixels from the canvas's top-left. */
export interface GestureSink {
  /** A click or a tap: use the selected tool here. */
  use(x: number, y: number): void;
  /** A right click or a long press: erase here. */
  erase(x: number, y: number): void;
  /** Dragged by this many pixels: turn the camera. */
  orbit(dx: number, dy: number): void;
  /**
   * A touch drag ended while still moving: the picture slides on at `vx`, `vy` pixels and turns on at
   * `turn` degrees per millisecond, slowing to a stop (the receiver runs the glide). `turned`: the gesture
   * turned the town at all (so it may settle on a straight view). Called at the end of every touch drag
   * that panned or turned, with zeros when the fingers had stopped.
   */
  fling?(vx: number, vy: number, turn: number, turned: boolean): void;
  /**
   * Two fingers twisted by this many degrees, clockwise on the screen positive: turn the town with them.
   * Without it a twist does nothing.
   */
  rotate?(degrees: number): void;
  /**
   * A finger is held still here and erases in `ms` milliseconds unless it lifts or moves first (a ring
   * fills under it); null when that press ended, by erasing or not.
   */
  holding?(at: { x: number; y: number; ms: number } | null): void;
  /** Dragged by this many pixels: slide the picture. */
  pan(dx: number, dy: number): void;
  /** Zoom by a factor about a point. */
  zoom(factor: number, x: number, y: number): void;
  /**
   * A plain scroll (no Ctrl or ⌘, not a pinch) of `dy` pixels here; `notch`
   * when the wheel reported lines or pages. Return true to take it (it then
   * does not zoom): held length uses it (design section 7).
   */
  scroll?(dy: number, notch: boolean, x: number, y: number): boolean;
  /** The mouse rests here with no button down (never called for touch). */
  hover(x: number, y: number): void;
  /** The mouse left, or started doing something else. */
  hoverEnd(): void;
  /** Shift + press with the mouse. Return false to decline; the drag then orbits as usual. */
  runStart(x: number, y: number): boolean;
  /**
   * True while a plain drag (no Shift; one finger on touch) should paint a run: the land tools. The
   * run starts once the pointer has moved past the click slop, from where it went down.
   */
  dragPaints?(x: number, y: number): boolean;
  runMove(x: number, y: number): void;
  runEnd(): void;
  /** A drag (orbit or pan) began or ended; for the cursor. */
  dragging?(on: boolean): void;
  /**
   * A press (left button, or one finger) here: return true to take it at once as a run (the Mischief
   * drawer's Hand picks up what is under it). The run then follows the pointer until it lifts (runMove,
   * runEnd), even with no movement. Declined, the press is read as usual.
   */
  grab?(x: number, y: number): boolean;
}

/** Timers, so a test can own the clock. */
export interface Scheduler {
  set(fn: () => void, ms: number): unknown;
  clear(handle: unknown): void;
}

const realTimers: Scheduler = {
  set: (fn, ms) => setTimeout(fn, ms),
  clear: (handle) => clearTimeout(handle as ReturnType<typeof setTimeout>),
};

export interface Gestures {
  down(p: PointerSample): void;
  move(p: PointerSample): void;
  up(p: PointerSample): void;
  /** The system took the pointer away (a call came in, the page scrolled): nothing is used or erased. */
  cancel(p: PointerSample): void;
  /** The mouse left the canvas. */
  leave(): void;
  /** Lets go of everything (the window lost focus). */
  reset(): void;
}

/** A fling reads its speed over at least this many milliseconds, and is never faster than these (px/ms, deg/ms). */
const FLING_SPAN_MS = 12;
const FLING_MAX_SPEED = 5;
const FLING_MAX_TURN = 0.6;

type MouseMode = 'idle' | 'press' | 'orbit' | 'pan' | 'run';
/** two: two fingers down, not yet moved enough to say what they mean; pinch: pan, zoom and turn; tilt: up or down together. */
type TouchMode = 'idle' | 'press' | 'pan' | 'two' | 'pinch' | 'tilt' | 'spent' | 'run';

interface Finger {
  x: number;
  y: number;
}

export function createGestures(sink: GestureSink, scheduler: Scheduler = realTimers): Gestures {
  // ── mouse ──
  let mouse: MouseMode = 'idle';
  let mouseButton = 0;
  let startX = 0, startY = 0, lastX = 0, lastY = 0;

  // ── touch ──
  let touch: TouchMode = 'idle';
  const fingers = new Map<number, Finger>();
  let pressTimer: unknown = null;
  /** When the one finger went down: a pan's fling counts from there (the slop it moved through included). */
  let pressAt = 0;
  let lastCx = 0, lastCy = 0, lastSpread = 0, lastAngle = 0;
  /** Two fingers: where they started (to choose pinch or tilt), and how far they have twisted (before the turn starts). */
  let twoStart: { cx: number; cy: number; spread: number; angle: number; a: Finger; b: Finger } | null = null;
  let twisted = 0;
  let turning = false;
  /** Recent movement of the picture by touch, for the fling: where the pan and the turn had got to, when. */
  let trail: { t: number; x: number; y: number; a: number }[] = [];
  let trailX = 0, trailY = 0, trailA = 0;
  const track = (t: number, dx: number, dy: number, da: number): void => {
    trailX += dx;
    trailY += dy;
    trailA += da;
    trail.push({ t, x: trailX, y: trailY, a: trailA });
    while (trail.length > 2 && t - trail[0]!.t > INPUT.flingWindowMs) trail.shift();
  };
  const startTrail = (t: number): void => {
    trail = [{ t, x: 0, y: 0, a: 0 }];
    trailX = trailY = trailA = 0;
  };
  /** The drag ended at time t: fling with the speed of its last moments (none if the fingers had stopped). */
  const fling = (t: number): void => {
    const last = trail.at(-1), first = trail[0];
    let vx = 0, vy = 0, va = 0;
    // Too short a span to read a speed from (events bunched together) is no fling.
    if (last && first && last.t - first.t >= FLING_SPAN_MS && t - last.t <= INPUT.flingStillMs) {
      const dt = last.t - first.t;
      vx = (last.x - first.x) / dt;
      vy = (last.y - first.y) / dt;
      va = (last.a - first.a) / dt;
      const speed = Math.hypot(vx, vy);
      if (speed < INPUT.flingMinSpeed) vx = vy = 0;
      else if (speed > FLING_MAX_SPEED) [vx, vy] = [(vx / speed) * FLING_MAX_SPEED, (vy / speed) * FLING_MAX_SPEED];
      if (Math.abs(va) < INPUT.flingMinTurn) va = 0;
      va = Math.max(-FLING_MAX_TURN, Math.min(FLING_MAX_TURN, va));
    }
    sink.fling?.(vx, vy, va, turning);
    trail = [];
  };

  const setDragging = (on: boolean): void => sink.dragging?.(on);

  const cancelPress = (): void => {
    if (pressTimer === null) return;
    scheduler.clear(pressTimer);
    pressTimer = null;
    sink.holding?.(null);
  };

  const twoFingers = (): { cx: number; cy: number; spread: number; angle: number; a: Finger; b: Finger } => {
    const [a, b] = [...fingers.values()] as [Finger, Finger];
    return {
      cx: (a.x + b.x) / 2,
      cy: (a.y + b.y) / 2,
      spread: Math.hypot(a.x - b.x, a.y - b.y),
      angle: (Math.atan2(b.y - a.y, b.x - a.x) * 180) / Math.PI,
      a: { ...a },
      b: { ...b },
    };
  };
  /** The smallest turn from one angle to another, in degrees (−180 … 180). */
  const turnBetween = (from: number, to: number): number => ((((to - from) % 360) + 540) % 360) - 180;
  /** Ends a camera drag by touch (for the cursor). */
  const touchDragging = (): boolean => touch === 'pan' || touch === 'two' || touch === 'pinch' || touch === 'tilt';

  /**
   * What two fingers mean, once they have moved: tilt when, side by side, both went the same way up or
   * down; otherwise pinch (pan, zoom, turn). Fingers report one at a time, so this waits until both have
   * moved, unless one alone has gone a long way (a pinch with the other finger still); null: wait.
   */
  const chooseTwo = (g: ReturnType<typeof twoFingers>): TouchMode | null => {
    const s = twoStart!;
    const ax = g.a.x - s.a.x, ay = g.a.y - s.a.y, bx = g.b.x - s.b.x, by = g.b.y - s.b.y;
    const ma = Math.hypot(ax, ay), mb = Math.hypot(bx, by);
    const slop = INPUT.twoFingerSlop;
    if (Math.min(ma, mb) < slop / 2) return ma + mb > 3 * slop ? 'pinch' : null;
    const sideBySide = Math.abs(s.b.y - s.a.y) < Math.abs(s.b.x - s.a.x);
    const together = Math.sign(ay) === Math.sign(by) && Math.abs(ay) > 2 * Math.abs(ax) && Math.abs(by) > 2 * Math.abs(bx);
    return sideBySide && together ? 'tilt' : 'pinch';
  };

  const touchDown = (p: PointerSample): void => {
    fingers.set(p.id, { x: p.x, y: p.y });
    if (fingers.size === 1 && touch === 'idle' && sink.grab?.(p.x, p.y)) {
      startX = lastX = p.x;
      startY = lastY = p.y;
      touch = 'run';
      return;
    }
    if (fingers.size === 1 && touch === 'idle') {
      touch = 'press';
      startX = lastX = p.x;
      startY = lastY = p.y;
      pressAt = p.t;
      cancelPress();
      pressTimer = scheduler.set(() => {
        pressTimer = null;
        sink.holding?.(null);
        if (touch !== 'press') return;
        // Held still long enough: erase, and the lift that follows does nothing.
        touch = 'spent';
        sink.erase(startX, startY);
      }, INPUT.longPressMs);
      sink.holding?.({ x: p.x, y: p.y, ms: INPUT.longPressMs });
      return;
    }
    cancelPress();
    if (touch === 'run') sink.runEnd();
    if (fingers.size === 2 && touch !== 'spent') {
      if (touch === 'pan') setDragging(false);
      touch = 'two';
      const g = twoFingers();
      twoStart = g;
      twisted = 0;
      turning = false;
      startTrail(p.t);
      lastCx = g.cx;
      lastCy = g.cy;
      lastSpread = g.spread;
      lastAngle = g.angle;
      setDragging(true);
      return;
    }
    // A third finger, or a finger added after the gesture was used up: wait for all of them to lift.
    if (touchDragging()) setDragging(false);
    touch = 'spent';
  };

  const touchMove = (p: PointerSample): void => {
    const finger = fingers.get(p.id);
    if (!finger) return;
    finger.x = p.x;
    finger.y = p.y;
    if (touch === 'run') {
      sink.runMove(p.x, p.y);
      return;
    }
    if (touch === 'press') {
      if (Math.hypot(p.x - startX, p.y - startY) <= INPUT.tapSlop) return;
      cancelPress();
      if (sink.dragPaints?.(startX, startY) && sink.runStart(startX, startY)) {
        touch = 'run';
        sink.runMove(p.x, p.y);
        return;
      }
      // The picture follows the finger from where it went down: the slop is not lost.
      touch = 'pan';
      lastX = startX;
      lastY = startY;
      turning = false;
      startTrail(pressAt);
      setDragging(true);
    }
    if (touch === 'pan') {
      sink.pan(p.x - lastX, p.y - lastY);
      track(p.t, p.x - lastX, p.y - lastY, 0);
      lastX = p.x;
      lastY = p.y;
      return;
    }
    if (fingers.size !== 2 || !(touch === 'two' || touch === 'pinch' || touch === 'tilt')) return;
    const g = twoFingers();
    if (touch === 'two') {
      const chosen = chooseTwo(g);
      if (!chosen) return;
      touch = chosen;
    }
    if (touch === 'tilt') {
      if (g.cy !== lastCy) sink.orbit(0, g.cy - lastCy);
    } else {
      if (g.cx !== lastCx || g.cy !== lastCy) sink.pan(g.cx - lastCx, g.cy - lastCy);
      let turned = 0;
      if (lastSpread > 0 && g.spread > 0 && g.spread !== lastSpread) sink.zoom(g.spread / lastSpread, g.cx, g.cy);
      const turn = turnBetween(lastAngle, g.angle);
      if (turning) {
        if (turn !== 0) sink.rotate?.(turn);
        turned = turn;
      } else {
        twisted += turn;
        if (Math.abs(twisted) >= INPUT.twistStart) {
          turning = true;
          // From the threshold on, the town turns with the fingers: the first degrees are not caught up.
          const beyond = twisted - Math.sign(twisted) * INPUT.twistStart;
          if (beyond !== 0) sink.rotate?.(beyond);
          turned = beyond;
        }
      }
      track(p.t, g.cx - lastCx, g.cy - lastCy, turned);
    }
    lastCx = g.cx;
    lastCy = g.cy;
    lastSpread = g.spread;
    lastAngle = g.angle;
  };

  const touchUp = (p: PointerSample, cancelled: boolean): void => {
    if (!fingers.delete(p.id)) return;
    cancelPress();
    if (touch === 'press') {
      // Lifted before the long press fired (else it would be spent): a tap, however slow.
      touch = 'idle';
      const still = Math.hypot(p.x - startX, p.y - startY) <= INPUT.tapSlop;
      if (!cancelled && still) sink.use(startX, startY);
      return;
    }
    if (touch === 'run') sink.runEnd();
    if (touchDragging()) setDragging(false);
    if (touch === 'pan' || touch === 'pinch') {
      if (cancelled) trail = [];
      fling(p.t);
    }
    // After a two-finger gesture the finger that stays down does nothing: no sudden orbit.
    touch = fingers.size === 0 ? 'idle' : 'spent';
  };

  const mouseEnd = (): void => {
    if (mouse === 'orbit' || mouse === 'pan') setDragging(false);
    if (mouse === 'run') sink.runEnd();
    mouse = 'idle';
  };

  return {
    down(p) {
      if (p.type === 'touch') return touchDown(p);
      if (mouse !== 'idle') return; // a second button during a drag changes nothing
      sink.hoverEnd();
      mouseButton = p.button;
      startX = lastX = p.x;
      startY = lastY = p.y;
      mouse = p.button === 0 && ((p.shift && sink.runStart(p.x, p.y)) || (!p.shift && sink.grab?.(p.x, p.y))) ? 'run' : 'press';
    },

    move(p) {
      if (p.type === 'touch') return touchMove(p);
      if (mouse === 'idle') return sink.hover(p.x, p.y);
      if (mouse === 'run') return sink.runMove(p.x, p.y);
      if (mouse === 'press') {
        if (Math.hypot(p.x - startX, p.y - startY) <= INPUT.clickSlop) return;
        if (mouseButton === 0 && sink.dragPaints?.(startX, startY) && sink.runStart(startX, startY)) {
          mouse = 'run';
          sink.runMove(p.x, p.y);
          return;
        }
        mouse = mouseButton === 0 ? 'orbit' : 'pan';
        setDragging(true);
      }
      const dx = p.x - lastX, dy = p.y - lastY;
      lastX = p.x;
      lastY = p.y;
      if (mouse === 'orbit') sink.orbit(dx, dy);
      else sink.pan(dx, dy);
    },

    up(p) {
      if (p.type === 'touch') return touchUp(p, false);
      if (mouse === 'idle' || p.button !== mouseButton) return;
      const clicked = mouse === 'press';
      mouseEnd();
      if (clicked) {
        if (mouseButton === 0) sink.use(startX, startY);
        else if (mouseButton === 2) sink.erase(startX, startY);
      }
      sink.hover(p.x, p.y);
    },

    cancel(p) {
      if (p.type === 'touch') return touchUp(p, true);
      mouseEnd();
    },

    leave() {
      if (mouse === 'idle') sink.hoverEnd();
    },

    reset() {
      cancelPress();
      if (touch === 'run') sink.runEnd();
      if (touchDragging()) setDragging(false);
      fingers.clear();
      touch = 'idle';
      mouseEnd();
      sink.hoverEnd();
    },
  };
}
