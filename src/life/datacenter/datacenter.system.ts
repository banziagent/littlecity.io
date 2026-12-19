// The data center, alive (R-M13, L76). For every data center in town: the fans on its roof turn (they
// spin up when it is new, and a fan goes with its cooler when that part of the roof is wrecked, back when
// it is mended); and, where it has a door on
// clear ground, the protest (picket.ts) and the robot are drawn in front of it, piece by piece like the
// garrison (src/life/people/garrison.system.ts): townspeople with placards, tomatoes on the wall, the
// shutter rolling up, the laser, somebody blackened and seeing stars.
//
// The bottle of spirits is the only thing here that changes the town, and it does so through the game's
// own mischief: `director.torch` (src/life/mischief/director.ts) blows the door in (its column comes down
// in the building's own chunks, with a bomb's bang and dust, and those standing near are blown off their
// feet) and sets what is left alight; the mischief systems draw all of it, the town's brigade and builders
// answer as they do to any wreck, and the column is rebuilt in scaffolding. Nothing of the protest is saved.
//
// Cost: figures are drawn on twos at the crowd's rate and only when their drawing changed; fans,
// tomatoes, lamps and the laser are "air" (src/gen/airborne.ts: moving them redraws no shade); a hall
// off screen is not drawn at all, and from far off at half the rate. Scratch matrices, no allocation a frame.

import { CELL_H, keyX, keyY, keyZ, neighbor, NO_CELL, turn, type CellKey, type Dir4 } from '@/core/grid';
import type { Mat4Like } from '@/core/mat4';
import { rand } from '@/core/rand';
import { MeshBuilder, type MeshData } from '@/gen/mesh';
import { t } from '@/i18n';
import { mistPuff } from '@/parts/actors/kit';
import { SHUTTER_AT } from '@/parts/actors/data-center.part';
import { BAY, BAY_LAMP } from '@/parts/monuments/server-hall';
import { bodyToFigure, handOf, aimArm } from '@/parts/people/hands';
import { buildPerson, lookOf, PIECES, rigOf, type Look, type Rig } from '@/parts/people/person';
import { poseOf, rigMatrices, sitDrop, type Pose } from '@/parts/people/pose';
import { dazeStarMesh, popMesh } from '@/parts/people/scuffle-art';
import type { DressingPlan, NavGraph, ShapePlan, StructureId } from '@/resolve/plan';
import { bayFrame, COOLER, roofOf, roofY, type Bay } from '@/rules/roles/data-center.lib';
import { DAMAGE_COLORS } from '@/style/damage';
import { ruinStage } from '@/world/damage';
import { PERSON } from '@/style/people';
import { defineSystem, type InstanceHandle, type LifeStage, type SpawnSpec } from '../api';
import { carryOf } from '../feedback/carry';
import { fxOf } from '../fx/fx';
import { setMoreObstacles } from '../doors/table';
import { critterPose, crittersOf } from '../mischief/critters';
import { mischiefOf } from '../mischief/director';
import { flameMesh } from '../mischief/meshes';
import { glide } from '../motion/ease';
import { place } from '../motion/pose';
import { Twos } from '../motion/twos';
import { phoneSized } from '../quality';
import { piecesBy, placePieces } from '../people/garrison.system';
import { cameraAngles, facing } from '../people/people.system';
import { createRouter } from '../people/route';
import { outdoors, trackOf, type Track } from '../people/track';
import { beamMesh, bottleMesh, BOTTLE_TIP, captchaMesh, lampMesh, pilotsMesh, placardMesh, robotBody, robotHead, ROBOT, rotorMesh, sootMesh, splatMesh, tomatoMesh, type Placard } from './art';
import { createPicket, PICKET, picketSize, type Forecourt, type Picket, type Protester } from './picket';

/** What the placards say, in the order they are handed out; the slogans in the player's language. */
export const placards = (): Placard[] => [{ picture: 'no-cloud' }, { slogan: t('NO AI') }, { slogan: t('GIVE BACK OUR WATER') }, { slogan: t('I AM NOT A ROBOT') }, { picture: 'no-robot' }, { slogan: t('TOUCH GRASS') }];

/** Seconds a doused bottle's splash burns. */
const FUEL = 11;
const IDENTITY = [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1];
const RING: SpawnSpec = { actor: 'dust-ring' };

interface Fig {
  /** Its name among the things mischief can throw (src/life/mischief/critters.ts). */
  cid: string;
  look: Look;
  rig: Rig;
  handles: InstanceHandle[] | null;
  /** The same figure blackened (made the first time they are zapped), and its eyes and hair. */
  black: InstanceHandle[] | null;
  soot: InstanceHandle | null;
  sign: InstanceHandle | null;
  last: Float32Array;
  lastSign: Float32Array;
  charred: boolean;
  shown: boolean;
}

interface Splat {
  h: InstanceHandle;
  age: number;
  x: number;
  y: number;
  z: number;
}

interface Crowd {
  id: string;
  picket: Picket;
  trails: (Track | null)[];
  figs: Fig[];
  robot: { body: InstanceHandle; head: InstanceHandle; scan: InstanceHandle; beam: InstanceHandle; captcha: [InstanceHandle, InstanceHandle] } | null;
  lamp: InstanceHandle | null;
  pilots: InstanceHandle[] | null;
  tomatoes: InstanceHandle[];
  bottle: { h: InstanceHandle; flame: InstanceHandle } | null;
  stars: InstanceHandle[] | null;
  wisp: InstanceHandle | null;
  flash: { h: InstanceHandle; age: number } | null;
  splats: Splat[];
  tick: number;
  seed: number;
  /** How far up the shutter was last drawn, and whether it was riding a bouncing hall. */
  door: number;
  carried: boolean;
  /** Where each stands, for the residents to walk round (src/life/doors/table.ts). */
  bodies: { x: number; y: number; z: number }[];
}

