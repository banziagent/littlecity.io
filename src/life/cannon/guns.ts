// The town's cannons in a raid (design 6.6 and 7; pieces owner): the battery of one stage.
// (Moved from the retired src/life/empire/cannon-guns.ts at the Stage 1 join: no system runs it until
// a later stage brings the raids back; the cannon job, src/empire/jobs/cannon.ts, still builds on it.)
//
// When a raid's longship is within CANNON.range squares of a gun and nothing solid stands between
// them at the gun's height, a resident runs to the gun (a plan on the town's board: briskly to the
// square behind it, then standing ready), the gun swings round to the ship, and it fires every
// CANNON.reload seconds: a flash, a plume of smoke that drifts and clears, the gun jumping back and
// being run out again, a ball in a high arc, and a splash or a hit. A crewed gun's aim is seeded
// (CANNON.hit of its shots hit); each hit is one hit on the longship (cannon-hit.ts). A gun fires
// from the moment it is laid on a ship, served from inside until its gunner is at it (1.1); a gun the
// town's people cannot walk to (on a tower, a keep) is served from inside all along.
//
// The player can take a gun (the cannon job, src/empire/jobs/cannon.ts): its crew steps aside, it
// turns and rises as the player aims, fires when told, and its ball flies as fired and hits where
// it lands.
//
// At most CANNON.gunsPhone / gunsLaptop / gunsDesktop guns fire at once (the nearest to a ship);
// half the smoke at the governor's rough levels. Pure of the clock: time comes from `step`.

import { CELL_H, key, keyX, keyY, keyZ, SEA_Y, SIZE_X, SIZE_Z, type CellKey } from '@/core/grid';
import { compose, multiply, rotationX, rotationY, scaling, translation, type Mat4 } from '@/core/mat4';
import { drawBarrel, drawCannon, trunnionAt } from '@/gen/cannon/draw';
import { MeshBuilder } from '@/gen/mesh';
import { rand } from '@/core/rand';
import type { ShapePlan, StructureId } from '@/resolve/plan';
import { CANNON } from '@/style/cannon';
import type { InstanceHandle, LifeStage, SpawnSpec } from '../api';
import { fxOf } from '../fx/fx';
import { spoutMesh } from '../mischief/meshes';
import { place } from '../motion/pose';
import type { Person } from '../people/crowd';
import { lifeLow, phoneSized } from '../quality';
import type { Raid } from '../raid/raid';
import { raidsOf } from '../raid/raids';
import type { Vessel } from '../raid/vessel';
import type { Board, Chain } from '../town/board';
import { usableDoors } from '@/resolve/nav';
import { TopGunner, CLIMB_SECONDS } from './crew';
import { canWork } from '../town/hands';
import { aimRingMesh, cannonBallMesh, muzzleFlashMesh } from './art';
import { aimedAt, aimedLanding, arcAt, clearShot, crewShot, distTo, flightTime, gunsOf, headingTo, inRange, muzzleAt, offHull, type Gun } from './fire';
import { hitLongship } from './hit';

const HIDDEN: Mat4 = [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, -60, 0, 1];
const SMOKE: readonly SpawnSpec[] = [0, 1, 2, 3].map((look) => ({ actor: 'puff', variant: 'smoke', params: { look } }) as const);
const DUST: SpawnSpec = { actor: 'puff', variant: 'dust' };
/** The player's own gun: soft see-through smoke, so the view over the barrel is not walled up by drawn puffs. */
const MIST: readonly SpawnSpec[] = [0, 1, 2, 3].map((look) => ({ actor: 'puff', variant: 'mist', params: { look } }) as const);

/** How fast a gun swings round (radians a second) and rises (for the player's aim). */
const SLEW = 1.4;
/**
 * A gun laid on a ship has its gunner within ten seconds (design 7, Derek 2026-12-09): one sent who has not
 * reached it after CREW_WITHIN seconds is replaced by one called out of the door nearest the gun, a few steps off.
 */
const CREW_WITHIN = 5;

export interface GunState {
  readonly gun: Gun;
  /** Where it points now and how high, radians. */
  heading: number;
  elevation: number;
  /** Seconds until it can fire again. */
  reload: number;
  /** Shots fired (the seeded aim's counter). */
  shots: number;
  /** The player has it (the cannon job). */
  held: boolean;
  /** Its gunner, on the way or at the gun; and whether somebody is serving it now. */
  crew: Person | null;
  manned: boolean;
  /** Seconds it has been laid on a ship with nobody at it (NaN: not laid). */
  mustered: number;
  /** This round of mustering has called somebody out of the nearest door already. */
  calledOut?: boolean;
  /** The gunner went in at the door of the building the gun stands on, to come out on top (a tower, a keep, a lighthouse). */
  climb: boolean;
  /** The gunner drawn standing on top beside the gun, once they have gone in below. */
  up: TopGunner | null;
  /** Firing with nobody to be seen at it (no way to it was found yet): a way is looked for again now and then. */
  unseen: boolean;
  /** The ship it is laid on, if any. */
  target: { raid: Raid; v: Vessel } | null;
  /** Seconds since it fired (the recoil runs on this). */
  since: number;
}

