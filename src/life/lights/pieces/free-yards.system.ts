// The working yards at work in Free build (Little City 1.1; pieces owner): the sawpit's sawyers and the
// quarry's quarrymen, and their stock. Their fixed things are the props' (K10, src/parts/lights/work-yard.ts).
// Empire's own (./yards.system.ts on lights/main) staffs a yard by its jobs and stacks a block each time the
// rules cut one; Free build has no jobs and no blocks, so a yard is always worked:
//
//   a sawpit   the sawyer pair at the long saw: the top-sawyer up on the log, the pit-man under it, the saw
//              going up and down between them (four held drawings a stroke, a stroke a second), the pair
//              working back along the log as the cut goes, a minute a cut; a log or two waiting by the shed
//   a quarry   a quarryman at the face swinging his pick, another kneeling by the stack driving wedges
//   the stock  planks racked under the shed, squared stones stacked by size beside the rail: one more each
//              minute's cut, up to six, two to begin with
//
// The yards form with the props as the player lays the yard: its people are there with it, already at work.
// A yard whose house is half-destroyed or worse (mischief, src/resolve/ruins.ts) stops: nobody works there and
// its stock is gone, until the house is mended.
// Caps: crews drawn 6 (3 on a phone, none at the rough levels, where only the stock and the saw show).
//
// lights/main: its yards.system.ts runs the yards where an empire is on the stage; there this system must stand
// aside (`if (empireOf(stage)) return` in update, see the 1.1 handoff).

import { compose, rotationX, rotationY, translation } from '@/core/mat4';
import { defineSystem, type LifeStage } from '@/life/api';
import { toolMesh } from '@/parts/people/extras';
import { poseOf, type Pose } from '@/parts/people/pose';
import { LOG, LOGS, logsMesh, pickMesh, pitSawMesh, planksMesh, RACK, SAW, STACK, stonesMesh } from '@/parts/lights/work-yard';
import type { ShapePlan } from '@/resolve/plan';
import { ruinedStructures } from '@/resolve/ruins';
import { place } from '../../motion/pose';
import { capFor, MeshPool, rough } from '../view';
import { Figure, restPose } from './figure';
import { CUT_SECONDS, onMap, Stock, yardsOf, type YardPlace } from './yards';

/** The log's top: where the top-sawyer's feet are. */
const LOG_TOP = SAW.logY + SAW.logR;
/** Logs waiting under the shed. */
const LOGS_WAITING = 2;

type Role = 'top' | 'pit' | 'pick' | 'split';
interface Crew {
  place: YardPlace;
  hands: { role: Role; fig: Figure }[];
}

interface State {
  stage: LifeStage;
  seed: number;
  places: YardPlace[];
  crews: Map<string, Crew>;
  stock: Stock;
  clock: number;
  pool: MeshPool;
}

const M = new Array<number>(16).fill(0);

/** Where the cut is along the log now (z in the shed's frame). */
const cutZ = (progress: number): number => LOG.cut0 + (LOG.cut1 - LOG.cut0) * progress;

/** Each hand's place in the yard: where he stands and facing which way. */
function spotOf(p: YardPlace, role: Role, progress: number): { at: { x: number; y: number; z: number }; heading: number } {
  const z = cutZ(progress);
  switch (role) {
    case 'top':
      return { at: onMap(p.at, 0, LOG_TOP, z + 0.14), heading: p.at.yaw + Math.PI };
    case 'pit':
      return { at: onMap(p.at, 0, 0.006, z - 0.14), heading: p.at.yaw };
    case 'pick': {
      const f = p.face ?? p.at;
      return { at: onMap(f, -0.12, 0, -0.06), heading: f.yaw };
    }
    case 'split':
      return { at: onMap(p.at, STACK.x + 0.02, 0, STACK.z + 0.25), heading: p.at.yaw + Math.PI };
  }
}

function crewOf(st: State, place: YardPlace, i: number): Crew {
  const roles: Role[] = place.kind === 'sawpit' ? ['top', 'pit'] : ['pick', 'split'];
  const seed = st.seed + 104729 * (i + 1);
  return {
    place,
    hands: roles.map((role, k) => ({ role, fig: new Figure(st.stage, seed, k, role === 'pick' ? pickMesh() : role === 'split' ? toolMesh('hammer') : null) })),
  };
}

function release(c: Crew): void {
  for (const h of c.hands) h.fig.release();
}

/** The working pose of a hand at time t (held drawings), with its hands on the saw or its tool. (As lights/main's.) */
function workPose(fig: Figure, role: Role, t: number, saw: number): Pose {
  const p = restPose();
  switch (role) {
    case 'top': {
      // Up the stroke he straightens, pulling the saw up; down it he bends to drive it.
      p.legL = 0.16;
      p.legR = -0.12;
      p.lean = 0.22 + (0.06 - saw) * 2.2;
      fig.grip(p, 1, [0.05, 0.2 + saw + 0.705 - LOG_TOP, 0.14]);
      fig.grip(p, -1, [-0.05, 0.2 + saw + 0.705 - LOG_TOP, 0.14]);
      break;
    }
    case 'pit': {
      p.legL = 0.12;
      p.legR = -0.1;
      p.lean = 0.04;
      fig.grip(p, 1, [0.04, 0.2 + saw + 0.012, 0.14]);
      fig.grip(p, -1, [-0.04, 0.2 + saw + 0.012, 0.14]);
      break;
    }
    case 'pick': {
      const up = Math.floor(t * 1.4) % 2 === 0;
      p.legL = 0.25;
      p.legR = -0.15;
      p.armR = up ? 2.7 : 0.8;
      p.armL = up ? 2.5 : 0.75;
      p.outL = p.outR = 0.12;
      p.lean = up ? -0.06 : 0.34;
      break;
    }
    case 'split': {
      Object.assign(p, poseOf('dig', t));
      const up = Math.floor(t * 1.8) % 2 === 0;
      p.armR = up ? 2.1 : 0.75;
      p.armL = 0.85;
      break;
    }
  }
  return p;
}