interface Hall {
  key: string;
  sid: StructureId;
  cells: readonly CellKey[];
  /** What its fans were made for. */
  roof: string;
  /** `col`: the cells of the column it stands on; `up`: its cooler stands (the column is not broken). */
  fans: { h: InstanceHandle; x: number; y: number; z: number; angle: number; speed: number; col: CellKey[]; up: boolean }[];
  twos: Twos;
  /** 0 stopped to 1 running. */
  power: number;
  sound: boolean;
  bay: Bay | null;
  shutter: string | null;
  /** The blocks a bottle at the door sets alight, and those it knocks about (and how hard). */
  torch: CellKey[];
  breach: { cell: CellKey; amount: number }[];
  crowd: Crowd | null;
  /** The middle of it, for the sleep test. */
  cx: number;
  cy: number;
  cz: number;
}

interface State {
  halls: Map<string, Hall>;
  /** Protests whose data center is gone: they cheer and walk off. */
  leaving: Crowd[];
  shape: ShapePlan | null;
  /** No town has been dressed yet: a data center found in the first one was there before we looked (its protest is under way). */
  opening: boolean;
}

// ── scratch ──
const local = new Float32Array(96);
const world = new Float32Array(96);
const m4 = new Array<number>(16).fill(0);
const m4b = new Array<number>(16).fill(0);
const hand: [number, number, number] = [0, 0, 0];

interface View {
  getCamera?(): { zoom: number };
  getEyeCamera?(): unknown;
  worldToScreen?(p: [number, number, number]): [number, number];
  canvas?: { clientWidth: number; clientHeight: number };
}
const viewOf = (): View | undefined => (globalThis as { __lc?: { view?: View } }).__lc?.view;
const probe: [number, number, number] = [0, 0, 0];

/** 0: off screen (asleep); 1: far off (drawn at half rate); 2: in view. Where nothing says (tests, tools): in view. */
function wakeOf(x: number, y: number, z: number): 0 | 1 | 2 {
  const view = viewOf();
  if (!view?.worldToScreen || !view.canvas || view.canvas.clientWidth === 0) return 2;
  if (view.getEyeCamera?.()) return 2;
  probe[0] = x;
  probe[1] = y;
  probe[2] = z;
  const [sx, sy] = view.worldToScreen(probe);
  const W = view.canvas.clientWidth, H = view.canvas.clientHeight;
  // (Generous: the hall is tall, its forecourt and those who fled reach a few cells out.)
  const margin = 420;
  if (sx < -margin || sx > W + margin || sy < -margin || sy > H + margin) return 0;
  return (view.getCamera?.().zoom ?? 6) < 2.6 ? 1 : 2;
}

/** A matrix: at (x, y, z), turned `yaw` about Y then `pitch` about X then `roll` about Z, scaled. Written into `out`. */
function pose3(out: number[], x: number, y: number, z: number, yaw: number, pitch: number, roll: number, sx: number, sy = sx, sz = sx): number[] {
  const cy = Math.cos(yaw), sny = Math.sin(yaw), cp = Math.cos(pitch), sp = Math.sin(pitch), cr = Math.cos(roll), sr = Math.sin(roll);
  // R = Ry · Rx · Rz, column-major.
  const xx = cy * cr + sny * sp * sr, xy = cp * sr, xz = -sny * cr + cy * sp * sr;
  const yx = -cy * sr + sny * sp * cr, yy = cp * cr, yz = sny * sr + cy * sp * cr;
  const zx = sny * cp, zy = -sp, zz = cy * cp;
  out[0] = xx * sx; out[1] = xy * sx; out[2] = xz * sx; out[3] = 0;
  out[4] = yx * sy; out[5] = yy * sy; out[6] = yz * sy; out[7] = 0;
  out[8] = zx * sz; out[9] = zy * sz; out[10] = zz * sz; out[11] = 0;
  out[12] = x; out[13] = y; out[14] = z; out[15] = 1;
  return out;
}

/**
 * The matrix of a flat ribbon of light (art.ts beamMesh: one unit along +Z, one wide across X, facing +Y)
 * from a to b, `w` wide, turned about its own length to face the reader. Written into `out`.
 */
function ribbon(out: number[], ax: number, ay: number, az: number, bx: number, by: number, bz: number, w: number, cam: { yaw: number; pitch: number }): number[] {
  const dx = bx - ax, dy = by - ay, dz = bz - az;
  // Toward the reader (the Z column of people.system's `facing`).
  const cx = Math.sin(cam.yaw) * Math.cos(cam.pitch), cy = Math.sin(cam.pitch), cz = Math.cos(cam.yaw) * Math.cos(cam.pitch);
  // Across: square to the beam and to the line of sight. Up: square to both of those (it faces the reader).
  let wx = dy * cz - dz * cy, wy = dz * cx - dx * cz, wz = dx * cy - dy * cx;
  const wl = Math.hypot(wx, wy, wz) || 1;
  wx /= wl;
  wy /= wl;
  wz /= wl;
  let ux = wy * dz - wz * dy, uy = wz * dx - wx * dz, uz = wx * dy - wy * dx;
  const ul = Math.hypot(ux, uy, uz) || 1;
  ux /= ul;
  uy /= ul;
  uz /= ul;
  out[0] = wx * w; out[1] = wy * w; out[2] = wz * w; out[3] = 0;
  out[4] = ux * w; out[5] = uy * w; out[6] = uz * w; out[7] = 0;
  out[8] = dx; out[9] = dy; out[10] = dz; out[11] = 0;
  out[12] = ax; out[13] = ay; out[14] = az; out[15] = 1;
  return out;
}

/** out = a · b (both 4 × 4, column-major), for the shutter's carry. */
function mul(out: number[], a: Mat4Like, b: Mat4Like): number[] {
  for (let c = 0; c < 4; c++) {
    const b0 = b[c * 4]!, b1 = b[c * 4 + 1]!, b2 = b[c * 4 + 2]!, b3 = b[c * 4 + 3]!;
    for (let r = 0; r < 4; r++) out[c * 4 + r] = a[r]! * b0 + a[4 + r]! * b1 + a[8 + r]! * b2 + a[12 + r]! * b3;
  }
  return out;
}

let wispMesh: MeshData | null = null;
function wisp(): MeshData {
  if (wispMesh) return wispMesh;
  const b = new MeshBuilder({ ink: 'dc-wisp' });
  mistPuff(b, 1);
  return (wispMesh = b.build());
}