export interface Battery {
  /** Every gun of the town. */
  readonly guns: ReadonlyMap<CellKey, GunState>;
  /** A raid's longship is afloat and in reach of some gun (the job may begin). */
  readonly raidOn: boolean;
  /** The player takes the gun at this cell (its crew steps aside). Null if there is none. */
  take(cell: CellKey): GunState | null;
  /** The player lays it: heading (radians clockwise from north) and elevation (radians). */
  lay(cell: CellKey, heading: number, elevation: number): void;
  /** Fires the gun now if it is loaded; true if it fired. */
  fire(cell: CellKey): boolean;
  /** The player lets it go: the town's crew may serve it again. */
  give(cell: CellKey): void;
  /** Live longships, for the job's view: where each is. */
  ships(): { x: number; z: number }[];
  /** Called when a ball comes down: hit (on a ship) or not, where; the job's feel. */
  onLand: ((hit: boolean, x: number, z: number, byPlayer: boolean) => void) | null;
  /** Where a gun the player holds would put its ball now (the job's aiming ring), or null. */
  landing(cell: CellKey): { x: number; z: number } | null;
}

interface Ball {
  h: InstanceHandle;
  gun: GunState;
  /** Crewed shots: from the muzzle to a point; the player's: by the sums of aimedAt. */
  from: [number, number, number];
  to: [number, number, number];
  t: number;
  dur: number;
  rise: number;
  hit: boolean;
  target: { raid: Raid; v: Vessel } | null;
  /** The player's shot: heading and elevation as fired. */
  aimed: { heading: number; elevation: number } | null;
}

interface Spout {
  h: InstanceHandle;
  age: number;
  x: number;
  z: number;
  size: number;
}

/** Guns firing at once on this device. */
export function gunCap(): number {
  if (phoneSized() || lifeLow()) return CANNON.gunsPhone;
  const w = (globalThis as { innerWidth?: number }).innerWidth;
  return typeof w === 'number' && w < 1600 ? CANNON.gunsLaptop : CANNON.gunsDesktop;
}

/** The plan's owner on the board: the cannon is nobody's chain, so nothing else offers its crew work. */
const CREW_CHAIN: Chain = { id: 'cannon', sync() {}, offer: () => null, keeps: () => true };

export class CannonBattery implements Battery {
  /** The town's crewed shots this stage: fired, seeded to hit, and that hit a hull (the console, the playtest). */
  readonly tally = { shots: 0, rolled: 0, hits: 0 };
  /** When (in its `mustered` seconds) a gun next looks for a gunner. */
  private readonly nextTry = new WeakMap<GunState, number>();
  readonly guns = new Map<CellKey, GunState>();
  onLand: Battery['onLand'] = null;
  private shape: ShapePlan | null = null;
  private lifted = new Map<CellKey, { h: InstanceHandle; id: StructureId }>();
  /** The gun the player holds, drawn apart (carriage and barrel). */
  private holding = new Map<CellKey, { carriage: InstanceHandle; barrel: InstanceHandle }>();
  private balls: Ball[] = [];
  private idleBalls: InstanceHandle[] = [];
  private spouts: Spout[] = [];
  private idleSpouts: InstanceHandle[] = [];
  private flashes: { h: InstanceHandle; age: number }[] = [];
  private idleFlashes: InstanceHandle[] = [];
  private live = false;
  /** The aiming ring of a gun the player holds. */
  private ring: InstanceHandle | null = null;
  private m: Mat4 = new Array<number>(16).fill(0);
  private p: [number, number, number] = [0, 0, 0];

  constructor(
    private readonly stage: LifeStage,
    private readonly seed: number,
  ) {}

  get raidOn(): boolean {
    return this.live;
  }

  /** The town changed: the guns read again (a gun keeps its state by its cell); lifted guns are baked back. */
  sync(shape: ShapePlan): void {
    this.shape = shape;
    this.bakeAll();
    const seen = new Set<CellKey>();
    for (const gun of gunsOf(shape)) {
      seen.add(gun.cell);
      const was = this.guns.get(gun.cell);
      this.guns.set(gun.cell, was ? { ...was, gun } : { gun, heading: gun.rest, elevation: 0, reload: 0, shots: 0, held: false, crew: null, manned: false, mustered: NaN, climb: false, up: null, unseen: false, target: null, since: 99 });
    }
    for (const [cell, g] of this.guns) {
      if (seen.has(cell)) continue;
      this.standDown(g);
      this.guns.delete(cell);
    }
  }

  take(cell: CellKey): GunState | null {
    const g = this.guns.get(cell);
    if (!g) return null;
    g.held = true;
    this.standDown(g);
    return g;
  }

  lay(cell: CellKey, heading: number, elevation: number): void {
    const g = this.guns.get(cell);
    if (!g || !g.held) return;
    g.heading = heading;
    // Down to −0.3 (run down at a ship close under the gun) and up to 0.8.
    g.elevation = Math.max(-0.3, Math.min(0.8, elevation));
  }

  fire(cell: CellKey): boolean {
    const g = this.guns.get(cell);
    if (!g || g.reload > 0) return false;
    this.shoot(g, true);
    return true;
  }

  give(cell: CellKey): void {
    const g = this.guns.get(cell);
    if (g) g.held = false;
  }

  landing(cell: CellKey): { x: number; z: number } | null {
    const g = this.guns.get(cell);
    if (!g || !g.held) return null;
    const l = aimedLanding(g.gun, g.heading, g.elevation);
    return { x: l.x, z: l.z };
  }

  ships(): { x: number; z: number }[] {
    const out: { x: number; z: number }[] = [];
    for (const t of this.targets()) out.push({ x: t.v.x, z: t.v.z });
    return out;
  }