/** The saw's stroke: four held drawings a second, up and down by this much. */
const strokeOf = (t: number): number => [0, 0.06, 0, -0.06][Math.floor(t * 4) % 4]!;

const place3 = (p: { x: number; y: number; z: number }, yaw: number) => place(p.x, p.y, p.z, yaw, 1, 1, 1, M);

/** New yards get a crew (up to the cap), gone ones lose theirs; every yard's stock is kept. */
function crew(st: State): void {
  const keys = new Set(st.places.map((p) => p.key));
  st.stock.keep(keys);
  for (const [k, c] of st.crews) {
    if (keys.has(k)) continue;
    release(c);
    st.crews.delete(k);
  }
  const most = rough() ? 0 : capFor(6, 3, 0);
  let n = 0;
  st.places.forEach((place, i) => {
    st.stock.seen(place.key, st.clock);
    let c = st.crews.get(place.key);
    if (!c && n < most) st.crews.set(place.key, (c = crewOf(st, place, i)));
    if (c) {
      c.place = place;
      n++;
    }
  });
  // Over the cap now (a phone turned, the governor's rough levels): the last crews go.
  for (const [k, c] of [...st.crews].slice(most)) {
    release(c);
    st.crews.delete(k);
  }
}

function draw(st: State): void {
  const t = st.clock;
  for (const c of st.crews.values()) {
    const progress = st.stock.progress(c.place.key, t);
    const saw = strokeOf(t + c.place.at.x * 0.37);
    for (const h of c.hands) {
      const spot = spotOf(c.place, h.role, progress);
      h.fig.draw(workPose(h.fig, h.role, t + h.fig.look.scale * 3, saw), spot.at.x, spot.at.y, spot.at.z, spot.heading);
    }
  }
  st.pool.begin();
  for (const place of st.places) {
    const n = st.stock.stacks.get(place.key) ?? 0;
    const f = place.at;
    if (place.kind === 'sawpit') {
      st.pool.draw(`planks:${n}`, () => planksMesh(n), place3(onMap(f, RACK.x, 0, 0), f.yaw));
      st.pool.draw(`logs:${LOGS_WAITING}`, () => logsMesh(LOGS_WAITING), place3(onMap(f, LOGS.x, 0, 0), f.yaw));
      if (st.crews.has(place.key)) {
        const s = onMap(f, 0, 0.2 + strokeOf(st.clock + f.x * 0.37), cutZ(st.stock.progress(place.key, st.clock)));
        st.pool.draw('pit-saw', pitSawMesh, place3(s, f.yaw));
      } else {
        // Nobody drawn at it (the rough levels): leant against the near trestle, out of the way.
        const s = onMap(f, 0.2, 0, -0.3);
        st.pool.draw('pit-saw', pitSawMesh, compose(translation(s.x, s.y, s.z), rotationY(f.yaw), rotationX(-0.22)));
      }
    } else {
      st.pool.draw(`stones:${n}`, () => stonesMesh(n), place3(onMap(f, STACK.x, 0, STACK.z), f.yaw));
    }
  }
  st.pool.end();
}

const states = new WeakMap<LifeStage, State>();

/** The yards as the town shows them (tests, the console). */
export function freeYardsOn(stage: LifeStage): { yards: readonly { key: string; kind: string; stock: number; crew: readonly string[] }[] } | null {
  const st = states.get(stage);
  if (!st) return null;
  return { yards: st.places.map((p) => ({ key: p.key, kind: p.kind, stock: st.stock.stacks.get(p.key) ?? 0, crew: (st.crews.get(p.key)?.hands ?? []).map((h) => h.role) })) };
}

export default defineSystem<State>({
  id: 'pieces.free-yards',
  order: 45,
  create(ctx) {
    const st: State = { stage: ctx.stage, seed: ctx.seed, places: [], crews: new Map(), stock: new Stock(), clock: 0, pool: new MeshPool(ctx.stage) };
    states.set(ctx.stage, st);
    return st;
  },
  sync(st, next: { shape: ShapePlan }) {
    const ruined = ruinedStructures(next.shape);
    st.places = yardsOf(next.shape).filter((p) => !ruined.has(p.structure));
    crew(st);
  },
  update(st, dt) {
    if (st.places.length === 0 && st.crews.size === 0) {
      if (st.pool.live > 0) {
        st.pool.begin();
        st.pool.end();
      }
      return;
    }
    st.clock += dt;
    // A minute's cut done: one more on the stack (six at most), and the next begins.
    for (const p of st.places) if (st.clock - (st.stock.lastCut.get(p.key) ?? st.clock) >= CUT_SECONDS) st.stock.cut(p.key, st.clock);
    if (Math.floor(st.clock) !== Math.floor(st.clock - dt)) crew(st);
    draw(st);
  },
  dispose(st) {
    for (const c of st.crews.values()) release(c);
    st.crews.clear();
    st.pool.release();
    states.delete(st.stage);
  },
});