// ── the town's side: where things are ──

/** A trail for each protester: from the forecourt out along the walking graph to their own corner, a doorstep where one is near. */
function trailsFor(nav: NavGraph, bay: Bay, sid: StructureId, count: number, seed: number): (Track | null)[] {
  const none = Array.from({ length: count }, () => null);
  const front = neighbor(bay.cell, bay.dir);
  if (front === NO_CELL) return none;
  // From the row behind the marchers where there is one, so the ways out lead off from the wall and not along it.
  const behind = bay.deep ? neighbor(front, bay.dir) : NO_CELL;
  const start = (behind === NO_CELL ? undefined : nav.nodeAt.get(behind)) ?? nav.nodeAt.get(front);
  if (start === undefined) return none;
  // Out of doors from the forecourt, breadth first: how many cells off each node is.
  const depth = new Int16Array(nav.nodes.length).fill(-1);
  const queue = [start];
  depth[start] = 0;
  for (let h = 0; h < queue.length; h++) {
    const u = queue[h]!;
    if (depth[u]! >= 9) continue;
    for (let k = nav.linkStart[u]!; k < nav.linkStart[u + 1]!; k++) {
      const l = nav.links[nav.linkOf[k]!]!;
      if (l.via === 'interior') continue;
      const v = l.a === u ? l.b : l.a;
      if (depth[v] !== -1) continue;
      depth[v] = depth[u]! + 1;
      queue.push(v);
    }
  }
  const doorstep = new Set<number>();
  for (const d of nav.doors) if (d.node >= 0 && d.structure !== sid && !d.hatch) doorstep.add(d.node);
  // Far enough to be a walk, near enough to be seen coming: doorsteps first, then anywhere.
  const pool = queue.filter((n) => depth[n]! >= 4);
  if (pool.length === 0) return none;
  const score = (n: number): number => (doorstep.has(n) ? 100 : 0) + depth[n]! + rand(seed, 'trail', n) * 2;
  const picked: number[] = [];
  const far = (n: number): number => {
    let d = Infinity;
    const c = nav.nodes[n]!.cell;
    for (const q of picked) d = Math.min(d, Math.abs(keyX(nav.nodes[q]!.cell) - keyX(c)) + Math.abs(keyZ(nav.nodes[q]!.cell) - keyZ(c)));
    return d;
  };
  for (let i = 0; i < count; i++) {
    // The best that is not on top of one already taken; failing that, share.
    let best = -1, bestScore = -Infinity;
    for (const n of pool) {
      const s = score(n) + Math.min(6, far(n)) * 30;
      if (s > bestScore) {
        bestScore = s;
        best = n;
      }
    }
    picked.push(best);
  }
  const router = createRouter(nav);
  return picked.map((to) => {
    const route = router.find(start, to);
    return route && outdoors(nav, route) ? trackOf(nav, [route], false) : null;
  });
}

function forecourtOf(bay: Bay): Forecourt {
  const f = bayFrame(bay);
  return { x: f.x, y: f.y, z: f.z, nx: f.nx, nz: f.nz, ux: f.ux, uz: f.uz, left: bay.left, right: bay.right, deep: bay.deep };
}

function newCrowd(hall: Hall, nav: NavGraph, seed: number, underWay: boolean): Crowd {
  const bay = hall.bay!;
  const ground = forecourtOf(bay);
  const count = picketSize(ground, phoneSized());
  const trails = trailsFor(nav, bay, hall.sid, count, seed);
  const figs: Fig[] = [];
  for (let i = 0; i < count; i++) {
    const look = lookOf(seed * 31 + i * 7 + 5, false);
    figs.push({ cid: `dc${hall.key}-p${i}`, look, rig: rigOf(look), handles: null, black: null, soot: null, sign: null, last: new Float32Array(80), lastSign: new Float32Array(16), charred: false, shown: true });
  }
  return { id: `dc${hall.key}`, picket: createPicket(ground, count, trails, seed, underWay), trails, figs, robot: null, lamp: null, pilots: null, tomatoes: [], bottle: null, stars: null, wisp: null, flash: null, splats: [], tick: -1, seed, door: -1, carried: false, bodies: figs.map(() => ({ x: 0, y: 0, z: 0 })) };
}

function dropCrowd(c: Crowd): void {
  for (const f of c.figs) {
    for (const h of f.handles ?? []) h.release();
    for (const h of f.black ?? []) h.release();
    f.soot?.release();
    f.sign?.release();
  }
  if (c.robot) for (const h of [c.robot.body, c.robot.head, c.robot.scan, c.robot.beam, ...c.robot.captcha]) h.release();
  c.lamp?.release();
  for (const h of c.pilots ?? []) h.release();
  for (const h of c.tomatoes) h.release();
  c.bottle?.h.release();
  c.bottle?.flame.release();
  for (const h of c.stars ?? []) h.release();
  c.wisp?.release();
  c.flash?.h.release();
  for (const s of c.splats) s.h.release();
}

function dropHall(h: Hall): void {
  for (const f of h.fans) f.h.release();
  h.fans = [];
}

// ── drawing ──

const STILL: Pose = { legL: 0, legR: 0, armL: 0, armR: 0, outL: 0.1, outR: 0.1, lean: 0, lift: 0, twist: 0 };