  /** Every frame (the system), with the clamped step. */
  step(dt: number, board: Board | null): void {
    const targets = this.targets();
    this.live = targets.length > 0;
    // Each gun's ship: the nearest in range with a clear shot. The nearest guns fire, up to the cap.
    const laid: GunState[] = [];
    for (const g of this.guns.values()) {
      g.reload = Math.max(0, g.reload - dt);
      g.since += dt;
      g.target = null;
      if (g.held) continue;
      let best = Infinity;
      for (const t of targets) {
        const d = distTo(g.gun, t.v.x, t.v.z);
        if (d < best && inRange(g.gun, t.v.x, t.v.z) && this.shape && clearShot(this.shape, g.gun, t.v.x, t.v.z)) [best, g.target] = [d, t];
      }
      if (g.target) laid.push(g);
    }
    laid.sort((a, b) => distTo(a.gun, a.target!.v.x, a.target!.v.z) - distTo(b.gun, b.target!.v.x, b.target!.v.z));
    const cap = gunCap();
    for (let i = cap; i < laid.length; i++) laid[i]!.target = null;

    let held: GunState | null = null;
    for (const g of this.guns.values()) {
      if (g.held) {
        held = g;
        this.pose(g);
        continue;
      }
      if (!g.target) {
        // Nothing to fire on: back to rest, the gunner let go, the gun baked back once still.
        if (g.crew || g.manned) this.standDown(g);
        g.elevation = 0;
        const done = this.swing(g, g.gun.rest, dt);
        if (done && g.since > CANNON.runOut) this.bake(g.gun.cell);
        else this.pose(g);
        continue;
      }
      this.muster(g, board, dt);
      const want = headingTo(g.gun, g.target.v.x, g.target.v.z);
      const onTarget = this.swing(g, want, dt);
      this.pose(g);
      // 1.1: a gun laid on a ship fires from the first moment, served from inside until its gunner is at it
      // (lights/main waited for the gunner, so the guns opened fire only as the raiders landed).
      if (onTarget && g.reload <= 0) this.shoot(g, false);
    }
    this.stepBalls(dt);
    this.stepSpouts(dt);
    this.stepFlashes(dt);
    this.stepTop(dt);
    this.drawRing(held);
  }

  /** The gunners on top of their buildings: up the stairs, standing to the gun, and down again. */
  private stepTop(dt: number): void {
    for (const g of this.guns.values()) {
      if (!g.up) continue;
      if (g.up.step(dt)) {
        if (g.up.ready && g.crew && !g.manned) g.manned = true;
        continue;
      }
      // Gone back down: the resident comes out at the door below.
      g.up.release();
      g.up = null;
      g.climb = false;
    }
  }

  /** The ring on the water where the player's ball would come down (only over the sea). */
  private drawRing(g: GunState | null): void {
    const at = g ? this.landing(g.gun.cell) : null;
    const wet = at !== null && this.groundAt(at.x, at.z) <= SEA_Y + 0.01;
    if (!at || !wet) {
      this.ring?.setVisible(false);
      return;
    }
    this.ring ??= this.stage.spawnMesh(aimRingMesh(), HIDDEN);
    this.ring.setMatrix(place(at.x, SEA_Y + 0.06, at.z, 0, 1, 1, 1, this.m));
    this.ring.setVisible(true);
  }

  dispose(): void {
    for (const g of this.guns.values()) {
      this.standDown(g);
      g.up?.release();
      g.up = null;
    }
    this.bakeAll();
    for (const b of this.balls) b.h.release();
    for (const h of this.idleBalls) h.release();
    for (const s of this.spouts) s.h.release();
    for (const h of this.idleSpouts) h.release();
    for (const f of this.flashes) f.h.release();
    for (const h of this.idleFlashes) h.release();
    this.ring?.release();
    this.ring = null;
    this.balls = [];
    this.idleBalls = [];
    this.spouts = [];
    this.idleSpouts = [];
    this.flashes = [];
    this.idleFlashes = [];
    this.guns.clear();
  }

  // ─────────────────────────────────────────────────────────── targets ──

  private targets(): { raid: Raid; v: Vessel }[] {
    const out: { raid: Raid; v: Vessel }[] = [];
    for (const raid of raidsOf(this.stage).list) {
      if (raid.ended || raid.beat === 'done') continue;
      // 1.1, Free build: every vessel of the raid, the longship and the rowing boats (a boats raid has no
      // longship). Lights/main fired on the longship only.
      for (const v of raid.vessels) {
        if (v.hurt >= 3 || v.sink > 0.2 || v.edgeCut) continue;
        out.push({ raid, v });
      }
    }
    return out;
  }

  // ────────────────────────────────────────────────────────────── crew ──

