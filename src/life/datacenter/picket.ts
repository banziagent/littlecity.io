// The protest outside a data center (L76), and the robot it provokes. Pure: no drawing, no clock of its
// own (datacenter.system.ts draws it; picket.test.ts steps it), in the manner of the garrison's troop
// (src/life/people/troop.ts).
//
// The crowd is one body with a mood:
//
//   arrive    they come in along their trails (each from their own corner of town), one after another
//   march     round and round a loop in front of the door, signs up, in step
//   chant     every so often they stop in a line facing the door and pump signs and fists on the beat;
//             somebody throws a tomato
//   standoff  the door's lamp flashes, the shutter rolls up and the robot rolls out: they hide behind their
//             signs while it looks them over; it ticks its box, zaps one of them (flung on their back,
//             blackened, seeing stars) and goes back in to boos and tomatoes
//   riot      after a zap (the first time; then now and then) the firebrand lights a bottle and throws it at
//             the door: a 'smash' event, on which the system sets the game's own fire there
//   flee      everybody runs back up their trail with their arms in the air, and
//   watch     looks on from there while it burns;
//   return    the fire out, they walk back and march on while the town mends the wall
//   leave     the data center is gone: a cheer, and home
//
// A person is moved toward a goal (their place in the loop, their spot in the line) at a walking or a
// running pace, turning first, so nothing ever jumps; stride comes from distance covered.

import { rand } from '@/core/rand';
import { PERSON } from '@/style/people';
import { nearestOnTrack, trackAt, type Track, type TrackPoint } from '../people/track';

/** The ground in front of the door: the door's foot, the way out of the wall (n) and along it (u), and how much room. */
export interface Forecourt {
  x: number;
  y: number;
  z: number;
  nx: number;
  nz: number;
  ux: number;
  uz: number;
  left: number;
  right: number;
  deep: boolean;
}

export type Mood = 'arrive' | 'march' | 'chant' | 'standoff' | 'riot' | 'flee' | 'watch' | 'return' | 'leave' | 'gone';
export type Act = 'none' | 'throw' | 'hurl' | 'gasp' | 'boo' | 'flung' | 'down' | 'sit' | 'dust';

export interface Protester {
  readonly index: number;
  x: number;
  y: number;
  z: number;
  heading: number;
  /** Walking or running now (the stride is `stride`); else standing. */
  moving: boolean;
  running: boolean;
  stride: number;
  /** The placard they carry (an index into the system's list), or −1: the firebrand, hands free. */
  readonly sign: number;
  /** 1: the sign held high. 0: held in front like a shield. */
  signUp: number;
  act: Act;
  /** Seconds into the act. */
  actT: number;
  /** Blackened by the laser. */
  charred: boolean;
  /** Seeing stars. */
  dazed: boolean;
  /** Their sign lies on the ground here (knocked out of their hand). */
  dropped: { x: number; z: number; yaw: number } | null;
  /** 0–1: how much of them is there (popping in, shrinking away). */
  scale: number;
  /** Where they are along their trail (0 at the forecourt), or −1: off it, in the forecourt. */
  trail: number;
}

export type RobotPhase = 'in' | 'warn' | 'open' | 'out' | 'scan' | 'lock' | 'zap' | 'gloat' | 'back' | 'close';

export interface Robot {
  phase: RobotPhase;
  t: number;
  /** 0 shut to 1 rolled up. */
  door: number;
  /** The warning lamp is lit (it flashes). */
  lamp: boolean;
  visible: boolean;
  x: number;
  z: number;
  /** The way the body faces, and the head (both world headings). */
  heading: number;
  look: number;
  /** A little hop of the whole robot (gloating), world units. */
  bob: number;
  /** The thin red line it looks them over with: 1 searching, toward 0 as it locks on; 0: off. */
  scan: number;
  /** The laser is on, at this protester. */
  beam: number;
  /** Whom it has picked (from the lock on), or −1. */
  target: number;
  /** 0 none, 1 its box unticked, 2 ticked. */
  captcha: 0 | 1 | 2;
}

export interface Shot {
  kind: 'tomato' | 'bottle';
  from: [number, number, number];
  to: [number, number, number];
  t: number;
  dur: number;
  /** How high the arc rises over the straight line. */
  rise: number;
  /** A tomato that hit the wall leaves a splat there; one thrown at the robot does not. */
  wall: boolean;
}