/** The pose of one protester now (its arms as the act wants them); returns the hips' drop (sitting). */
function poseFor(p: Protester, c: Crowd, f: Fig, seconds: number, into: { pose: Pose; drop: number; pitch: number }): void {
  const k = c.picket;
  const s = (p.index * 0.173) % 1;
  let pose: Pose;
  into.drop = 0;
  into.pitch = 0;
  const beat = k.beat >= 0 ? Math.floor(k.beat / PICKET.beat) % 2 : -1;
  if (p.act === 'flung') {
    pose = poseOf('dive', 0);
    pose.lean = -0.5;
    into.pitch = -Math.min(1, p.actT / PICKET.flung) * 1.1;
  } else if (p.act === 'down') pose = poseOf('lie', p.actT, s);
  else if (p.act === 'sit') {
    pose = poseOf('sit', p.actT, s);
    // Swaying, a hand to the head.
    pose.twist = Math.sin(p.actT * 3) * 0.25;
    pose.armL = 2.4;
    pose.outL = 0.5;
    into.drop = sitDrop(f.rig, 0);
  } else if (p.act === 'dust') pose = poseOf('dust', p.actT, s);
  else if (p.moving) pose = poseOf(p.running ? 'panic' : 'walk', p.stride, s);
  else if (p.act === 'gasp') pose = poseOf('hop', p.actT, s);
  else if (k.mood === 'leave') pose = poseOf('hop', seconds, s);
  else if (k.mood === 'watch') pose = p.index % 3 === 0 ? poseOf('cheer', seconds, s) : poseOf('look', seconds, s);
  else if (beat >= 0) {
    // On the beat: fists up one then the other, a little bounce (the same drawing for all: they chant as one).
    pose = { ...STILL };
    pose.armL = beat === 0 ? 2.75 : 2.2;
    pose.outL = 0.3;
    pose.armR = beat === 0 ? 2.2 : 2.75;
    pose.outR = 0.3;
    pose.lift = beat === 0 ? 0.026 : 0;
    pose.lean = 0.06;
  } else pose = poseOf('stand', seconds, s);
  // ── the arms' own business ──
  if (p.act === 'throw' || p.act === 'hurl') {
    const at = p.act === 'throw' ? PICKET.throwAt : PICKET.hurlAt;
    const wind = p.act === 'throw' ? 0 : 0.5;
    if (p.actT < wind) {
      // Holding the bottle up: a look at it, alight.
      pose.armR = 1.5;
      pose.outR = 0.25;
      pose.twist = 0.2;
    } else if (p.actT < at) {
      pose.armR = -1.25;
      pose.outR = 0.35;
      pose.lean = -0.16;
      pose.twist = -0.45;
      pose.legL = 0.3;
      pose.legR = -0.25;
    } else if (p.actT < at + 0.16) {
      pose.armR = 2.5;
      pose.outR = 0.1;
      pose.lean = 0.26;
      pose.twist = 0.3;
      pose.legL = -0.25;
      pose.legR = 0.3;
    } else {
      pose.armR = 0.8;
      pose.lean = 0.12;
    }
  }
  const holding = p.sign >= 0 && !p.dropped && p.act !== 'flung' && p.act !== 'down' && p.act !== 'sit' && p.act !== 'dust';
  if (holding) {
    // The sign's hand: high over the shoulder, or (hiding) out in front of the chest. It pumps on the beat.
    const up = p.signUp;
    const pump = beat === 0 ? 0.05 : beat === 1 ? -0.015 : 0;
    const bob = p.moving ? Math.sin(p.stride * Math.PI * 2) * 0.012 : 0;
    aimArm(pose, f.rig, 1, [f.rig.shoulderX + 0.012 - 0.05 * (1 - up), f.rig.shoulderY + 0.3 * up - 0.02 * (1 - up) + pump + bob, 0.06 + 0.2 * (1 - up)]);
  }
  into.pose = pose;
}
const posed = { pose: STILL, drop: 0, pitch: 0 };

function figureHandles(stage: LifeStage, c: Crowd, i: number, black: boolean): InstanceHandle[] {
  const f = c.figs[i]!;
  const char = DAMAGE_COLORS.char, deep = DAMAGE_COLORS.charDeep;
  const look: Look = black ? { ...f.look, skin: char, hair: deep, top: deep, bottom: char, hatColor: deep } : f.look;
  const meshes = buildPerson(look, `${c.id}-p${i}${black ? 'b' : ''}`);
  return PIECES.map((piece) => stage.spawnMesh(meshes[piece], IDENTITY));
}

function drawCrowd(stage: LifeStage, c: Crowd, seconds: number, cam: { yaw: number; pitch: number }): void {
  const k = c.picket;
  const g = k.ground;
  for (const p of k.protesters) {
    const f = c.figs[p.index]!;
    const show = p.scale > 0.02;
    if (!show) {
      if (f.shown) {
        f.shown = false;
        for (const h of f.handles ?? []) h.setVisible(false);
        for (const h of f.black ?? []) h.setVisible(false);
        f.soot?.setVisible(false);
        f.sign?.setVisible(false);
      }
      continue;
    }
    f.handles ??= figureHandles(stage, c, p.index, false);
    if (p.charred && !f.black) {
      f.black = figureHandles(stage, c, p.index, true);
      f.soot = stage.spawnMesh(sootMesh(f.rig.headY, f.rig.head), IDENTITY);
    }
    if (!f.shown || f.charred !== p.charred) {
      f.shown = true;
      f.charred = p.charred;
      for (const h of f.handles) h.setVisible(!p.charred);
      for (const h of f.black ?? []) h.setVisible(p.charred);
      f.soot?.setVisible(p.charred);
      f.last[15] = NaN;
    }
    // Mischief: blown about or in the Hand, thrown as a whole (src/life/mischief/critters.ts).
    const held = critterPose(stage, f.cid, 'protester', p.x, p.y, p.z, p.heading, 0.46, f.look.scale);
    poseFor(p, c, f, seconds, posed);
    const pose = held ? poseOf('dive', 0) : posed.pose;
    rigMatrices(f.look, pose, local, held ? 0 : posed.drop, f.rig);
    const scale = f.look.scale * Math.min(1, p.scale);
    if (held) piecesBy(5, held, local, world);
    else if (posed.pitch !== 0) {
      // Flung: the whole figure tipped back about its feet.
      pose3(m4, p.x, p.y, p.z, p.heading, posed.pitch, 0, scale);
      piecesBy(5, m4, local, world);
    } else placePieces(5, p.x, p.y, p.z, p.heading, scale, local, world);
    let same = true;
    for (let i = 0; same && i < 80; i++) same = f.last[i] === world[i];
    if (!same) {
      f.last.set(world.subarray(0, 80));
      const hs = p.charred && f.black ? f.black : f.handles;
      for (let i = 0; i < 5; i++) hs[i]!.setMatrix(world.subarray(i * 16, i * 16 + 16));
      if (p.charred && f.soot) f.soot.setMatrix(world.subarray(0, 16));
    }
    // ── the sign ──
    if (p.sign < 0) continue;
    if (!f.sign) {
      const all = placards();
      f.sign = stage.spawnMesh(placardMesh(all[p.sign % all.length]!, p.sign), IDENTITY);
    }
    if (p.dropped) {
      // Knocked out of the hand: flat on the ground.
      pose3(m4, p.dropped.x, g.y + 0.012, p.dropped.z, p.dropped.yaw, -Math.PI / 2, 0, 1);
    } else if (held) {
      pose3(m4, held[12]!, held[13]! + 0.1, held[14]!, cam.yaw, 0, 0.5, 1);
    } else {
      const fh = bodyToFigure(handOf(pose, f.rig, 1), pose, f.rig);
      hand[0] = fh[0];
      hand[1] = fh[1];
      hand[2] = fh[2];
      const c0 = Math.cos(p.heading) * scale, s0 = Math.sin(p.heading) * scale;
      const hx = p.x + c0 * hand[0] + s0 * hand[2], hy = p.y + scale * hand[1], hz = p.z - s0 * hand[0] + c0 * hand[2];
      // Held up, its face is turned to the reader (as a speech balloon is); as a shield it faces the way they do.
      const up = p.signUp;
      const sway = p.moving ? Math.sin(p.stride * Math.PI * 2) * 0.1 : k.beat >= 0 ? (Math.floor(k.beat / PICKET.beat) % 2 === 0 ? 0.09 : -0.07) : 0.03 * Math.sin(seconds * 1.3 + p.index);
      const lean = ((p.index * 37) % 7) / 7 - 0.5;
      const dy = Math.atan2(Math.sin(cam.yaw - p.heading), Math.cos(cam.yaw - p.heading));
      const yaw = p.heading + dy * up + lean * 0.35 * up;
      pose3(m4, hx, hy - (1 - up) * 0.05, hz, yaw, 0, sway + lean * 0.18, Math.min(1, p.scale));
    }
    let moved = false;
    for (let i = 0; !moved && i < 16; i++) moved = f.lastSign[i] !== m4[i];
    if (moved) {
      f.lastSign.set(m4);
      f.sign.setMatrix(m4);
    }
    f.sign.setVisible(true);
  }
}