  /**
   * A gun laid on a ship is crewed within CREW_WITHIN seconds (design 7): the resident with the shortest way to
   * the square behind it runs there (or, for a gun on top of a building, in at its door and up). If nobody has
   * reached it by then, a resident steps out of the door of the building nearest the gun (not their own home)
   * and runs to it. Only a gun with no building anywhere to call from fires with nobody at it.
   */
  private muster(g: GunState, board: Board | null, dt: number): void {
    // A gunner standing to it serves it (whatever became of the step that brought them).
    if (!g.manned && g.crew && this.atGun(g)) g.manned = true;
    if (g.manned && (g.unseen || (g.crew && this.atGun(g)) || !g.crew)) {
      g.mustered = 0;
      g.calledOut = false;
      this.nextTry.delete(g);
      return;
    }
    // Seconds this gun has been laid on a ship with nobody at it.
    g.mustered = (Number.isNaN(g.mustered) ? 0 : g.mustered) + dt;
    if (g.crew && !this.atGun(g) && !this.onTheWay(g)) {
      // Sent elsewhere on the way (running from raiders): another is sent at once.
      g.crew = null;
      g.manned = false;
      g.calledOut = false;
    }
    if (!board) return;
    const late = g.mustered > CREW_WITHIN;
    if (g.crew) {
      // On the way. Too long: called off, and one is called out of the nearest door instead (once a round);
      // not one already inside going up to a gun on a roof, or nearly there.
      const nearly = g.climb || Math.hypot(g.crew.x - g.gun.x, g.crew.z - g.gun.z) < 3;
      if (!late || g.calledOut || nearly) {
        if (g.mustered > CREW_WITHIN * 2.5) this.standDown(g);
        return;
      }
      const runner = g.crew;
      g.crew = null;
      if ((runner.goal?.errand?.tag ?? '').startsWith('cannon:')) {
        board.drop(runner);
        board.crowd.rethink(runner);
      }
    }
    if ((this.nextTry.get(g) ?? 0) > g.mustered) return;
    this.nextTry.set(g, g.mustered + 1);
    if (late && !g.calledOut) {
      g.calledOut = true;
      if (this.callOut(g, board)) return;
    }
    if (!late || g.calledOut) {
      if (this.send(g, board, this.nearestFree(board, g))) return;
    }
    // No building at all to call anybody from, or no way from the town to it: it fires with nobody at it.
    const st = this.station(g, board);
    if (late && !g.manned && ((board.nav?.doors.length ?? 0) === 0 || (!st.post && (st.below === undefined || st.door === null)))) {
      g.manned = true;
      g.unseen = true;
      g.reload = Math.max(g.reload, 1);
    }
  }

  /** Where a gunner goes for this gun: the square behind it, or (a gun on top of a building) in at its door. */
  private station(g: GunState, board: Board): { post: { cell: CellKey; spot: { x: number; z: number } } | null; below: StructureId | undefined; door: CellKey | null } {
    const post = this.post(g, board);
    const below = this.shape?.structureAt.get(g.gun.cell - 4096);
    const doors = below !== undefined && board.nav ? usableDoors(board.nav, below) : [];
    const door = doors[0] ? board.nav!.nodes[doors[0].node]!.cell : null;
    return { post, below, door };
  }

  /** The resident free to go with the shortest way to the gun's station (by the walk, not as the crow flies). */
  private nearestFree(board: Board, g: GunState): Person | null {
    const { post, door } = this.station(g, board);
    const to = post?.cell ?? door;
    if (to === null || to === undefined) return null;
    const cx = keyX(to) + 0.5, cz = keyZ(to) + 0.5;
    const near: { p: Person; d: number }[] = [];
    for (const p of board.crowd.people) {
      if (!this.free(board, p)) continue;
      const d = Math.hypot(p.x - cx, p.z - cz);
      if (d < 26) near.push({ p, d });
    }
    near.sort((a, b) => a.d - b.d);
    let best: Person | null = null, bw = 60;
    for (const { p } of near.slice(0, 8)) {
      const w = board.walk(p.cell, to);
      if (w < bw) [best, bw] = [p, w];
    }
    return best;
  }

  /** Free to be sent to a gun: a working resident out and about, or at home; not on a raid's errand or another chain's. */
  private free(board: Board, p: Person): boolean {
    const home = p.mode === 'home';
    if (!canWork(p)) return false;
    // Indoors (sheltering from the raid or at their own fireside): always free to be called to a gun, whatever
    // plan brought them in.
    if (home) return board.claimedBy(p)?.id !== 'cannon';
    if (!p.visible || (p.mode !== 'walk' && p.mode !== 'linger')) return false;
    const tag = p.goal?.errand?.tag ?? '';
    if (tag.startsWith('fire:') || tag.startsWith('flee:') || tag.startsWith('chase:') || tag.startsWith('cannon:')) return false;
    return !board.busy(p);
  }

  /** Sends `who` to the gun (to its square, or in and up). False if there is no way. */
  private send(g: GunState, board: Board, who: Person | null): boolean {
    if (!who) return false;
    const face = headingTo(g.gun, g.target!.v.x, g.target!.v.z);
    const { post, below } = this.station(g, board);
    if (post) {
      this.enlist(g, who, false);
      board.assign(who, {
        chain: CREW_CHAIN,
        at: 0,
        steps: [
          board.stepAt(post.cell, { spot: post.spot, face: Math.PI - face, pose: 'look', linger: 0, brisk: true, tag: 'cannon:run', done: () => {
            g.manned = true;
          } }),
          board.stepAt(post.cell, { spot: post.spot, face: Math.PI - face, pose: 'ready', linger: 1e4, tag: 'cannon:crew' }),
        ],
        fail: () => this.lost(g, who),
      });
      return true;
    }
    if (below === undefined) return false;
    const step = board.stepIn(below, { linger: 1e4, brisk: true, pose: 'stand', tag: 'cannon:climb', done: () => {
      // Up the stairs inside: on top in a few seconds.
      g.climb = true;
      g.up = new TopGunner(this.stage, who, g, CLIMB_SECONDS);
    } });
    if (!step) return false;
    this.enlist(g, who, true);
    board.assign(who, { chain: CREW_CHAIN, at: 0, steps: [step], fail: () => this.lost(g, who) });
    return true;
  }