export type PicketEvent =
  | { type: 'splat'; x: number; y: number; z: number; look: number }
  | { type: 'smash'; x: number; y: number; z: number }
  | { type: 'zap'; x: number; y: number; z: number; victim: number }
  | { type: 'thud'; x: number; y: number; z: number }
  /** Only heard: the door's alarm as its lamp starts to flash, and the robot ticking its box. */
  | { type: 'alarm' }
  | { type: 'tick' }
  | { type: 'pop'; x: number; y: number; z: number };

/** What the town says each step. */
export interface PicketEnv {
  /** The data center is on fire now. */
  burning: boolean;
  /** It stands whole: no soot, no scaffolding (the door works; it can be set alight). */
  sound: boolean;
}

/** The numbers (seconds, cells, cells a second). */
export const PICKET = {
  walk: 0.46,
  run: 1.15,
  spacing: 0.44,
  /** Between chants (and a spread on top), and how long one lasts. */
  chantEvery: 9,
  chantSpread: 4,
  chant: 4.6,
  beat: 0.5,
  /** The robot: the first visit after this much marching, then every so often. */
  robotFirst: 22,
  robotEvery: 55,
  robotSpread: 25,
  warn: 1.1,
  open: 0.7,
  out: 1.3,
  scan: 2.8,
  lock: 1.6,
  zap: 0.4,
  gloat: 1.7,
  back: 1.5,
  close: 0.6,
  /** A zapped protester: flung, lying, sitting up, dusting off. */
  flung: 0.55,
  down: 3.4,
  sit: 1.8,
  dust: 2.4,
  /** The bottle: seconds from a zap to the first one; afterwards, after this many more visits of the robot. */
  riotAfter: 14,
  riotVisits: 4,
  hurl: 1.2,
  hurlAt: 0.8,
  bottleFlight: 0.8,
  throwAt: 0.42,
  throwTime: 0.85,
  /** How far up their trail they run from a fire, and how long after it is out they start back. */
  fleeTo: 3.4,
  calm: 5,
  /** Stagger between people starting down their trails. */
  stagger: 0.55,
} as const;

export interface Picket {
  readonly ground: Forecourt;
  readonly protesters: readonly Protester[];
  readonly robot: Robot;
  readonly shots: readonly Shot[];
  readonly mood: Mood;
  /** Seconds into the chant's beat (while chanting, or booing): signs and fists pump on it. −1 when nobody is. */
  readonly beat: number;
  step(dt: number, env: PicketEnv): void;
  /** What happened in the last step (cleared at the start of the next). */
  readonly events: readonly PicketEvent[];
  /** The data center is gone: a cheer, and they go. */
  disband(): void;
  /**
   * Debug, sequences and the launch clip: bring the robot out as soon as they are marching, throw the bottle
   * as soon as all is calm, start a chant. `now`: at once, whatever they are at (the bottle even with the
   * robot still out and somebody on their back).
   */
  provoke(what: 'robot' | 'riot' | 'chant', now?: boolean): void;
}

/** How far up a trail (cells from the forecourt's middle) people step onto it and off it. */
const JOIN = 0.9;
const scratch: TrackPoint = { x: 0, y: 0, z: 0, dx: 0, dz: 1, node: -1 };
const TAU = Math.PI * 2;

/** How many protesters a forecourt has room for (and the firebrand is one of them). */
export function picketSize(g: Pick<Forecourt, 'left' | 'right' | 'deep'>, phone = false): number {
  const { half, r } = loopOf(g);
  const perimeter = 4 * half + TAU * r;
  return Math.max(3, Math.min(phone ? 4 : 7, Math.floor(perimeter / PICKET.spacing)));
}

/** The marching loop in the forecourt's own (u, v): a stadium, its middle at (uc, vc), straights `half` either way, ends of radius r. */
function loopOf(g: Pick<Forecourt, 'left' | 'right' | 'deep'>): { uc: number; vc: number; half: number; r: number } {
  const l = Math.min(g.left, 2), rt = Math.min(g.right, 2);
  const r = g.deep ? 0.4 : 0.21;
  const u0 = -l - 0.5 + 0.12, u1 = rt + 0.5 - 0.12;
  return { uc: (u0 + u1) / 2, vc: g.deep ? 1.0 : 0.6, half: Math.max(0, (u1 - u0) / 2 - r), r };
}

