// The gesture recogniser, fed made-up samples with a made-up clock: the
// table in design section 7, row by row.

import { beforeEach, describe, expect, test } from 'vitest';
import { resetStyles } from '@/core/style';
import { INPUT } from '@/style/input';
import { createGestures, type Gestures, type GestureSink, type PointerSample, type Scheduler } from './gestures';

let log: string[];
let timers: { fn: () => void; at: number; id: number }[];
let now: number;
let acceptRun: boolean;
let g: Gestures;

const scheduler: Scheduler = {
  set(fn, ms) {
    const id = timers.length + 1;
    timers.push({ fn, at: now + ms, id });
    return id;
  },
  clear(handle) {
    timers = timers.filter((t) => t.id !== handle);
  },
};
/** Moves the clock forward and fires what came due. */
function wait(ms: number): void {
  now += ms;
  for (const t of timers.filter((t) => t.at <= now)) {
    timers = timers.filter((other) => other !== t);
    t.fn();
  }
}

const r = (n: number): number => Math.round(n * 100) / 100;
const sink: GestureSink = {
  use: (x, y) => log.push(`use ${x},${y}`),
  erase: (x, y) => log.push(`erase ${x},${y}`),
  orbit: (dx, dy) => log.push(`orbit ${dx},${dy}`),
  pan: (dx, dy) => log.push(`pan ${dx},${dy}`),
  zoom: (f, x, y) => log.push(`zoom ${r(f)} @${x},${y}`),
  hover: (x, y) => log.push(`hover ${x},${y}`),
  hoverEnd: () => log.push('hoverEnd'),
  runStart: (x, y) => {
    log.push(`runStart ${x},${y}`);
    return acceptRun;
  },
  runMove: (x, y) => log.push(`runMove ${x},${y}`),
  runEnd: () => log.push('runEnd'),
};

const mouse = (x: number, y: number, button = 0, shift = false): PointerSample => ({ id: 1, type: 'mouse', x, y, button, shift, t: now });
const finger = (id: number, x: number, y: number): PointerSample => ({ id, type: 'touch', x, y, button: 0, shift: false, t: now });
const acts = (): string[] => log.filter((l) => !l.startsWith('hover'));

beforeEach(() => {
  resetStyles();
  log = [];
  timers = [];
  now = 1000;
  acceptRun = true;
  g = createGestures(sink, scheduler);
});

describe('mouse', () => {
  test('press and release within 5 px is a click: use the tool where it was pressed', () => {
    g.down(mouse(100, 100));
    g.move(mouse(103, 104));
    g.up(mouse(103, 104));
    expect(acts()).toEqual(['use 100,100']);
  });

  test('further than 5 px is a drag: it orbits and uses nothing', () => {
    g.down(mouse(100, 100));
    g.move(mouse(104, 104)); // 5.66 px
    g.move(mouse(114, 109));
    g.up(mouse(114, 109));
    expect(acts()).toEqual(['orbit 4,4', 'orbit 10,5']);
  });

  test('right click erases; right drag pans', () => {
    g.down(mouse(50, 50, 2));
    g.up(mouse(51, 50, 2));
    expect(acts()).toEqual(['erase 50,50']);
    log = [];
    g.down(mouse(50, 50, 2));
    g.move(mouse(70, 60, 2));
    g.up(mouse(70, 60, 2));
    expect(acts()).toEqual(['pan 20,10']);
  });

  test('moving with no button down hovers; pressing or leaving ends the hover', () => {
    g.move(mouse(10, 10));
    g.move(mouse(12, 10));
    g.down(mouse(12, 10));
    g.up(mouse(12, 10));
    g.leave();
    expect(log).toEqual(['hover 10,10', 'hover 12,10', 'hoverEnd', 'use 12,10', 'hover 12,10', 'hoverEnd']);
  });

  test('Shift + drag paints a run, from the press', () => {
    g.down(mouse(10, 10, 0, true));
    g.move(mouse(11, 10, 0, true));
    g.move(mouse(40, 10, 0, true));
    g.up(mouse(40, 10, 0, true));
    expect(acts()).toEqual(['runStart 10,10', 'runMove 11,10', 'runMove 40,10', 'runEnd']);
  });

  test('a declined run is an ordinary press: Shift + click still uses the tool, Shift + drag still orbits', () => {
    acceptRun = false;
    g.down(mouse(10, 10, 0, true));
    g.up(mouse(10, 10, 0, true));
    g.down(mouse(10, 10, 0, true));
    g.move(mouse(30, 10, 0, true));
    g.up(mouse(30, 10, 0, true));
    expect(acts()).toEqual(['runStart 10,10', 'use 10,10', 'runStart 10,10', 'orbit 20,0']);
  });

  test('releasing the other button during a drag changes nothing', () => {
    g.down(mouse(10, 10));
    g.move(mouse(30, 10));
    g.up(mouse(30, 10, 2));
    g.move(mouse(40, 10));
    g.up(mouse(40, 10));
    expect(acts()).toEqual(['orbit 20,0', 'orbit 10,0']);
  });
});