  /** Somebody at home steps out of the door nearest the gun (whosever building it is) and runs to it. */
  private callOut(g: GunState, board: Board): boolean {
    const nav = board.nav;
    if (!nav || nav.doors.length === 0) return false;
    const { post, door: up } = this.station(g, board);
    const to = post?.cell ?? up;
    if (to === null || to === undefined) return false;
    const tx = keyX(to) + 0.5, tz = keyZ(to) + 0.5;
    const doors = nav.doors
      .filter((d) => d.node >= 0)
      .map((d) => ({ d, c: nav.nodes[d.node]!.cell }))
      .sort((a, b) => Math.hypot(keyX(a.c) + 0.5 - tx, keyZ(a.c) + 0.5 - tz) - Math.hypot(keyX(b.c) + 0.5 - tx, keyZ(b.c) + 0.5 - tz))
      .slice(0, 6);
    const at = doors.find((x) => board.walk(x.c, to) < 60);
    if (!at) return false;
    // Somebody indoors anywhere in town (sheltering, at home, visiting): out at that door.
    const inside = board.crowd.people.find((p) => (p.mode === 'home' || p.mode === 'visit') && canWork(p) && board.claimedBy(p)?.id !== 'cannon');
    if (inside && board.crowd.emerge(inside, at.d)) return this.send(g, board, inside);
    // Nobody indoors: the nearest grown-up out of doors who is not already at a gun, running or not.
    let best: Person | null = null, bd = Infinity;
    for (const p of board.crowd.people) {
      if (!canWork(p) || !p.visible || (p.goal?.errand?.tag ?? '').startsWith('cannon:') || board.claimedBy(p)?.id === 'cannon') continue;
      const d = Math.hypot(p.x - g.gun.x, p.z - g.gun.z);
      if (d < bd && board.walk(p.cell, to) < 60) [best, bd] = [p, d];
    }
    return this.send(g, board, best);
  }

  private enlist(g: GunState, who: Person, climbing: boolean): void {
    g.crew = who;
    g.manned = false;
    g.unseen = false;
    g.climb = false;
    void climbing;
  }

  /** The gunner's plan ended early (sent elsewhere): the gun is unserved. */
  private lost(g: GunState, who: Person): void {
    if (g.crew !== who) return;
    g.crew = null;
    g.manned = false;
    g.up?.down();
  }

  private atGun(g: GunState): boolean {
    if (g.crew === null) return false;
    const tag = g.crew.goal?.errand?.tag ?? '';
    return tag === 'cannon:crew' || (tag === 'cannon:climb' && g.climb && g.up !== null && g.up.ready);
  }
  /** The gunner is still on the gun's errand: its plan is on the board (it may not have set off yet), or they are standing to it. */
  private onTheWay(g: GunState): boolean {
    if (g.crew === null) return false;
    if (raidsOf(this.stage).board?.plans.get(g.crew)?.chain === CREW_CHAIN) return true;
    return (g.crew.goal?.errand?.tag ?? '').startsWith('cannon:');
  }

