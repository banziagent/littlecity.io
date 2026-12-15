// The barracks' soldiers at drill (Little City 1.1; pieces owner). Free build's barracks (R-K04, its yard by
// src/rules/roles/barracks.lib.ts, its fixed things K11) has its soldiers out in the drill yard all day: Empire's
// squads, which trained there, were cut (lights/main Slice 03), so this is a simple loop of its own.
//
//   the rank     three soldiers (two for a hall of three) side by side on the drill ground, in the barracks'
//                tabard (the banner's colour) and iron helmet, pikes at the shoulder: they stand, march out a
//                square in step, halt, turn about, march back, turn about again, and lunge with their pikes
//                twice together; then again, a round of DRILL seconds
//   the target   a fourth at the straw man in the yard's far corner, lunging at it with his pike now and then
//
// Soldiers are drawn as the castle's garrison are (src/life/people/garrison.system.ts): the town's little
// people in soldierLook, a pike in the right hand, on twos at PERSON.drawRate. A hall half-destroyed or worse
// (mischief) has nobody at drill until it is mended. Never in the way of anybody: the
// yard is fenced, and only they are in it. Caps: 3 barracks drawn (1 on a phone, none at the rough levels).

import type { Mat4Like } from '@/core/mat4';
import { CELL_H, DIR4, keyX, keyY, keyZ, type CellKey } from '@/core/grid';
import { rand } from '@/core/rand';
import { bannerColor } from '@/gen/flag/draw';
import { SLOT_INSET } from '@/gen/frames';
import { defineSystem, type InstanceHandle, type LifeStage } from '@/life/api';
import { TOOL_PIECE, toolMesh } from '@/parts/people/extras';
import { applyHold } from '@/parts/people/hands';
import { buildPerson, PIECES, rigOf, soldierLook, type Look, type Rig } from '@/parts/people/person';
import { poseOf, rigMatrices, type Pose } from '@/parts/people/pose';
import type { ShapePlan } from '@/resolve/plan';
import { ruinedStructures } from '@/resolve/ruins';
import { barracksColour } from '@/rules/decoration/K11.barracks.rule';
import { barracksOf, DRILL_OUT, type BarracksYard } from '@/rules/roles/barracks.lib';
import { PERSON } from '@/style/people';
import { capFor, rough } from '../view';

const HIDDEN: Mat4Like = [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, -60, 0, 1];
/** Seconds of one round of the drill. */
export const DRILL = 16;
/** Squares a second at the march. */
const PACE = 0.42;
/** How far apart the rank stand, squares. */
const FILE = 0.78;

interface Soldier {
  look: Look;
  rig: Rig;
  pieces: InstanceHandle[];
  pike: InstanceHandle;
}

interface Barracks {
  key: string;
  /** The rank: where each stands at the start (on the house's side of the drill ground), and the way out. */
  rank: { x: number; z: number }[];
  out: { x: number; z: number };
  y: number;
  /** The soldier at the target: where he stands and which way he faces. */
  atTarget: { x: number; z: number; heading: number };
  colour: string;
  soldiers: Soldier[];
}

interface State {
  stage: LifeStage;
  seed: number;
  list: Barracks[];
  shape: ShapePlan | null;
  tick: number;
}

const local = new Float32Array(96);
const world = new Float32Array(96);
const pikes = new Map<string, ReturnType<typeof toolMesh>>();