/** The things that travel or flash: drawn every frame (the robot, what is in the air, the laser, lamps). */
function drawQuick(stage: LifeStage, hall: Hall | null, c: Crowd, dt: number, seconds: number, cam: { yaw: number; pitch: number }): void {
  const k = c.picket;
  const g = k.ground;
  const R = k.robot;
  const outward = Math.atan2(g.nx, g.nz);
  // ── the shutter and what shows behind it ──
  // (Not air: set only when it moved, or the page redraws its ground shade for nothing.)
  const carried = hall ? carryOf(stage, hall.sid) : null;
  if (hall?.shutter && (R.door !== c.door || carried || c.carried)) {
    const sh = stage.instance(hall.shutter);
    c.door = R.door;
    c.carried = carried !== null;
    if (sh) {
      // base · T(head) · S(1, shut, 1) · T(−head): rolled up toward its head.
      const shut = 1 - 0.93 * R.door;
      pose3(m4, 0, SHUTTER_AT[1] * (1 - shut), 0, 0, 0, 0, 1, shut, 1);
      mul(m4b, sh.base, m4);
      sh.setMatrix(carried ? mul(m4, carried, m4b) : m4b);
    }
  }
  if (R.lamp || c.lamp) {
    c.lamp ??= stage.spawnMesh(lampMesh(), IDENTITY);
    const on = R.lamp && Math.floor(seconds * 5) % 2 === 0;
    c.lamp.setVisible(on);
    if (on) c.lamp.setMatrix(place(g.x + g.ux * BAY_LAMP[0] + g.nx * BAY_LAMP[2], g.y + BAY_LAMP[1], g.z + g.uz * BAY_LAMP[0] + g.nz * BAY_LAMP[2], 0, 1.25, 1.25, 1.25, m4));
  }
  if (R.door > 0.25 || c.pilots) {
    c.pilots ??= [0, 1, 2].map((i) => stage.spawnMesh(pilotsMesh(i), IDENTITY));
    const which = R.door > 0.25 ? Math.floor(seconds * 3) % 3 : -1;
    for (let i = 0; i < c.pilots.length; i++) {
      c.pilots[i]!.setVisible(i === which);
      if (i === which) c.pilots[i]!.setMatrix(place(g.x, g.y, g.z, outward, 1, 1, 1, m4));
    }
  }
  // ── the robot ──
  if (R.visible || c.robot) {
    c.robot ??= { body: stage.spawnMesh(robotBody(), IDENTITY), head: stage.spawnMesh(robotHead(), IDENTITY), scan: stage.spawnMesh(beamMesh(), IDENTITY), beam: stage.spawnMesh(beamMesh(), IDENTITY), captcha: [stage.spawnMesh(captchaMesh(false), IDENTITY), stage.spawnMesh(captchaMesh(true), IDENTITY)] };
    const rb = c.robot;
    rb.body.setVisible(R.visible);
    rb.head.setVisible(R.visible);
    // Over the door's step on its way out and in.
    const along = (R.x - g.x) * g.nx + (R.z - g.z) * g.nz;
    const y = g.y + R.bob + (along < BAY.step ? BAY.sill * 0.8 : 0);
    if (R.visible) {
      const k = ROBOT.scale;
      rb.body.setMatrix(place(R.x, y, R.z, R.heading, k, k, k, m4));
      rb.head.setMatrix(place(R.x, y + ROBOT.neck * k, R.z, R.look, k, k, k, m4));
    }
    const ex = R.x + Math.sin(R.look) * ROBOT.eye[2] * ROBOT.scale, ey = y + (ROBOT.neck + ROBOT.eye[1]) * ROBOT.scale, ez = R.z + Math.cos(R.look) * ROBOT.eye[2] * ROBOT.scale;
    // Looking them over: a thin red line from its eye to the ground, swept across the line of them; once it
    // has picked, the line stays on that one's chest and blinks; then the shot, fat, crackling on twos.
    const scanning = R.visible && R.scan > 0 && (R.target < 0 || Math.floor(seconds * 7) % 2 === 0);
    rb.scan.setVisible(scanning);
    if (scanning) {
      const v = R.target >= 0 ? k.protesters[R.target]! : null;
      const reach = g.deep ? 1.5 : 0.95;
      const tx = v ? v.x - ex : Math.sin(R.look) * reach, ty = v ? v.y + 0.24 - ey : g.y + 0.02 - ey, tz = v ? v.z - ez : Math.cos(R.look) * reach;
      rb.scan.setMatrix(ribbon(m4, ex, ey, ez, ex + tx, ey + ty, ez + tz, 0.03, cam));
    }
    const firing = R.visible && R.beam >= 0;
    rb.beam.setVisible(firing);
    if (firing) {
      const v = k.protesters[R.beam]!;
      // Fat, and fatter every other drawing: it crackles.
      rb.beam.setMatrix(ribbon(m4, ex, ey, ez, v.x, v.y + 0.24, v.z, Math.floor(seconds * 24) % 2 === 0 ? 0.1 : 0.078, cam));
    }
    for (let i = 0; i < 2; i++) {
      const on = R.visible && R.captcha === i + 1;
      rb.captcha[i]!.setVisible(on);
      if (on) rb.captcha[i]!.setMatrix(facing(R.x, y + ROBOT.height * ROBOT.scale + 0.03, R.z, cam, 1.25));
    }
  }
  // ── what is in the air ──
  let tom = 0;
  let bottled = false;
  for (const s of k.shots) {
    const u = s.t / s.dur;
    const x = s.from[0] + (s.to[0] - s.from[0]) * u, z = s.from[2] + (s.to[2] - s.from[2]) * u;
    const y = s.from[1] + (s.to[1] - s.from[1]) * u + Math.sin(u * Math.PI) * s.rise;
    if (s.kind === 'tomato') {
      const h = (c.tomatoes[tom] ??= stage.spawnMesh(tomatoMesh(), IDENTITY));
      tom++;
      h.setVisible(true);
      h.setMatrix(pose3(m4, x, y, z, 0, s.t * 9, 0, 1));
    } else {
      bottled = true;
      c.bottle ??= { h: stage.spawnMesh(bottleMesh(), IDENTITY), flame: stage.spawnMesh(flameMesh(0), IDENTITY) };
      c.bottle.h.setVisible(true);
      c.bottle.flame.setVisible(true);
      const spin = s.t * 11;
      c.bottle.h.setMatrix(pose3(m4, x, y, z, outward + Math.PI / 2, spin, 0, 1));
      const fs = 0.13 + 0.03 * (Math.floor(seconds * 12) % 2);
      c.bottle.flame.setMatrix(pose3(m4, x, y + 0.05, z, cam.yaw, 0, 0, fs));
    }
  }
  // The bottle in the thrower's hand, alight, before it goes.
  let fb = k.protesters[0]!;
  for (const p of k.protesters) if (p.act === 'hurl') fb = p;
  if (!bottled && fb.act === 'hurl' && fb.actT < PICKET.hurlAt) {
    bottled = true;
    c.bottle ??= { h: stage.spawnMesh(bottleMesh(), IDENTITY), flame: stage.spawnMesh(flameMesh(0), IDENTITY) };
    const f = c.figs[fb.index]!;
    const back = fb.actT > 0.5;
    const hx = fb.x + Math.sin(fb.heading) * (back ? -0.1 : 0.12) + Math.cos(fb.heading) * 0.07, hz = fb.z + Math.cos(fb.heading) * (back ? -0.1 : 0.12) - Math.sin(fb.heading) * 0.07;
    const hy = fb.y + (back ? 0.3 : 0.36) * f.look.scale;
    c.bottle.h.setVisible(true);
    c.bottle.flame.setVisible(true);
    c.bottle.h.setMatrix(pose3(m4, hx, hy, hz, fb.heading, back ? -0.7 : 0, 0, 1));
    const fs = 0.12 + 0.03 * (Math.floor(seconds * 12) % 2);
    c.bottle.flame.setMatrix(pose3(m4, hx - (back ? Math.sin(fb.heading) * 0.09 : 0), hy + (back ? BOTTLE_TIP * 0.7 : BOTTLE_TIP - 0.02), hz - (back ? Math.cos(fb.heading) * 0.09 : 0), cam.yaw, 0, 0, fs));
  }
  for (let i = tom; i < c.tomatoes.length; i++) c.tomatoes[i]!.setVisible(false);
  if (!bottled && c.bottle) {
    c.bottle.h.setVisible(false);
    c.bottle.flame.setVisible(false);
  }
  // ── what it leaves ──
  for (let i = c.splats.length - 1; i >= 0; i--) {
    const s = c.splats[i]!;
    s.age += dt;
    const life = 11;
    if (s.age >= life) {
      s.h.release();
      c.splats.splice(i, 1);
      continue;
    }
    // It lands with a smack, runs down the wall a little, and is gone.
    const grow = Math.min(1, s.age / 0.12) * (s.age > life - 1.2 ? Math.max(0, (life - s.age) / 1.2) : 1);
    s.h.setMatrix(pose3(m4, s.x, s.y - Math.min(0.2, s.age * 0.02), s.z, outward, 0, 0, grow, grow * (1 + Math.min(0.5, s.age * 0.06)), grow));
  }
  if (c.flash) {
    c.flash.age += dt;
    const on = c.flash.age < 0.3;
    c.flash.h.setVisible(on);
  }
  // ── stars round a dazed head, and the smoke off them ──
  let dazed: Protester | null = null;
  for (const p of k.protesters) if (p.dazed && (p.act === 'down' || p.act === 'sit')) dazed = p;
  if (dazed || c.stars) {
    c.stars ??= [0, 1, 2].map(() => stage.spawnMesh(dazeStarMesh(), IDENTITY));
    c.wisp ??= stage.spawnMesh(wisp(), IDENTITY);
    const down = dazed?.act === 'down';
    // Lying, the head is behind the feet (they fell away from the door).
    const hx = dazed ? dazed.x - Math.sin(dazed.heading) * (down ? 0.3 : 0.02) : 0, hz = dazed ? dazed.z - Math.cos(dazed.heading) * (down ? 0.3 : 0.02) : 0;
    const hy = dazed ? dazed.y + (down ? 0.2 : 0.42) : 0;
    for (let i = 0; i < c.stars.length; i++) {
      const h = c.stars[i]!;
      h.setVisible(!!dazed);
      if (!dazed) continue;
      const a = (Math.floor(seconds * 12) / 12) * 4.5 + (i * Math.PI * 2) / 3;
      h.setMatrix(facing(hx + Math.cos(a) * 0.11, hy + Math.sin(a * 2) * 0.012, hz + Math.sin(a) * 0.11, cam, 0.9));
    }
    const smoking = !!dazed && down;
    c.wisp.setVisible(smoking);
    if (smoking && dazed) {
      const u = (dazed.actT * 0.7) % 1;
      c.wisp.setParams(0.55 * (1 - u));
      c.wisp.setMatrix(place(dazed.x - Math.sin(dazed.heading) * 0.12, dazed.y + 0.12 + u * 0.5, dazed.z - Math.cos(dazed.heading) * 0.12, 0, 0.12 + u * 0.2, 0.12 + u * 0.2, 0.12 + u * 0.2, m4));
    }
  }
}