  /** Where the gunner stands: the walkable square beside the gun most nearly behind it, at the edge nearest the gun. */
  private post(g: GunState, board: Board): { cell: CellKey; spot: { x: number; z: number } } | null {
    const nav = board.nav;
    if (!nav) return null;
    const x = keyX(g.gun.cell), y = keyY(g.gun.cell), z = keyZ(g.gun.cell);
    const bx = -Math.sin(g.gun.rest), bz = Math.cos(g.gun.rest);
    const cands: { c: CellKey; s: number; dx: number; dz: number }[] = [];
    for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1]] as const) {
      const c = key(x + dx, y, z + dz);
      if (nav.nodeAt.has(c)) cands.push({ c, s: (dx * bx + dz * bz) / Math.hypot(dx, dz), dx, dz });
    }
    cands.sort((a, b) => b.s - a.s);
    // The square most nearly behind the gun that the town can walk to (from the door nearest the gun): a square
    // cut off from the streets (the beach below a cliff) would keep its gunner running for ever.
    const from = this.nearestDoorCell(board, g.gun.x, g.gun.z);
    const best = cands.find((k) => from === null || board.walk(from, k.c) < 80);
    if (!best) return null;
    const cx = keyX(best.c) + 0.5, cz = keyZ(best.c) + 0.5;
    return { cell: best.c, spot: { x: cx - best.dx * 0.22, z: cz - best.dz * 0.22 } };
  }

  /** The doorstep nearest a point (any building's), or null when the town has no doors. */
  private nearestDoorCell(board: Board, x: number, z: number): CellKey | null {
    const nav = board.nav;
    if (!nav) return null;
    let best: CellKey | null = null, bd = Infinity;
    for (const d of nav.doors) {
      if (d.node < 0) continue;
      const c = nav.nodes[d.node]!.cell;
      const dd = Math.hypot(keyX(c) + 0.5 - x, keyZ(c) + 0.5 - z);
      if (dd < bd) [best, bd] = [c, dd];
    }
    return best;
  }

  /** The gun's crew stands down: the gunner goes about their day. */
  private standDown(g: GunState): void {
    const p = g.crew;
    g.crew = null;
    g.manned = false;
    g.unseen = false;
    g.mustered = NaN;
    g.calledOut = false;
    this.nextTry.delete(g);
    g.up?.down();
    const board = raidsOf(this.stage).board;
    if (p && board && (p.goal?.errand?.tag ?? '').startsWith('cannon:')) {
      board.drop(p);
      board.crowd.rethink(p);
    }
  }

  // ────────────────────────────────────────────────────── the gun moves ──

  /** Turns the gun toward a heading at the slew rate; true once it is there. */
  private swing(g: GunState, want: number, dt: number): boolean {
    let d = want - g.heading;
    d = Math.atan2(Math.sin(d), Math.cos(d));
    const step = SLEW * dt;
    if (Math.abs(d) <= step) {
      g.heading = want;
      return true;
    }
    g.heading += Math.sign(d) * step;
    return Math.abs(d) < 0.08;
  }

  /** Draws the gun turned, and jumping back after a shot and run out again. */
  private pose(g: GunState): void {
    if (g.held) {
      this.poseHeld(g);
      return;
    }
    this.unhold(g.gun.cell);
    const turned = Math.abs(Math.atan2(Math.sin(g.heading - g.gun.rest), Math.cos(g.heading - g.gun.rest))) > 1e-3;
    const recoiling = g.since < CANNON.runOut;
    if (!turned && !recoiling && !this.lifted.has(g.gun.cell)) return;
    const h = this.lift(g);
    if (!h) return;
    // The recoil: a jump back at once, then run out again smoothly.
    const k = g.since < 0.08 ? g.since / 0.08 : Math.max(0, 1 - (g.since - 0.08) / (CANNON.runOut - 0.08));
    const back = CANNON.recoil * (g.since < 0.08 ? k : k * k);
    const dx = -Math.sin(g.heading) * back, dz = Math.cos(g.heading) * back;
    const c = g.gun;
    compose(translation(c.x + dx, 0, c.z + dz), rotationY(g.gun.rest - g.heading), translation(-c.x, 0, -c.z)).forEach((v, i) => (this.m[i] = v));
    h.setMatrix(multiply(this.m, h.base));
  }

  /**
   * The gun the player holds: the baked gun is hidden and drawn instead as its carriage and its barrel
   * apart, so the barrel rises and falls with the aim; both turn with it and jump back when it fires.
   */
  private poseHeld(g: GunState): void {
    const baked = this.lift(g);
    baked?.setVisible(false);
    let h = this.holding.get(g.gun.cell);
    if (!h) {
      const bare = new MeshBuilder({ ink: `held-gun-${g.gun.id}` });
      drawCannon(bare, { seed: 0, color: this.colourOf(g), noBarrel: true });
      const barrel = new MeshBuilder({ ink: `held-gun-${g.gun.id}` });
      drawBarrel(barrel);
      h = { carriage: this.stage.spawnMesh(bare.build(), HIDDEN), barrel: this.stage.spawnMesh(barrel.build(), HIDDEN) };
      this.holding.set(g.gun.cell, h);
    }
    const k = g.since < 0.08 ? g.since / 0.08 : Math.max(0, 1 - (g.since - 0.08) / (CANNON.runOut - 0.08));
    const back = CANNON.recoil * (g.since < 0.08 ? k : k * k);
    const c = g.gun;
    const frame = compose(translation(c.x - Math.sin(g.heading) * back, c.y, c.z + Math.cos(g.heading) * back), rotationY(Math.PI - g.heading));
    h.carriage.setMatrix(frame);
    h.carriage.setVisible(true);
    const [tx, ty, tz] = trunnionAt();
    h.barrel.setMatrix(compose(frame, scaling(CANNON.scale), translation(tx, ty, tz), rotationX(-g.elevation)));
    h.barrel.setVisible(true);
  }

  /** The player let the gun go: the baked gun is shown again. */
  private unhold(cell: CellKey): void {
    const h = this.holding.get(cell);
    if (!h) return;
    h.carriage.release();
    h.barrel.release();
    this.holding.delete(cell);
    this.lifted.get(cell)?.h.setVisible(true);
  }

  private colourOf(g: GunState): number {
    return this.shape?.structures.get(g.gun.id)?.color ?? 0;
  }

  private lift(g: GunState): InstanceHandle | null {
    const was = this.lifted.get(g.gun.cell);
    if (was && was.id === g.gun.id) return was.h;
    if (was) was.h.release();
    const h = this.stage.liftStructure(g.gun.id);
    if (!h) return null;
    this.lifted.set(g.gun.cell, { h, id: g.gun.id });
    return h;
  }

  private bake(cell: CellKey): void {
    const was = this.lifted.get(cell);
    if (!was) return;
    was.h.setMatrix(was.h.base);
    was.h.release();
    this.lifted.delete(cell);
  }

  private bakeAll(): void {
    for (const cell of [...this.holding.keys()]) this.unhold(cell);
    for (const cell of [...this.lifted.keys()]) this.bake(cell);
  }

  // ─────────────────────────────────────────────────────────── firing ──

  private shoot(g: GunState, byPlayer: boolean): void {
    g.reload = byPlayer ? 3 : CANNON.reload;
    g.since = 0;
    const n = g.shots++;
    const [mx, my, mz] = muzzleAt(g.gun, g.heading, byPlayer ? g.elevation : undefined);
    const lift = byPlayer ? g.elevation : 0.2;
    this.flash(mx, my + Math.sin(lift) * 0.1, mz, g.heading);
    sound(this.stage, { type: 'fire', x: mx, y: my, z: mz });
    this.smoke(g, mx, my, mz, byPlayer);
    let ball: Ball;
    const h = this.idleBalls.pop() ?? this.stage.spawnMesh(cannonBallMesh(), HIDDEN);
    if (byPlayer) {
      ball = { h, gun: g, from: [mx, my, mz], to: [mx, my, mz], t: 0, dur: Infinity, rise: 0, hit: false, target: null, aimed: { heading: g.heading, elevation: g.elevation } };
    } else {
      const t = g.target!;
      const shot = crewShot(this.seed, g.gun, n);
      this.tally.shots++;
      if (shot.hit) this.tally.rolled++;
      const d = distTo(g.gun, t.v.x, t.v.z);
      const ux = Math.sin(g.heading), uz = -Math.cos(g.heading);
      const to: [number, number, number] = shot.hit ? [t.v.x, SEA_Y + 0.35, t.v.z] : [t.v.x + ux * shot.short - uz * shot.wide, SEA_Y, t.v.z + uz * shot.short + ux * shot.wide];
      ball = { h, gun: g, from: [mx, my, mz], to, t: 0, dur: flightTime(d), rise: CANNON.arc * Math.min(1, d / CANNON.range), hit: shot.hit, target: shot.hit ? t : null, aimed: null };
    }
    this.balls.push(ball);
  }

  private stepBalls(dt: number): void {
    let kept = 0;
    for (const b of this.balls) {
      b.t += dt;
      let landed = false;
      if (b.aimed) {
        aimedAt(b.gun.gun, b.aimed.heading, b.aimed.elevation, b.t, this.p);
        // The gun's own square is not ground to its ball (the muzzle starts inside it: the cannon block,
        // and the tower or wall it may stand on, would stop every shot at the muzzle).
        const own = Math.floor(this.p[0]) === keyX(b.gun.gun.cell) && Math.floor(this.p[2]) === keyZ(b.gun.gun.cell);
        if ((!own && this.p[1] <= this.groundAt(this.p[0], this.p[2])) || this.p[1] < SEA_Y - 0.5 || b.t > 6) landed = true;
      } else {
        const k = Math.min(1, b.t / b.dur);
        // A hit follows its ship as it comes down.
        if (b.target) [b.to[0], b.to[2]] = [b.target.v.x, b.target.v.z];
        arcAt(b.from, b.to, k, b.rise, this.p);
        landed = k >= 1;
      }
      if (!landed) {
        b.h.setMatrix(place(this.p[0], this.p[1], this.p[2], 0, 1, 1, 1, this.m));
        b.h.setVisible(true);
        this.balls[kept++] = b;
        continue;
      }
      b.h.setVisible(false);
      this.idleBalls.push(b.h);
      this.land(b, this.p[0], this.p[1], this.p[2]);
    }
    this.balls.length = kept;
  }

  /** The ground's or the deck's height under a point, for the player's balls: the sea, the land, a block. */
  private groundAt(x: number, z: number): number {
    const s = this.shape;
    const cx = Math.floor(x), cz = Math.floor(z);
    if (!s || cx < 0 || cz < 0 || cx >= SIZE_X || cz >= SIZE_Z) return SEA_Y;
    const h = s.terrain.height[cx + cz * SIZE_X]!;
    let top = h > 0 ? h * CELL_H : SEA_Y;
    for (let y = h; y < h + 12; y++) if (s.kinds.has(key(cx, y, cz))) top = (y + 1) * CELL_H;
    return top;
  }

  private land(b: Ball, x: number, y: number, z: number): void {
    let hit = false;
    if (b.aimed) {
      // The player's ball: on whichever ship it comes down on.
      for (const t of this.targets()) {
        if (offHull(t.v, x, z) < 0.15) {
          hit = hitLongship(t.raid, t.v) || true;
          break;
        }
      }
    } else if (b.hit && b.target) {
      const counted = hitLongship(b.target.raid, b.target.v);
      if (counted) this.tally.hits++;
      hit = true;
    }
    const fx = fxOf(this.stage);
    if (hit) {
      sound(this.stage, { type: 'hit', x, y, z });
      // Splinters and smoke off the hull.
      for (let i = 0; i < 4; i++) {
        const a = rand(this.seed, 'cannon-hit', b.gun.shots, i) * Math.PI * 2;
        fx.play(i % 2 ? DUST : SMOKE[i]!, 1.1, (t, m) => place(x + Math.cos(a) * t * 0.6, y + 0.2 + t * 0.7, z + Math.sin(a) * t * 0.6, 0, 0.3 + t * 0.4, 0.3 + t * 0.4, 0.3 + t * 0.4, m), { smooth: true });
      }
    } else if (y <= SEA_Y + 0.05) {
      sound(this.stage, { type: 'splash', x, y, z });
      this.splash(x, z, 0.7);
    } else {
      sound(this.stage, { type: 'thud', x, y, z });
      fx.play(DUST, 0.8, (t, m) => place(x, y + t * 0.3, z, 0, 0.3 + t * 0.5, 0.3 + t * 0.5, 0.3 + t * 0.5, m), { smooth: true });
    }
    this.onLand?.(hit, x, z, b.aimed !== null);
  }

  private flash(x: number, y: number, z: number, heading: number): void {
    const h = this.idleFlashes.pop() ?? this.stage.spawnMesh(muzzleFlashMesh(), HIDDEN);
    h.setMatrix(place(x, y, z, Math.PI - heading, 1, 1, 1, this.m));
    h.setVisible(true);
    this.flashes.push({ h, age: 0 });
  }

  /**
   * The plume: blown out of the muzzle, billowing, rising and drifting off. Seen from afar (a crewed
   * gun) it is the town's white puffs; behind the player's own gun it is soft see-through smoke that
   * thins as it clears, thrown further forward so the eye sees through it to the ball.
   */
  private smoke(g: GunState, x: number, y: number, z: number, own: boolean): void {
    const fx = fxOf(this.stage);
    const n = Math.max(1, Math.round(CANNON.puffs * (lifeLow() || phoneSized() ? 0.5 : 1)));
    const ux = Math.sin(g.heading), uz = -Math.cos(g.heading);
    const life = CANNON.smokeLife;
    for (let i = 0; i < n; i++) {
      const r = (k: string): number => rand(this.seed, 'cannon-smoke', g.gun.cell, g.shots, i, k);
      const out = (own ? 0.8 : 0.3) + r('out') * (own ? 1.8 : 1.1), side = (r('side') - 0.5) * (own ? 1.4 : 0.7), up = 0.25 + r('up') * 0.6;
      const size = (own ? 0.45 : 0.35) + r('size') * 0.35;
      fx.play(
        (own ? MIST : SMOKE)[i % 4]!,
        life * (0.7 + r('life') * 0.5),
        (t, m) => {
          const e = 1 - (1 - t) * (1 - t) * (1 - t);
          const s = size * (0.5 + 1.6 * e);
          place(x + (ux * out - uz * side) * e, y + up * e + t * 0.5, z + (uz * out + ux * side) * e, 0, s, s * 0.9, s, m);
        },
        own ? { smooth: true, delay: i * 0.03, glow: (t) => 0.85 * (1 - t) * (1 - t) } : { smooth: true, delay: i * 0.03 },
      );
    }
  }

  private splash(x: number, z: number, size: number): void {
    const h = this.idleSpouts.pop() ?? this.stage.spawnMesh(spoutMesh(), HIDDEN);
    this.spouts.push({ h, age: 0, x, z, size });
  }

  private stepSpouts(dt: number): void {
    let kept = 0;
    for (const s of this.spouts) {
      s.age += dt;
      if (s.age > 1.2) {
        s.h.setVisible(false);
        this.idleSpouts.push(s.h);
        continue;
      }
      this.spouts[kept++] = s;
      const t = s.age / 1.2;
      // Up fast and falling back into the sea (never shrinking in place: it drops below the surface).
      const hgt = 1.5 * s.size * Math.sin(Math.min(1, t * 1.3) * Math.PI);
      const w = s.size * (0.45 + t * 0.4);
      s.h.setMatrix(compose(translation(s.x, SEA_Y - 0.05, s.z), [w, 0, 0, 0, 0, Math.max(0.01, hgt), 0, 0, 0, 0, w, 0, 0, 0, 0, 1]));
      s.h.setVisible(true);
    }
    this.spouts.length = kept;
  }

  private stepFlashes(dt: number): void {
    let kept = 0;
    for (const f of this.flashes) {
      f.age += dt;
      if (f.age > 0.12) {
        f.h.setVisible(false);
        this.idleFlashes.push(f.h);
        continue;
      }
      this.flashes[kept++] = f;
    }
    this.flashes.length = kept;
  }
}