/** Where the rank stands and marches, and the target's man, for one barracks. */
function plan(shape: ShapePlan, y: BarracksYard): Omit<Barracks, 'soldiers'> {
  const { row, along, side, drill, cells } = y;
  const [ax, az] = DIR4[along]!, [sx, sz] = DIR4[side]!;
  const centre = (c: CellKey): { x: number; z: number } => ({ x: keyX(c) + 0.5, z: keyZ(c) + 0.5 });
  // The target, as K11 puts it: the yard square farthest out at the row's high end (its far corner if the yard is no deeper than the drill ground).
  const depth = (c: CellKey): number => Math.abs((keyX(c) - keyX(row[0]!)) * Math.abs(sx) + (keyZ(c) - keyZ(row[0]!)) * Math.abs(sz));
  const alongOf = (c: CellKey): number => (along === 1 ? keyX(c) : keyZ(c));
  const far = [...cells].sort((a, b) => depth(b) - depth(a) || alongOf(b) - alongOf(a) || a - b)[0]!;
  const t = centre(far);
  if (depth(far) <= DRILL_OUT) [t.x, t.z] = [t.x + (sx + ax) * SLOT_INSET, t.z + (sz + az) * SLOT_INSET];
  const toTarget = Math.atan2(ax, az);
  const atTarget = { x: t.x - ax * 0.55, z: t.z - az * 0.55, heading: toTarget };
  // The rank: on the drill ground's first squares out from the house, kept off its last square along (the target's man's).
  const span = Math.max(1, drill.length - 1);
  const n = Math.min(3, span);
  const first = centre(drill.from);
  const mid = (span - 1) / 2;
  const rank: { x: number; z: number }[] = [];
  for (let i = 0; i < n; i++) {
    const u = mid + (i - (n - 1) / 2) * FILE;
    rank.push({ x: first.x + ax * u - sx * 0.12, z: first.z + az * u - sz * 0.12 });
  }
  const colour = bannerColor(barracksColour(shape.world as never, row[Math.floor(row.length / 2)]!));
  const anchor = Math.min(...row);
  return { key: `barracks@${anchor}`, rank, out: { x: sx, z: sz }, y: keyY(row[0]!) * CELL_H, atTarget, colour };
}

function soldierOf(stage: LifeStage, seed: number, i: number, colour: string, key: string): Soldier {
  const look = soldierLook((rand(seed, 'drill', key, i) * 1e9) >>> 0, colour);
  const meshes = buildPerson(look, `drill-${key}-${i}`);
  let pike = pikes.get(colour);
  if (!pike) pikes.set(colour, (pike = toolMesh('pike', colour)));
  return { look, rig: rigOf(look), pieces: PIECES.map((p) => stage.spawnMesh(meshes[p], HIDDEN)), pike: stage.spawnMesh(pike, HIDDEN) };
}

function release(b: Barracks): void {
  for (const s of b.soldiers) {
    for (const p of s.pieces) p.release();
    s.pike.release();
  }
  b.soldiers = [];
}

/** world = T(x, y, z) · Ry(heading) · S(scale) · local, for the five pieces. */
function draw(s: Soldier, pose: Pose, x: number, y: number, z: number, heading: number): void {
  applyHold(pose, s.rig, { tool: 'pike', load: null, hold: null, anchor: null });
  rigMatrices(s.look, pose, local, 0, s.rig);
  const sc = s.look.scale, c = Math.cos(heading) * sc, sn = Math.sin(heading) * sc;
  for (let i = 0; i < 5; i++) {
    const k = i * 16;
    for (let col = 0; col < 4; col++) {
      const o = k + col * 4;
      const lx = local[o]!, ly = local[o + 1]!, lz = local[o + 2]!;
      world[o] = c * lx + sn * lz + (col === 3 ? x : 0);
      world[o + 1] = sc * ly + (col === 3 ? y : 0);
      world[o + 2] = -sn * lx + c * lz + (col === 3 ? z : 0);
      world[o + 3] = col === 3 ? 1 : 0;
    }
    s.pieces[i]!.setMatrix(world.subarray(k, k + 16));
  }
  const p = TOOL_PIECE.pike * 16;
  s.pike.setMatrix(world.subarray(p, p + 16));
}

const at = (): Pose => ({ legL: 0, legR: 0, armL: 0, armR: 0, outL: 0.08, outR: 0.08, lean: 0, lift: 0, twist: 0 });
const lunge = (k: number): Pose => ({ ...at(), legL: 0.42 * k, legR: -0.3 * k, lean: 0.38 * k, lift: -0.03 * k });

/**
 * The rank's drill at time t of the round: how far out (squares), how far round (0 facing out, 1 facing back,
 * 2 out again: half turns), and the pose.
 */