/** What the picket's step said happened: tomatoes on the wall, the bottle's fire, the laser's flash, a thud. */
function answer(stage: LifeStage, hall: Hall | null, c: Crowd, cam: { yaw: number; pitch: number }): void {
  const g = c.picket.ground;
  for (const e of c.picket.events) {
    // Heard, where the player has sound on (src/life/mischief/sound.system.ts).
    if (e.type !== 'pop') mischiefOf(stage).cue(e.type);
    if (e.type === 'alarm' || e.type === 'tick') continue;
    if (e.type === 'splat') {
      if (c.splats.length >= 8) c.splats.shift()!.h.release();
      c.splats.push({ h: stage.spawnMesh(splatMesh(e.look), IDENTITY), age: 0, x: e.x, y: e.y, z: e.z });
    } else if (e.type === 'smash') {
      // The game's own blast and fire, at the door; on a hall already hurt, nothing.
      if (hall?.sound) mischiefOf(stage).torch(hall.torch, FUEL, { point: [e.x, e.y, e.z], hits: hall.breach });
    } else if (e.type === 'zap') {
      c.flash ??= { h: stage.spawnMesh(popMesh('star'), IDENTITY), age: 0 };
      c.flash.age = 0;
      c.flash.h.setMatrix(facing(e.x, e.y, e.z, cam, 3.2));
      c.flash.h.setVisible(true);
    } else if (e.type === 'thud') {
      const { x, y, z } = e;
      fxOf(stage).play(RING, 0.4, (u, m) => place(x + g.nx * 0.2, y + 0.02, z + g.nz * 0.2, 0, 0.12 + 0.3 * u, 1, 0.12 + 0.3 * u, m));
    }
  }
}