/** `underWay`: they are there already, marching (a town opened with its data center standing); otherwise they arrive. */
export function createPicket(ground: Forecourt, count: number, trails: readonly (Track | null)[], seed: number, underWay = false): Picket {
  const g = ground;
  const loop = loopOf(g);
  const perimeter = 4 * loop.half + TAU * loop.r;
  const toWorld = (u: number, v: number, out: { x: number; z: number }): void => {
    out.x = g.x + g.ux * u + g.nx * v;
    out.z = g.z + g.uz * u + g.nz * v;
  };
  /** The loop at arc length s (anticlockwise seen from above, starting along the wall). */
  const loopAt = (s: number, out: { x: number; z: number }): void => {
    s = ((s % perimeter) + perimeter) % perimeter;
    const { uc, vc, half, r } = loop;
    let u: number, v: number;
    if (s < 2 * half) {
      u = uc - half + s;
      v = vc - r;
    } else if (s < 2 * half + Math.PI * r) {
      const a = (s - 2 * half) / r;
      u = uc + half + Math.sin(a) * r;
      v = vc - Math.cos(a) * r;
    } else if (s < 4 * half + Math.PI * r) {
      u = uc + half - (s - 2 * half - Math.PI * r);
      v = vc + r;
    } else {
      const a = (s - 4 * half - Math.PI * r) / r;
      u = uc - half - Math.sin(a) * r;
      v = vc + Math.cos(a) * r;
    }
    toWorld(u, v, out);
  };
  /**
   * Where each stands in the line: in two staggered rows either side of the door, leaving an aisle in
   * front of it where there is room (the door is the stage: what comes out of it must be seen).
   * `back`: further off (the robot is out).
   */
  const postOf = (i: number, out: { x: number; z: number }, back = 0): void => {
    const span = loop.half + loop.r - 0.06;
    const aisle = span >= 1 ? 0.5 : 0;
    // Even ones to the left of the door, odd ones to the right, each side filling outward from the aisle.
    const side = i % 2 === 0 ? -1 : 1, k = Math.floor(i / 2), n = Math.ceil((count - (side < 0 ? 0 : 1)) / 2);
    const lo = side < 0 ? Math.max(aisle, -loop.uc - span) : Math.max(aisle, loop.uc - span);
    const hi = side < 0 ? span - loop.uc : span + loop.uc;
    // Two rows deep: the second row stands in the gaps of the first.
    const cols = Math.max(1, Math.ceil(n / 2)), col = Math.floor(k / 2), row = k % 2;
    const at = (col + 0.5 + row * 0.3) / cols;
    const u = side * (aisle > 0 ? lo + (hi - lo) * Math.min(1, at) : hi * Math.min(1, at));
    const v = (g.deep ? 0.95 : 0.62) + row * (g.deep ? 0.36 : 0.22) + back * (g.deep ? 0.35 : 0.1);
    toWorld(aisle > 0 ? u : loop.uc + u, v, out);
  };
  const toDoor = Math.atan2(-g.nx, -g.nz);
  const r = (name: string, ...k: number[]): number => rand(seed, 'picket', name, ...k);

  const people: Protester[] = [];
  for (let i = 0; i < count; i++) {
    const t = trails[i] ?? null;
    const p: Protester = { index: i, x: 0, y: g.y, z: 0, heading: toDoor, moving: false, running: false, stride: r('stride', i), sign: i === 0 ? -1 : i - 1, signUp: 1, act: 'none', actT: 0, charred: false, dazed: false, dropped: null, scale: 0, trail: t ? t.length : -1 };
    if (underWay) {
      p.trail = -1;
      p.scale = 1;
      loopAt(i * (perimeter / count), p);
    } else if (t) {
      trackAt(t, t.length, scratch);
      p.x = scratch.x;
      p.y = scratch.y;
      p.z = scratch.z;
      p.heading = Math.atan2(-scratch.dx, -scratch.dz);
    } else postOf(i, p);
    people.push(p);
  }
  const robot: Robot = { phase: 'in', t: 0, door: 0, lamp: false, visible: false, x: g.x, z: g.z, heading: Math.atan2(g.nx, g.nz), look: Math.atan2(g.nx, g.nz), bob: 0, scan: 0, beam: -1, target: -1, captcha: 0 };
  const shots: Shot[] = [];
  let events: PicketEvent[] = [];
  let mood: Mood = underWay ? 'march' : 'arrive';
  let moodT = 0;
  let marchS = 0;
  let clock = 0;
  let beat = -1;
  let nextChant = 5 + r('chant0') * 3;
  let nextRobot = PICKET.robotFirst + r('robot0') * 6;
  /** Seconds till the bottle (counting while they march); Infinity: nothing has made them that angry yet. */
  let riotIn = Infinity;
  let visitsSince = 0;
  let zaps = 0;
  let counter = 0;
  let calm = 0;
  let throwsDue: { at: number; who: number; robot: boolean }[] = [];
  /** Each one's throw in hand: what it is aimed at, and whether it has left the hand. */
  const hands = people.map(() => ({ aim: null as [number, number, number] | null, atRobot: false, thrown: false }));
  let hurled = false;
  /** Asked for at once (provoke with `now`): done at the next step, from whatever they are at. */
  let forced: 'riot' | 'chant' | 'robot' | null = null;
  /** Seconds they gather before the bottle is lit: a moment only when it was asked for at once. */
  let hurlAfter = 1.6;
  const goal = { x: 0, z: 0 };

  const setMood = (m: Mood): void => {
    mood = m;
    moodT = 0;
  };
  /** Steps a person toward a point: turning first, then going. True once there. */
  const walkTo = (p: Protester, gx: number, gz: number, speed: number, dt: number): boolean => {
    const dx = gx - p.x, dz = gz - p.z, d = Math.hypot(dx, dz);
    if (d < 0.02) {
      p.moving = false;
      return true;
    }
    const want = Math.atan2(dx, dz);
    const off = turnTo(p, want, 9 * dt);
    // Turn, then go (more than about 60° off the line, they turn on the spot).
    if (Math.abs(off) > 1.05) {
      p.moving = false;
      return false;
    }
    const step = Math.min(d, speed * dt);
    p.x += (dx / d) * step;
    p.z += (dz / d) * step;
    p.y += (g.y - p.y) * Math.min(1, dt * 8);
    p.stride += (step * PERSON.stepsPerCell) / 2;
    p.moving = true;
    p.running = speed > PICKET.walk * 1.6;
    return false;
  };
  const turnTo = (p: Protester, want: number, max: number): number => {
    const off = Math.atan2(Math.sin(want - p.heading), Math.cos(want - p.heading));
    p.heading += Math.sign(off) * Math.min(Math.abs(off), max);
    return off;
  };
  /** Moves a person along their trail to arc length `to` (0 is the forecourt). True once there. */
  const alongTrail = (p: Protester, to: number, speed: number, dt: number): boolean => {
    const t = trails[p.index];
    if (!t || p.trail < 0) return true;
    const d = to - p.trail;
    if (Math.abs(d) < 1e-3) {
      p.moving = false;
      return true;
    }
    const step = Math.min(Math.abs(d), speed * dt) * Math.sign(d);
    p.trail += step;
    trackAt(t, p.trail, scratch);
    // A hand's breadth to one side of the line, each their own, so a file of them is not one on top of another.
    const side = ((p.index % 3) - 1) * 0.13;
    p.x = scratch.x + scratch.dz * side;
    p.z = scratch.z - scratch.dx * side;
    p.y = scratch.y;
    turnTo(p, Math.atan2(scratch.dx * Math.sign(d), scratch.dz * Math.sign(d)), 12 * dt);
    p.stride += (Math.abs(step) * PERSON.stepsPerCell) / 2;
    p.moving = true;
    p.running = speed > PICKET.walk * 1.6;
    return false;
  };
  /** Onto the trail from wherever they stand in the forecourt (its near end), then along it. */
  const outAlong = (p: Protester, to: number, speed: number, dt: number): boolean => {
    const t = trails[p.index];
    if (!t) return true;
    if (p.trail < 0) {
      // Onto it where it is nearest, but never back toward the door: a cell out at the least.
      const join = Math.min(t.length, Math.max(JOIN, nearestOnTrack(t, p.x, p.z)));
      trackAt(t, join, scratch);
      if (!walkTo(p, scratch.x, scratch.z, speed, dt)) return false;
      p.trail = join;
    }
    return alongTrail(p, Math.min(t.length, to), speed, dt);
  };
  const busy = (p: Protester): boolean => p.act === 'flung' || p.act === 'down' || p.act === 'sit' || p.act === 'dust';
  const toss = (who: number, at: [number, number, number], kind: Shot['kind'], wall: boolean): void => {
    const p = people[who]!;
    const from: [number, number, number] = [p.x + Math.sin(p.heading) * 0.08, p.y + 0.42, p.z + Math.cos(p.heading) * 0.08];
    const d = Math.hypot(at[0] - from[0], at[2] - from[2]);
    shots.push({ kind, from, to: at, t: 0, dur: kind === 'bottle' ? PICKET.bottleFlight : 0.42 + d * 0.16, rise: kind === 'bottle' ? 0.7 : 0.22 + d * 0.12, wall });
  };
  /**
   * A spot on the wall to aim a tomato at: the plain marble either side of the door (where there is any),
   * a hair's breadth proud of everything that stands out of the wall, so the splat shows.
   */
  const wallSpot = (k: number): [number, number, number] => {
    const side = r('aim-side', k) < 0.5 ? -1 : 1;
    const room = side < 0 ? Math.min(g.left, 1) : Math.min(g.right, 1);
    const u = room > 0 ? side * (0.62 + r('aim-u', k) * 0.72) : (r('aim-u', k) - 0.5) * 0.5;
    const h = room > 0 ? 0.28 + r('aim-y', k) * 1.05 : 0.95 + r('aim-y', k) * 0.5;
    return [g.x + g.ux * u + g.nx * 0.064, g.y + h, g.z + g.uz * u + g.nz * 0.064];
  };
  const startAct = (p: Protester, a: Act): void => {
    p.act = a;
    p.actT = 0;
  };

  const stepRobot = (dt: number): void => {
    const R = robot;
    if (R.phase === 'in') return;
    R.t += dt;
    const out = g.deep ? 0.6 : 0.36;
    const place = (v: number): void => {
      R.x = g.x + g.nx * v;
      R.z = g.z + g.nz * v;
    };
    const next = (ph: RobotPhase): void => {
      R.phase = ph;
      R.t = 0;
    };
    const ease = (k: number): number => (k <= 0 ? 0 : k >= 1 ? 1 : k * k * (3 - 2 * k));
    const outward = Math.atan2(g.nx, g.nz);
    const aimAt = (i: number): number => Math.atan2(people[i]!.x - R.x, people[i]!.z - R.z);
    R.bob = 0;
    switch (R.phase) {
      case 'warn':
        if (!R.lamp) events.push({ type: 'alarm' });
        R.lamp = true;
        if (R.t >= PICKET.warn) next('open');
        break;
      case 'open':
        R.door = ease(R.t / PICKET.open);
        if (R.t >= PICKET.open) {
          R.visible = true;
          R.heading = R.look = outward;
          place(-0.3);
          next('out');
        }
        break;
      case 'out':
        place(-0.3 + (out + 0.3) * ease(R.t / PICKET.out));
        if (R.t >= PICKET.out) next('scan');
        break;
      case 'scan': {
        // The head swings across the line and back, the fan of light with it.
        const k = R.t / PICKET.scan;
        R.look = outward + Math.sin(k * TAU) * 1.05;
        R.scan = Math.min(1, R.t * 4);
        if (R.t >= PICKET.scan) {
          // Somebody standing, never the same twice running where there is a choice.
          const able = people.filter((p) => !busy(p) && p.scale > 0.9);
          R.target = able.length ? able[Math.floor(r('victim', counter++) * able.length)]!.index : -1;
          next(R.target < 0 ? 'back' : 'lock');
        }
        break;
      }
      case 'lock': {
        const k = R.t / PICKET.lock;
        const a = aimAt(R.target);
        R.look += Math.atan2(Math.sin(a - R.look), Math.cos(a - R.look)) * Math.min(1, dt * 9);
        R.scan = Math.max(0.12, 1 - k * 1.6);
        if (k >= 0.55 && R.captcha === 1) events.push({ type: 'tick' });
        R.captcha = k < 0.55 ? 1 : 2;
        if (R.t >= PICKET.lock) {
          R.scan = 0;
          R.beam = R.target;
          const v = people[R.target]!;
          events.push({ type: 'zap', x: v.x, y: v.y + 0.25, z: v.z, victim: v.index });
          startAct(v, 'flung');
          v.charred = true;
          v.dazed = true;
          if (v.sign >= 0) v.dropped = { x: v.x + g.ux * 0.22, z: v.z + g.uz * 0.22, yaw: r('drop', counter) * TAU };
          zaps++;
          for (const p of people) if (p !== v && !busy(p)) startAct(p, 'gasp');
          next('zap');
        }
        break;
      }
      case 'zap':
        R.look = aimAt(R.target);
        if (R.t >= PICKET.zap) {
          R.beam = -1;
          R.captcha = 0;
          next('gloat');
          // Tomatoes for it as it goes.
          throwsDue = [{ at: 0.7, who: 0, robot: true }];
          if (count > 4) throwsDue.push({ at: 1.3, who: count - 1, robot: true });
        }
        break;
      case 'gloat':
        // Pleased with itself: three little hops and its head right round.
        R.bob = Math.abs(Math.sin(R.t * 9)) * 0.035;
        R.look = aimAt(R.target) + ease(R.t / PICKET.gloat) * TAU;
        if (R.t >= PICKET.gloat) next('back');
        break;
      case 'back': {
        const turn = Math.min(1, R.t / 0.5);
        R.heading = outward + Math.PI * ease(turn);
        R.look = R.heading;
        place(out - (out + 0.3) * ease((R.t - 0.5) / (PICKET.back - 0.5)));
        if (R.t >= PICKET.back) {
          R.visible = false;
          next('close');
        }
        break;
      }
      case 'close':
        R.door = 1 - ease(R.t / PICKET.close);
        if (R.t >= PICKET.close) {
          R.door = 0;
          R.lamp = false;
          R.target = -1;
          next('in');
        }
        break;
    }
  };

  const picket: Picket = {
    ground: g,
    protesters: people,
    robot,
    shots,
    get mood() {
      return mood;
    },
    get beat() {
      return beat;
    },
    get events() {
      return events;
    },
    disband() {
      if (mood === 'leave' || mood === 'gone') return;
      setMood('leave');
      robot.phase = 'in';
      robot.visible = false;
      robot.scan = 0;
      robot.beam = -1;
      robot.captcha = 0;
      robot.lamp = false;
      shots.length = 0;
      for (const p of people) {
        p.dropped = null;
        p.dazed = false;
        startAct(p, 'none');
      }
    },
    provoke(what, now = false) {
      if (what === 'robot') {
        nextRobot = 0;
        forced = now ? 'robot' : forced;
      } else if (what === 'riot') {
        riotIn = 0;
        forced = now ? 'riot' : forced;
      } else {
        nextChant = 0;
        forced = now ? 'chant' : forced;
      }
    },
    step(dt, env) {
      events = [];
      clock += dt;
      moodT += dt;
      beat = -1;
      // ── what is in the air ──
      for (let i = shots.length - 1; i >= 0; i--) {
        const s = shots[i]!;
        s.t += dt;
        if (s.t < s.dur) continue;
        shots.splice(i, 1);
        if (s.kind === 'bottle') events.push({ type: 'smash', x: s.to[0], y: s.to[1], z: s.to[2] });
        else if (s.wall) events.push({ type: 'splat', x: s.to[0], y: s.to[1], z: s.to[2], look: counter++ });
        else events.push({ type: 'pop', x: s.to[0], y: s.to[1], z: s.to[2] });
      }
      // ── each person's own act ──
      for (const p of people) {
        if (p.act === 'none') continue;
        p.actT += dt;
        if (p.act === 'throw' && p.actT >= PICKET.throwTime) startAct(p, 'none');
        else if (p.act === 'hurl' && p.actT >= PICKET.hurl) startAct(p, 'none');
        else if (p.act === 'gasp' && p.actT >= 0.6) startAct(p, robot.phase === 'in' ? 'none' : 'boo');
        else if (p.act === 'boo' && robot.phase === 'in') startAct(p, 'none');
        else if (p.act === 'flung') {
          // Off their feet and back from the door, on an arc.
          const k = Math.min(1, p.actT / PICKET.flung), step = (0.62 / PICKET.flung) * dt * (1 - k * 0.5);
          p.x += g.nx * step;
          p.z += g.nz * step;
          p.y = g.y + Math.sin(k * Math.PI) * 0.26;
          p.heading = toDoor;
          if (p.actT >= PICKET.flung) {
            p.y = g.y;
            events.push({ type: 'thud', x: p.x, y: p.y, z: p.z });
            startAct(p, 'down');
          }
        } else if (p.act === 'down' && p.actT >= PICKET.down) startAct(p, 'sit');
        else if (p.act === 'sit' && p.actT >= PICKET.sit) {
          p.dazed = false;
          startAct(p, 'dust');
        } else if (p.act === 'dust') {
          if (p.actT >= PICKET.dust * 0.6) p.charred = false;
          if (p.actT >= PICKET.dust) {
            p.dropped = null;
            startAct(p, 'none');
          }
        }
      }
      // ── throws that are due ──
      for (let i = throwsDue.length - 1; i >= 0; i--) {
        const due = throwsDue[i]!;
        due.at -= dt;
        if (due.at > 0) continue;
        throwsDue.splice(i, 1);
        const p = people[due.who]!;
        // Still finding their place: as soon as they stand.
        if (p.moving && (mood === 'chant' || mood === 'standoff')) {
          due.at = 0.15;
          throwsDue.push(due);
          continue;
        }
        if (busy(p) || p.act !== 'none' || p.moving) continue;
        startAct(p, 'throw');
        hands[p.index]!.aim = due.robot ? [robot.x, g.y + 0.2, robot.z] : wallSpot(counter++);
        hands[p.index]!.atRobot = due.robot;
      }
      for (const p of people) {
        const q = hands[p.index]!;
        if (p.act === 'throw') {
          if (!q.thrown && p.actT >= PICKET.throwAt && q.aim) {
            q.thrown = true;
            toss(p.index, q.atRobot ? [robot.x, g.y + 0.2, robot.z] : q.aim, 'tomato', !q.atRobot);
          }
        } else if (p.act === 'hurl') {
          if (!q.thrown && p.actT >= PICKET.hurlAt) {
            q.thrown = true;
            toss(p.index, [g.x + g.nx * 0.05, g.y + 0.5, g.z + g.nz * 0.05], 'bottle', true);
          }
        } else q.thrown = false;
      }

      stepRobot(dt);

      // ── the crowd ──
      // A fire (theirs, or anybody's) clears the forecourt whatever they were at.
      if (env.burning && (mood === 'march' || mood === 'chant' || mood === 'standoff' || mood === 'riot' || mood === 'arrive' || mood === 'return')) {
        setMood('flee');
        for (const p of people) if (!busy(p)) startAct(p, 'none');
        throwsDue = [];
      }
      if (forced && (mood === 'arrive' || mood === 'march' || mood === 'chant' || mood === 'standoff')) {
        if (forced === 'riot') {
          riotIn = Infinity;
          visitsSince = 0;
          hurled = false;
          hurlAfter = 0.45;
          // Whatever they were at (booing the robot): hands free for it.
          for (const p of people) if (p.act === 'gasp' || p.act === 'boo' || p.act === 'throw') startAct(p, 'none');
          throwsDue = [];
          setMood('riot');
        } else if (forced === 'robot') {
          if (robot.phase === 'in') {
            nextRobot = PICKET.robotEvery;
            visitsSince++;
            robot.phase = 'warn';
            robot.t = 0;
            setMood('standoff');
          }
        } else {
          nextChant = PICKET.chantEvery;
          for (const p of people) {
            p.scale = Math.max(p.scale, 0.01);
            if (p.trail >= 0 && p.trail <= JOIN + 0.6) p.trail = -1;
          }
          setMood('chant');
          throwsDue = [{ at: 0.5, who: 0, robot: false }];
          if (count > 4) throwsDue.push({ at: 1.1, who: count - 1, robot: false });
        }
        forced = null;
      }
      const sign = (p: Protester, up: number): void => {
        p.signUp += (up - p.signUp) * Math.min(1, dt * 10);
      };
      switch (mood) {
        case 'arrive': {
          let all = true;
          for (const p of people) {
            const start = p.index * PICKET.stagger;
            if (moodT < start) {
              all = false;
              continue;
            }
            p.scale = Math.min(1, p.scale + dt * 3.2);
            if (p.trail >= 0) {
              all = false;
              if (alongTrail(p, JOIN, PICKET.walk * 1.25, dt)) p.trail = -1;
            } else {
              loopAt(marchS + p.index * (perimeter / count), goal);
              if (!walkTo(p, goal.x, goal.z, PICKET.walk * 1.25, dt) && Math.hypot(goal.x - p.x, goal.z - p.z) > 0.25) all = false;
            }
          }
          if (all || moodT > 40) setMood('march');
          break;
        }
        case 'march': {
          marchS += PICKET.walk * dt;
          for (const p of people) {
            sign(p, 1);
            if (busy(p)) continue;
            loopAt(marchS + p.index * (perimeter / count), goal);
            // (Faster than the loop turns, so a straggler catches up; in place, they keep its pace.)
            walkTo(p, goal.x, goal.z, PICKET.walk * 1.5, dt);
          }
          nextChant -= dt;
          nextRobot -= dt;
          if (riotIn !== Infinity) riotIn -= dt;
          const quiet = robot.phase === 'in' && shots.length === 0 && !people.some(busy);
          if (env.sound && quiet && riotIn <= 0) {
            riotIn = Infinity;
            visitsSince = 0;
            hurled = false;
            hurlAfter = 1.6;
            setMood('riot');
          } else if (env.sound && quiet && nextRobot <= 0) {
            nextRobot = PICKET.robotEvery + r('robot', counter++) * PICKET.robotSpread;
            visitsSince++;
            robot.phase = 'warn';
            robot.t = 0;
            setMood('standoff');
          } else if (nextChant <= 0) {
            nextChant = PICKET.chantEvery + r('chant', counter++) * PICKET.chantSpread;
            setMood('chant');
            throwsDue = [{ at: 1.5, who: 0, robot: false }];
            if (count > 4) throwsDue.push({ at: 2.7, who: count - 1, robot: false });
            if (r('second', counter) < 0.5) throwsDue.push({ at: 3.4, who: 0, robot: false });
          }
          break;
        }
        case 'chant':
        case 'riot': {
          let there = true;
          for (const p of people) {
            sign(p, 1);
            if (busy(p)) continue;
            // (Somebody still on their way in when a chant is called comes on down their trail first.)
            if (p.trail >= 0) {
              p.scale = Math.min(1, p.scale + dt * 3.2);
              if (alongTrail(p, JOIN, PICKET.walk * 1.25, dt)) p.trail = -1;
              continue;
            }
            postOf(p.index, goal);
            if (!walkTo(p, goal.x, goal.z, PICKET.walk * 1.5, dt)) there = false;
            else turnTo(p, toDoor, 9 * dt);
          }
          if (there || moodT > 2.5) beat = moodT;
          if (mood === 'chant') {
            if (moodT >= PICKET.chant + 1.2) setMood('march');
          } else {
            // The firebrand; or, with the firebrand on their back, the last in the line.
            const fb = busy(people[0]!) ? people[count - 1]! : people[0]!;
            if (!hurled && fb.act === 'none' && moodT > hurlAfter) {
              hurled = true;
              startAct(fb, 'hurl');
            }
            // Thrown and landed: the fire sends them off (env.burning); if it never caught, they march on.
            if (moodT > hurlAfter + PICKET.hurl + PICKET.bottleFlight + 2.5) setMood('march');
          }
          break;
        }
        case 'standoff': {
          for (const p of people) {
            if (busy(p)) continue;
            postOf(p.index, goal, 1);
            const at = walkTo(p, goal.x, goal.z, PICKET.walk * 1.6, dt);
            if (at) turnTo(p, Math.atan2(robot.x - p.x, robot.z - p.z), 9 * dt);
            // Behind their signs while it looks them over; up again, and angry, once it has fired.
            const hiding = robot.phase === 'out' || robot.phase === 'scan' || robot.phase === 'lock' || robot.phase === 'zap';
            sign(p, hiding ? 0 : 1);
          }
          if (robot.phase === 'gloat' || robot.phase === 'back' || robot.phase === 'close') beat = clock;
          if (robot.phase === 'in') {
            // The first one who is zapped makes them angry enough for the bottle; after that, now and then.
            if (zaps === 1 || visitsSince >= PICKET.riotVisits) riotIn = PICKET.riotAfter + r('riot', counter++) * 6;
            setMood('march');
          }
          break;
        }
        case 'flee': {
          let all = true;
          for (const p of people) {
            sign(p, 1);
            if (busy(p)) continue;
            const t = trails[p.index];
            if (t) {
              if (!outAlong(p, PICKET.fleeTo + (p.index % 3) * 0.5, PICKET.run, dt)) all = false;
            } else {
              // Nowhere to run: back to the far edge of the forecourt.
              postOf(p.index, goal);
              const far = g.deep ? 0.75 : 0.22;
              if (!walkTo(p, goal.x + g.nx * far, goal.z + g.nz * far, PICKET.run, dt)) all = false;
            }
          }
          if (all || moodT > 9) {
            calm = 0;
            setMood('watch');
          }
          break;
        }
        case 'watch': {
          for (const p of people) {
            p.moving = false;
            if (!busy(p)) turnTo(p, Math.atan2(g.x - p.x, g.z - p.z), 6 * dt);
          }
          calm = env.burning ? 0 : calm + dt;
          if (calm >= PICKET.calm) setMood('return');
          break;
        }
        case 'return': {
          let all = true;
          for (const p of people) {
            if (busy(p)) continue;
            if (moodT < p.index * PICKET.stagger * 0.6) {
              all = false;
              continue;
            }
            if (p.trail >= 0) {
              all = false;
              if (alongTrail(p, JOIN, PICKET.walk * 1.2, dt)) p.trail = -1;
            } else {
              loopAt(marchS + p.index * (perimeter / count), goal);
              if (!walkTo(p, goal.x, goal.z, PICKET.walk * 1.3, dt) && Math.hypot(goal.x - p.x, goal.z - p.z) > 0.25) all = false;
            }
          }
          if (all || moodT > 40) {
            nextChant = 3 + r('chant', counter++) * 3;
            nextRobot = Math.max(nextRobot, 20 + r('robot', counter++) * 15);
            setMood('march');
          }
          break;
        }
        case 'leave': {
          let all = true;
          for (const p of people) {
            if (moodT < 1.8) {
              p.moving = false;
              all = false;
              continue;
            }
            const t = trails[p.index];
            const done = t ? outAlong(p, t.length, PICKET.walk * 1.2, dt) : true;
            if (done) p.scale = Math.max(0, p.scale - dt * 3.2);
            if (p.scale > 0) all = false;
          }
          if (all) setMood('gone');
          break;
        }
        case 'gone':
          break;
      }
    },
  };
  return picket;
}