/** What the guns sound like (cannon-sound.system.ts listens): a shot, a ball into the sea, a ball on a hull or on land. */
export interface CannonSound {
  type: 'fire' | 'splash' | 'hit' | 'thud';
  x: number;
  y: number;
  z: number;
}
const listeners = new WeakMap<LifeStage, Set<(s: CannonSound) => void>>();
/** Listens to the guns of a stage. Returns the unsubscribe. */
export function onCannonSound(stage: LifeStage, fn: (s: CannonSound) => void): () => void {
  let set = listeners.get(stage);
  if (!set) listeners.set(stage, (set = new Set()));
  set.add(fn);
  return () => set.delete(fn);
}
// (Battle, Stage 5a, marked: exported so the ships' guns at sea are heard as the town's are.)
export function sound(stage: LifeStage, s: CannonSound): void {
  const set = listeners.get(stage);
  if (set) for (const fn of set) fn(s);
}

const tapListeners = new WeakMap<LifeStage, Set<(cell: CellKey) => void>>();
/** A gun was tapped during a raid (the jobs start the cannon job from it). Returns the unsubscribe. */
export function onCannonTap(stage: LifeStage, fn: (cell: CellKey) => void): () => void {
  let set = tapListeners.get(stage);
  if (!set) tapListeners.set(stage, (set = new Set()));
  set.add(fn);
  return () => set.delete(fn);
}

const batteries = new WeakMap<LifeStage, CannonBattery>();

/** The battery of the town on this stage (made by the cannon system); null where there is none (Free build). */
export function cannonsOf(stage: LifeStage): Battery | null {
  return batteries.get(stage) ?? null;
}
/** The cannon system's own handle. */
export function batteryFor(stage: LifeStage, seed: number): CannonBattery {
  let b = batteries.get(stage);
  if (!b) batteries.set(stage, (b = new CannonBattery(stage, seed)));
  return b;
}
export function dropBattery(stage: LifeStage): void {
  batteries.get(stage)?.dispose();
  batteries.delete(stage);
}
