// What the town's systems of "The lights went out" share (copied from the retired src/life/empire/view.ts):
// the camera as the app's view has it (to turn cards to it and draw things bigger from far off), the
// device's caps, a pool of drawn meshes reused frame to frame, and where a cell's things stand. Read
// from the app's debug handle (window.__lc.view); the default view where there is none (tests).

import { CELL_H, DIR4, keyX, keyY, keyZ, neighbor, NO_CELL, type CellKey, type Dir4 } from '@/core/grid';
import type { Mat4Like } from '@/core/mat4';
import type { MeshData } from '@/gen/mesh';
import type { InstanceHandle, LifeStage } from '@/life/api';
import type { ShapePlan } from '@/resolve/plan';
import { lifeLow, phoneSized } from '../quality';

export interface AppView {
  getCamera?(): { zoom: number; yaw: number; pitch: number };
  getEyeCamera?(): unknown;
  worldToScreen?(p: [number, number, number]): [number, number];
  screenToRay?(x: number, y: number): { origin: readonly number[]; dir: readonly number[] };
  canvas?: { clientWidth: number; clientHeight: number };
}
export const appView = (): AppView | undefined => (globalThis as { __lc?: { view?: AppView } }).__lc?.view;

/** A job has the eye (fishing, the harvest, a cannon, the helm): the player is in the town, close to everything. */
export function inJob(): boolean {
  return !!(globalThis as { __lc?: { jobs?: { frame?: { active?: unknown } } } }).__lc?.jobs?.frame?.active;
}

/** 0 close in (zoom 6 and more, a job's eye) to 1 from the whole-island view; fly mode's eye between. */
export function farness(): number {
  const view = appView();
  // A job's eye stands among things: markers and bubbles at their close-in size, not the overview's (a
  // purse's coin marker drawn for the whole island would wall up the view over a cannon's barrel).
  if (view?.getEyeCamera?.() && inJob()) return 0;
  if (!view?.getCamera || view.getEyeCamera?.()) return 0.6;
  return Math.max(0, Math.min(1, (6 - view.getCamera().zoom) / (6 - 1.6)));
}

/** The scale for a thing drawn `near` big close in and `far` big from the whole island. */
export function zoomScale(near: number, far: number): number {
  return near + (far - near) * farness();
}

/** Picks a cap: the roughest levels, a phone, else the desktop's. */
export function capFor(desktop: number, phone: number, low: number): number {
  return Math.max(0, Math.round(lifeLow() ? low : phoneSized() ? phone : desktop));
}

/** The rough levels (lifeLow) draw the cheaper form. */
export const rough = (): boolean => lifeLow();

/**
 * Where something set down at a cell stands: on its floor; for a cell with a block in it (a stall's
 * counter, under its awning, where nothing would be seen) on the ground just in front of it, on the
 * side where people walk (a floor and no block), close against it.
 */
export function standAt(shape: ShapePlan | null, cell: CellKey): { x: number; y: number; z: number } {
  let x = keyX(cell) + 0.5, z = keyZ(cell) + 0.5;
  let y = keyY(cell) * CELL_H;
  if (shape?.kinds.has(cell)) {
    let best = -1, bestScore = -1;
    for (let d = 0 as Dir4; d < 4; d++) {
      const n = neighbor(cell, d as Dir4);
      if (n === NO_CELL || shape.kinds.has(n)) continue;
      const score = (shape.floorAt.has(n) ? 2 : 0) + (shape.kinds.has(neighbor(n, d as Dir4)) ? 0 : 1);
      if (score > bestScore) {
        bestScore = score;
        best = d;
      }
    }
    if (best >= 0) {
      const [dx, dz] = DIR4[best]!;
      x += dx * 0.68;
      z += dz * 0.68;
      if (shape.floorAt.has(neighbor(cell, best as Dir4))) y += 0.02;
    }
  } else if (shape?.floorAt.has(cell)) y += 0.02;
  return { x, y, z };
}

/**
 * Drawn meshes reused frame to frame: each frame, `draw` the ones to show; whatever was drawn last
 * frame and not this one is hidden (and kept for the next). `release` lets everything go.
 */
export class MeshPool {
  private pool = new Map<string, InstanceHandle[]>();
  private used = new Map<string, number>();
  private was = new Map<string, number>();
  constructor(private stage: LifeStage) {}

  begin(): void {
    const t = this.was;
    this.was = this.used;
    this.used = t;
    this.used.clear();
  }

  draw(key: string, mesh: () => MeshData, m: Mat4Like): InstanceHandle {
    let list = this.pool.get(key);
    if (!list) this.pool.set(key, (list = []));
    const i = this.used.get(key) ?? 0;
    this.used.set(key, i + 1);
    let h = list[i];
    if (!h) {
      h = this.stage.spawnMesh(mesh(), m);
      list.push(h);
    } else if (i >= (this.was.get(key) ?? 0)) h.setVisible(true);
    h.setMatrix(m);
    return h;
  }

  end(): void {
    for (const [key, n] of this.was) {
      const list = this.pool.get(key)!;
      for (let i = this.used.get(key) ?? 0; i < n; i++) list[i]?.setVisible(false);
    }
  }

  /** Instances drawn this frame. */
  get live(): number {
    let n = 0;
    for (const v of this.used.values()) n += v;
    return n;
  }

  release(): void {
    for (const list of this.pool.values()) for (const h of list) h.release();
    this.pool.clear();
    this.used.clear();
    this.was.clear();
  }
}

/** A flat drawing at (x, y, z) turned square to the camera, scaled by `sc`: Ry(yaw) · Rx(-pitch) · S. */
export function facingCamera(x: number, y: number, z: number, sc: number, out: number[] = new Array<number>(16)): Mat4Like {
  const view = appView();
  const deg = Math.PI / 180;
  let yaw = 45 * deg, pitch = 35 * deg;
  const e = view?.getEyeCamera?.() as { yaw: number; pitch: number } | null | undefined;
  if (e) {
    yaw = e.yaw * deg;
    pitch = -e.pitch * deg;
  } else {
    const c = view?.getCamera?.();
    if (c) {
      yaw = c.yaw * deg;
      pitch = c.pitch * deg;
    }
  }
  const c = Math.cos(yaw), sn = Math.sin(yaw), ct = Math.cos(pitch), st = Math.sin(pitch);
  out[0] = c * sc; out[1] = 0; out[2] = -sn * sc; out[3] = 0;
  out[4] = -sn * st * sc; out[5] = ct * sc; out[6] = -c * st * sc; out[7] = 0;
  out[8] = sn * ct * sc; out[9] = st * sc; out[10] = c * ct * sc; out[11] = 0;
  out[12] = x; out[13] = y; out[14] = z; out[15] = 1;
  return out;
}