export default defineSystem<State>({
  id: 'data-center',
  order: 22,
  create(ctx) {
    const state: State = { halls: new Map(), leaving: [], shape: null, opening: true };
    // The residents walk round the marchers (and the robot).
    setMoreObstacles(ctx.stage, 'data-center', (into) => {
      for (const hall of state.halls.values()) {
        const c = hall.crowd;
        if (!c) continue;
        for (const p of c.picket.protesters) {
          if (p.scale < 0.5) continue;
          const o = c.bodies[p.index]!;
          o.x = p.x;
          o.y = p.y;
          o.z = p.z;
          into.push(o);
        }
      }
    });
    // The debug handle, for sequences (like window.__lcGarrison): state.halls → hall.crowd.picket.provoke('robot' | 'riot').
    (globalThis as { __lcDataCenter?: State }).__lcDataCenter = state;
    return state;
  },
  sync(state, next, prev, ctx) {
    const shape = next.shape;
    state.shape = shape;
    const seen = new Set<string>();
    for (const [sid, role] of shape.roles) {
      if (role.role !== 'data-center') continue;
      const s = shape.structures.get(sid);
      if (!s) continue;
      const key = String(s.cells[0]);
      seen.add(key);
      let hall = state.halls.get(key);
      if (!hall) {
        hall = { key, sid, cells: s.cells, roof: '', fans: [], twos: new Twos(rand(ctx.seed, 'dc-twos', s.cells[0]!)), power: 0, sound: true, bay: null, shutter: null, torch: [], breach: [], crowd: null, cx: 0, cy: 0, cz: 0 };
        state.halls.set(key, hall);
      }
      hall.sid = sid;
      hall.cells = s.cells;
      hall.sound = !s.cells.some((c) => shape.world.blocks.get(c)?.ruin);
      // ── the roof's fans ──
      const units = roofOf(s, shape).filter((u) => u.kind === 'fan');
      const roof = units.map((u) => u.cell).join(',');
      if (roof !== hall.roof) {
        dropHall(hall);
        hall.roof = roof;
        const y = roofY(s) + COOLER.fanY;
        // (A third of a quarter turn each drawing, give or take: four blades plainly going round.)
        hall.fans = units.map((u, i) => ({ h: ctx.stage.spawnMesh(rotorMesh(), place(keyX(u.cell) + 0.5, y, keyZ(u.cell) + 0.5)), x: keyX(u.cell) + 0.5, y, z: keyZ(u.cell) + 0.5, angle: rand(ctx.seed, 'dc-fan', u.cell) * 6.28, speed: 5.6 + ((i * 5) % 4) * 0.33, col: s.cells.filter((c) => keyX(c) === keyX(u.cell) && keyZ(c) === keyZ(u.cell)), up: true }));
      }
      // A fan goes with its cooler: a column half-wrecked or worse is cut from the top (src/gen/damage), so
      // its fan is not there till the column is whole again.
      for (const f of hall.fans) {
        let worst = 0;
        for (const c of f.col) worst = Math.max(worst, ruinStage(shape.world.blocks.get(c)?.ruin));
        const up = worst < 2;
        if (up !== f.up) {
          f.up = up;
          f.h.setVisible(up);
        }
      }
      let sx = 0, sz = 0;
      for (const c of s.cells) {
        sx += keyX(c) + 0.5;
        sz += keyZ(c) + 0.5;
      }
      hall.cx = sx / s.cells.length;
      hall.cz = sz / s.cells.length;
      hall.cy = keyY(s.cells[0]!) * CELL_H + 1;
      // ── the door, and who stands in front of it ──
      const f = shape.featuresByStructure.get(sid)?.find((x) => x.type === 'server-bay' && x.cell !== undefined && x.dir !== undefined);
      const p = (f?.params ?? {}) as { left?: number; right?: number; deep?: number };
      const bay: Bay | null = f ? { cell: f.cell!, dir: f.dir as Dir4, left: Number(p.left ?? 0), right: Number(p.right ?? 0), deep: Number(p.deep ?? 0) > 0 } : null;
      const same = (a: Bay | null, b: Bay | null): boolean => (!a || !b ? a === b : a.cell === b.cell && a.dir === b.dir && a.left === b.left && a.right === b.right && a.deep === b.deep);
      if (!same(hall.bay, bay)) {
        // The forecourt changed under them: off they go, and a new protest forms where the door is now.
        if (hall.crowd) {
          hall.crowd.picket.disband();
          state.leaving.push(hall.crowd);
          hall.crowd = null;
        }
        hall.bay = bay;
        hall.torch = [];
        hall.breach = [];
        if (bay) {
          const up = (c: CellKey, n: number): CellKey => (c + (n << 12)) as CellKey;
          const mine = new Set(s.cells);
          // The door is blown in (and its column comes down on it); the wall either side is cracked; what is left burns.
          hall.torch = [bay.cell];
          hall.breach = [{ cell: bay.cell, amount: 3 }];
          for (const c of [neighbor(bay.cell, turn(bay.dir, 1)), neighbor(bay.cell, turn(bay.dir, -1))]) {
            if (c === NO_CELL || !mine.has(c)) continue;
            hall.breach.push({ cell: c, amount: 1 }, { cell: up(c, 1), amount: 1 });
          }
        }
      }
      if (next.dressing && bay) {
        const front = neighbor(bay.cell, bay.dir);
        const actor = next.dressing.actors.find((a) => a.type === 'data-center' && a.at !== null && 'cell' in a.at && a.at.cell === front && a.at.face === bay.dir);
        hall.shutter = actor?.id ?? null;
        if (actor && !hall.crowd) hall.crowd = newCrowd(hall, next.dressing.nav, (rand(ctx.seed, 'dc-crowd', bay.cell) * 0xffffff) | 0, state.opening);
        else if (hall.crowd && prev?.dressing?.nav !== next.dressing.nav) retrail(hall, next.dressing);
      } else if (!bay) hall.shutter = null;
    }
    if (next.dressing) state.opening = false;
    for (const [key, hall] of state.halls) {
      if (seen.has(key)) continue;
      dropHall(hall);
      if (hall.crowd) {
        hall.crowd.picket.disband();
        state.leaving.push(hall.crowd);
      }
      state.halls.delete(key);
    }
  },
  update(state, dt, signals, ctx) {
    if (state.halls.size === 0 && state.leaving.length === 0) return;
    const stage = ctx.stage;
    const seconds = signals.time.seconds;
    const cam = cameraAngles();
    const director = mischiefOf(stage);
    const tick = Math.floor(seconds * PERSON.drawRate);
    for (const hall of state.halls.values()) {
      let burning = false;
      if (director.engine.busy) for (const b of director.engine.burning()) if (b.structure === hall.sid) burning = true;
      const wake = wakeOf(hall.cx, hall.cy, hall.cz);
      // ── fans ──
      hall.power += (1 - hall.power) * glide(0.6, dt);
      const step = hall.twos.tick(dt);
      if (step > 0 && wake > 0 && hall.power > 0.02) {
        const carry = carryOf(stage, hall.sid);
        for (const f of hall.fans) {
          if (!f.up) continue;
          f.angle = (f.angle + f.speed * hall.power * step) % (Math.PI * 2);
          place(f.x, f.y, f.z, f.angle, 1, 1, 1, m4);
          f.h.setMatrix(carry ? mul(m4b, carry, m4) : m4);
        }
      }
      const c = hall.crowd;
      if (!c) continue;
      c.picket.step(dt, { burning, sound: hall.sound });
      answer(stage, hall, c, cam);
      if (wake === 0) continue;
      drawQuick(stage, hall, c, dt, seconds, cam);
      // (Every frame while one of them is in the air or in the Hand: mischief.)
      let flying = false;
      const critters = crittersOf(stage);
      for (const f of c.figs) if (critters.get(f.cid)?.body) flying = true;
      const due = wake === 2 ? tick : tick >> 1;
      if (due !== c.tick || flying) {
        c.tick = due;
        drawCrowd(stage, c, seconds, cam);
      }
    }
    for (let i = state.leaving.length - 1; i >= 0; i--) {
      const c = state.leaving[i]!;
      c.picket.step(dt, { burning: false, sound: false });
      if (c.picket.mood === 'gone') {
        dropCrowd(c);
        state.leaving.splice(i, 1);
        continue;
      }
      drawQuick(stage, null, c, dt, seconds, cam);
      if (tick !== c.tick) {
        c.tick = tick;
        drawCrowd(stage, c, seconds, cam);
      }
    }
  },
  dispose(state, ctx) {
    setMoreObstacles(ctx.stage, 'data-center', null);
    for (const hall of state.halls.values()) {
      dropHall(hall);
      if (hall.crowd) dropCrowd(hall.crowd);
    }
    for (const c of state.leaving) dropCrowd(c);
    state.halls.clear();
    state.leaving = [];
  },
});

/** The town changed round a protest that goes on: those not out on their trails get new ones (a house may stand where the old one ran). */
function retrail(hall: Hall, dressing: DressingPlan): void {
  const c = hall.crowd!;
  const bay = hall.bay!;
  const fresh = trailsFor(dressing.nav, bay, hall.sid, c.trails.length, c.seed);
  c.picket.protesters.forEach((p, i) => {
    if (p.trail < 0) c.trails[i] = fresh[i] ?? null;
  });
}