describe('touch', () => {
  test('a tap is within 10 px', () => {
    g.down(finger(1, 100, 100));
    wait(120);
    g.move(finger(1, 106, 104));
    g.up(finger(1, 106, 104));
    expect(log).toEqual(['use 100,100']);
  });

  test('a slow press lifted before the long press is still a tap', () => {
    g.down(finger(1, 100, 100));
    wait(300);
    g.up(finger(1, 100, 100));
    wait(449);
    g.down(finger(1, 100, 100));
    wait(449);
    g.up(finger(1, 100, 100));
    expect(log).toEqual(['use 100,100', 'use 100,100']);
  });

  test('holding still for 450 ms erases, once, and the lift does nothing', () => {
    g.down(finger(1, 100, 100));
    wait(449);
    expect(log).toEqual([]);
    wait(1);
    expect(log).toEqual(['erase 100,100']);
    g.move(finger(1, 140, 100));
    wait(600);
    g.up(finger(1, 140, 100));
    expect(log).toEqual(['erase 100,100']);
  });

  test('a one-finger drag pans, from where the finger went down: no tap, no long press', () => {
    g.down(finger(1, 100, 100));
    g.move(finger(1, 100, 111));
    g.move(finger(1, 110, 121));
    wait(600);
    g.up(finger(1, 110, 121));
    expect(log).toEqual(['pan 0,11', 'pan 10,10']);
  });

  test('two fingers pan with their middle and zoom with their spread', () => {
    g.down(finger(1, 100, 100));
    g.down(finger(2, 200, 100));
    g.move(finger(1, 110, 120));
    g.move(finger(2, 210, 120)); // both moved by 10,20: the spread is 100 again
    g.move(finger(2, 310, 120)); // spread 100 → 200, the middle moves by 50,0
    wait(700);
    g.up(finger(2, 310, 120));
    g.move(finger(1, 0, 0)); // the finger left behind does nothing
    g.up(finger(1, 0, 0));
    // Whatever the order the fingers reported in, the sum is what the hand did.
    let panX = 0, panY = 0, zoom = 1;
    for (const line of log) {
      const pan = /^pan (-?[\d.]+),(-?[\d.]+)$/.exec(line);
      const z = /^zoom ([\d.]+) @/.exec(line);
      if (pan) [panX, panY] = [panX + Number(pan[1]), panY + Number(pan[2])];
      else if (z) zoom *= Number(z[1]);
      else throw new Error(`unexpected: ${line}`);
    }
    expect([panX, panY]).toEqual([60, 20]);
    expect(zoom).toBeCloseTo(2, 1);
    expect(log.at(-1)).toBe('zoom 2 @210,120');
  });

  test('two fingers twisted turn the town, past the first few degrees, clockwise positive', () => {
    const gt = createGestures({ ...sink, rotate: (d) => log.push(`rotate ${r(d)}`) }, scheduler);
    // Two fingers 100 px apart about (150, 200), turned 5 degrees a step to 40 degrees clockwise.
    const at = (deg: number, side: 1 | -1): [number, number] => {
      const a = (deg * Math.PI) / 180;
      return [r(150 + side * 50 * Math.cos(a)), r(200 + side * 50 * Math.sin(a))];
    };
    gt.down(finger(1, ...at(0, -1)));
    gt.down(finger(2, ...at(0, 1)));
    for (let deg = 5; deg <= 40; deg += 5) {
      gt.move(finger(1, ...at(deg, -1)));
      gt.move(finger(2, ...at(deg, 1)));
    }
    const turned = log.filter((l) => l.startsWith('rotate')).reduce((sum, l) => sum + Number(l.split(' ')[1]), 0);
    expect(turned).toBeCloseTo(40 - INPUT.twistStart, 0);
    expect(log.some((l) => l.startsWith('orbit'))).toBe(false);
  });

  test('a plain pinch never turns the town', () => {
    const gt = createGestures({ ...sink, rotate: (d) => log.push(`rotate ${r(d)}`) }, scheduler);
    gt.down(finger(1, 100, 200));
    gt.down(finger(2, 200, 200));
    for (let i = 1; i <= 10; i++) {
      gt.move(finger(1, 100 - 5 * i, 200 + (i % 2)));
      gt.move(finger(2, 200 + 5 * i, 200 - (i % 2)));
    }
    expect(log.some((l) => l.startsWith('rotate'))).toBe(false);
    expect(log.some((l) => l.startsWith('zoom'))).toBe(true);
  });

  test('a pinch with one finger held still zooms (and never tilts)', () => {
    g.down(finger(1, 100, 300));
    g.down(finger(2, 200, 300));
    for (let i = 1; i <= 8; i++) g.move(finger(2, 200, 300 - 5 * i));
    expect(log.some((l) => l.startsWith('zoom'))).toBe(true);
    expect(log.some((l) => l.startsWith('orbit'))).toBe(false);
  });

  test('two fingers side by side moved up or down together tilt, and do nothing else', () => {
    g.down(finger(1, 100, 300));
    g.down(finger(2, 200, 300));
    for (let i = 1; i <= 6; i++) {
      // The fingers report one at a time, as real ones do.
      g.move(finger(1, 100, 300 - 5 * i));
      g.move(finger(2, 201, 300 - 5 * i));
    }
    g.up(finger(1, 100, 270));
    g.up(finger(2, 201, 270));
    expect(log.length).toBeGreaterThan(0);
    expect(log.every((l) => /^orbit 0,-/.test(l))).toBe(true);
    const tilted = log.reduce((sum, l) => sum + Number(l.split(',')[1]), 0);
    expect(tilted).toBeLessThan(-20);
  });

  test('a quick drag flings at the speed of its last moments; one that stopped first does not', () => {
    const flings: [number, number, number, boolean][] = [];
    const gf = createGestures({ ...sink, fling: (vx, vy, a, turned) => flings.push([r(vx), r(vy), r(a), turned]) }, scheduler);
    gf.down(finger(1, 100, 100));
    for (let i = 1; i <= 6; i++) {
      wait(16);
      gf.move(finger(1, 100 + 32 * i, 100));
    }
    gf.up(finger(1, 292, 100));
    gf.down(finger(1, 100, 100));
    for (let i = 1; i <= 6; i++) {
      wait(16);
      gf.move(finger(1, 100 + 32 * i, 100));
    }
    wait(INPUT.flingStillMs + 50); // held still before lifting
    gf.up(finger(1, 292, 100));
    expect(flings).toEqual([
      [2, 0, 0, false],
      [0, 0, 0, false],
    ]);
  });

  test('a twist says it turned when it ends, so the view may settle straight', () => {
    const flings: boolean[] = [];
    const gf = createGestures({ ...sink, rotate: () => {}, fling: (_vx, _vy, _a, turned) => flings.push(turned) }, scheduler);
    gf.down(finger(1, 100, 200));
    gf.down(finger(2, 200, 200));
    for (let deg = 5; deg <= 40; deg += 5) {
      const a = (deg * Math.PI) / 180;
      gf.move(finger(1, 150 - 50 * Math.cos(a), 200 - 50 * Math.sin(a)));
      gf.move(finger(2, 150 + 50 * Math.cos(a), 200 + 50 * Math.sin(a)));
    }
    gf.up(finger(1, 0, 0));
    gf.up(finger(2, 0, 0));
    expect(flings).toEqual([true]);
  });

  test('a second finger cancels the tap and the long press', () => {
    g.down(finger(1, 100, 100));
    wait(100);
    g.down(finger(2, 200, 100));
    wait(600);
    g.up(finger(1, 100, 100));
    g.up(finger(2, 200, 100));
    expect(log).toEqual([]);
    // And the next tap works as usual.
    g.down(finger(3, 50, 50));
    g.up(finger(3, 50, 50));
    expect(log).toEqual(['use 50,50']);
  });

  test('a held finger says the ring may fill, and says when it is over: by lifting, moving or erasing', () => {
    const gh = createGestures({ ...sink, holding: (at) => log.push(at ? `holding ${at.x},${at.y} ${at.ms}` : 'held') }, scheduler);
    gh.down(finger(1, 10, 10));
    gh.up(finger(1, 10, 10));
    gh.down(finger(1, 20, 20));
    gh.move(finger(1, 40, 20));
    gh.up(finger(1, 40, 20));
    gh.down(finger(1, 30, 30));
    wait(INPUT.longPressMs);
    gh.up(finger(1, 30, 30));
    expect(log).toEqual([
      `holding 10,10 ${INPUT.longPressMs}`,
      'held',
      'use 10,10',
      `holding 20,20 ${INPUT.longPressMs}`,
      'held',
      'pan 20,0',
      `holding 30,30 ${INPUT.longPressMs}`,
      'held',
      'erase 30,30',
    ]);
  });

  test('a cancelled touch uses nothing', () => {
    g.down(finger(1, 100, 100));
    g.cancel(finger(1, 100, 100));
    wait(600);
    expect(log).toEqual([]);
  });

  test('fingers never hover', () => {
    g.down(finger(1, 100, 100));
    g.move(finger(1, 101, 100));
    g.up(finger(1, 101, 100));
    expect(log.some((l) => l.startsWith('hover'))).toBe(false);
  });
});