export function drillAt(t: number): { out: number; turn: number; pose: Pose } {
  const walk = 1 / PACE;
  // stand 2 · march out · halt 1.5 · turn 0.6 · march back · turn 0.6 · lunge, lunge · stand
  const a = 2, b = a + walk, c = b + 1.5, d = c + 0.6, e = d + walk, f = e + 0.6;
  if (t < a) return { out: 0, turn: 0, pose: at() };
  if (t < b) return { out: (t - a) * PACE, turn: 0, pose: poseOf('walk', ((t - a) * 1.6) % 1) };
  if (t < c) return { out: 1, turn: 0, pose: at() };
  if (t < d) return { out: 1, turn: (t - c) / 0.6, pose: poseOf('walk', ((t - c) * 1.6) % 1) };
  if (t < e) return { out: 1 - (t - d) * PACE, turn: 1, pose: poseOf('walk', ((t - d) * 1.6) % 1) };
  if (t < f) return { out: 0, turn: 1 + (t - e) / 0.6, pose: poseOf('walk', ((t - e) * 1.6) % 1) };
  // Two lunges together, a beat each, then at ease till the round comes again.
  const l = t - f;
  if (l < 3) return { out: 0, turn: 0, pose: lunge(Math.max(0, Math.sin((l % 1.5) / 1.5 * Math.PI))) };
  return { out: 0, turn: 0, pose: at() };
}

function step(st: State, time: number): void {
  for (const b of st.list) {
    if (b.soldiers.length === 0) continue;
    const t = ((time % DRILL) + DRILL) % DRILL;
    const d = drillAt(t);
    const heading = Math.atan2(b.out.x, b.out.z) + d.turn * Math.PI;
    b.rank.forEach((r, i) => {
      draw(b.soldiers[i]!, { ...d.pose }, r.x + b.out.x * d.out, b.y, r.z + b.out.z * d.out, heading);
    });
    // The target's man: a lunge at the straw man every few seconds, at ease between.
    const m = b.soldiers[b.rank.length];
    if (m) {
      const k = (time + 1.3) % 2.6;
      draw(m, k < 0.9 ? lunge(Math.sin((k / 0.9) * Math.PI)) : at(), b.atTarget.x, b.y, b.atTarget.z, b.atTarget.heading);
    }
  }
}

const states = new WeakMap<LifeStage, State>();

/** The barracks at drill (tests, the console): each one's soldiers, where they stand. */
export function drillOn(stage: LifeStage): { barracks: readonly { key: string; soldiers: number; colour: string }[] } | null {
  const st = states.get(stage);
  if (!st) return null;
  return { barracks: st.list.map((b) => ({ key: b.key, soldiers: b.soldiers.length, colour: b.colour })) };
}

export default defineSystem<State>({
  id: 'pieces.drill',
  order: 46,
  create(ctx) {
    const st: State = { stage: ctx.stage, seed: ctx.seed, list: [], shape: null, tick: -1 };
    states.set(ctx.stage, st);
    return st;
  },
  sync(st, next: { shape: ShapePlan }) {
    st.shape = next.shape;
    const old = new Map(st.list.map((b) => [b.key, b] as const));
    const most = rough() ? 0 : capFor(3, 1, 0);
    const ruined = ruinedStructures(next.shape);
    st.list = barracksOf(next.shape).filter((y) => !ruined.has(y.house)).map((y, i) => {
      const p = plan(next.shape, y);
      const was = old.get(p.key);
      old.delete(p.key);
      const want = i < most ? p.rank.length + 1 : 0;
      if (was && was.colour === p.colour && was.rank.length === p.rank.length && was.soldiers.length === want) return { ...p, soldiers: was.soldiers };
      if (was) release(was);
      const soldiers: Soldier[] = [];
      for (let k = 0; k < want; k++) soldiers.push(soldierOf(st.stage, st.seed, k, p.colour, p.key));
      return { ...p, soldiers };
    });
    for (const b of old.values()) release(b);
    st.tick = -1;
  },
  update(st, _dt, signals) {
    if (st.list.length === 0) return;
    const time = signals.time.seconds;
    // On twos, as the town's people are drawn.
    const tick = Math.floor(time * PERSON.drawRate);
    if (tick === st.tick) return;
    st.tick = tick;
    step(st, time);
  },
  dispose(st) {
    for (const b of st.list) release(b);
    st.list = [];
    states.delete(st.stage);
  },
});