describe('a land tool held (shaping the land): a plain drag on the land paints', () => {
  const painting = (paints: (x: number) => boolean): Gestures => createGestures({ ...sink, dragPaints: (x) => paints(x) }, scheduler);

  test('mouse: a drag that starts on the land is a stroke from where it went down; a click is still a click', () => {
    const gp = painting(() => true);
    gp.down(mouse(10, 10));
    gp.up(mouse(10, 10));
    gp.down(mouse(10, 10));
    gp.move(mouse(12, 10));
    gp.move(mouse(30, 10));
    gp.move(mouse(40, 10));
    gp.up(mouse(40, 10));
    expect(acts()).toEqual(['use 10,10', 'runStart 10,10', 'runMove 30,10', 'runMove 40,10', 'runEnd']);
  });

  test('mouse: a drag that starts on the sea turns the camera; the right button still pans', () => {
    const gp = painting((x) => x > 100);
    gp.down(mouse(10, 10));
    gp.move(mouse(30, 10));
    gp.up(mouse(30, 10));
    gp.down(mouse(200, 10, 2));
    gp.move(mouse(220, 10, 2));
    gp.up(mouse(220, 10, 2));
    expect(acts()).toEqual(['orbit 20,0', 'pan 20,0']);
  });

  test('touch: one finger paints; a tap is still a tap; a second finger ends the stroke and pans', () => {
    const gp = painting(() => true);
    gp.down(finger(1, 10, 10));
    gp.up(finger(1, 10, 10));
    gp.down(finger(1, 10, 10));
    gp.move(finger(1, 40, 10));
    gp.move(finger(1, 60, 10));
    gp.down(finger(2, 100, 10));
    gp.move(finger(2, 110, 10));
    gp.up(finger(1, 60, 10));
    gp.up(finger(2, 110, 10));
    expect(acts().slice(0, 5)).toEqual(['use 10,10', 'runStart 10,10', 'runMove 40,10', 'runMove 60,10', 'runEnd']);
    expect(acts().slice(5).every((a) => a.startsWith('pan') || a.startsWith('zoom'))).toBe(true);
  });
});
