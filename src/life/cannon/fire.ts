// The cannon's firing, as sums (design 6.6 and 7; pieces owner). Pure: no stage, no clock. The
// cannon system (cannon.system.ts) and the cannon job (src/empire/jobs/cannon.ts) both use it.
//
//   gunsOf(shape)               every cannon of the town: where it stands, where it points at rest
//   clearShot(shape, gun, x, z) nothing solid between the gun and (x, z) at the gun's height
//   inRange(gun, x, z)          within CANNON.range squares
//   crewShot(seed, gun, n)      the n-th shot of a crewed gun: a hit (35%) or where it falls short
//   arcAt(from, to, t, rise)    where a ball is, t (0–1) along its flight
//   aimedLanding(gun, heading, elevation)  where a ball fired by the player comes down (the job)
//
// Headings are radians clockwise from north, as cannon-aim.ts: the map direction (sin θ, −cos θ).

import { CELL_H, columnIndex, inColumnBounds, key, keyX, keyY, keyZ, SEA_Y, SIZE_Y, type CellKey } from '@/core/grid';
import { KINDS } from '@/core/kinds';
import { positionOf } from '@/core/mat4';
import { rand } from '@/core/rand';
import type { ShapePlan, StructureId } from '@/resolve/plan';
import { muzzleFrame } from '@/gen/cannon/draw';
import { readAim } from '@/rules/roles/cannon-aim';
import { CANNON } from '@/style/cannon';

export interface Gun {
  id: StructureId;
  cell: CellKey;
  /** The middle of its cell's floor. */
  x: number;
  y: number;
  z: number;
  /** Where it points at rest (R-C01's aim), radians clockwise from north. */
  rest: number;
}

/** The muzzle's height over the gun's floor, and how far ahead of the cell's middle it is (as drawn: src/gen/cannon/draw.ts). */
function muzzleLocal(elevation?: number): [rise: number, ahead: number] {
  const [, y, z] = positionOf(muzzleFrame(elevation));
  return [y, z];
}

export function gunsOf(shape: ShapePlan): Gun[] {
  const out: Gun[] = [];
  for (const s of shape.structures.values()) {
    if (s.kind !== 'cannon') continue;
    const cell = s.cells[0]!;
    const aim = readAim(shape.tags.get(s.id)) ?? 8;
    out.push({ id: s.id, cell, x: keyX(cell) + 0.5, y: keyY(cell) * CELL_H, z: keyZ(cell) + 0.5, rest: (aim * Math.PI) / 8 });
  }
  return out;
}

export const headingTo = (gun: Gun, x: number, z: number): number => Math.atan2(x - gun.x, -(z - gun.z));
export const distTo = (gun: Gun, x: number, z: number): number => Math.hypot(x - gun.x, z - gun.z);
export const inRange = (gun: Gun, x: number, z: number): boolean => distTo(gun, x, z) <= CANNON.range;

/** The muzzle's place when the gun points along `heading`. */
export function muzzleAt(gun: Gun, heading: number, elevation?: number): [number, number, number] {
  const [rise, ahead] = muzzleLocal(elevation);
  return [gun.x + Math.sin(heading) * ahead, gun.y + rise, gun.z - Math.cos(heading) * ahead];
}

/**
 * Nothing solid between the gun and (x, z) at the gun's own level: no solid block, and no land
 * rising above it (a hill, a cliff). The gun's own cell and the target's column do not count.
 */
export function clearShot(shape: ShapePlan, gun: Gun, x: number, z: number): boolean {
  const y = keyY(gun.cell);
  const d = distTo(gun, x, z);
  const steps = Math.ceil(d / 0.35);
  const gx = keyX(gun.cell), gz = keyZ(gun.cell);
  const tx = Math.floor(x), tz = Math.floor(z);
  for (let i = 1; i < steps; i++) {
    const t = i / steps;
    const cx = Math.floor(gun.x + (x - gun.x) * t), cz = Math.floor(gun.z + (z - gun.z) * t);
    if ((cx === gx && cz === gz) || (cx === tx && cz === tz) || !inColumnBounds(cx, cz)) continue;
    if (shape.terrain.height[columnIndex(cx, cz)]! > y) return false;
    if (y < SIZE_Y) {
      const k = shape.kinds.get(key(cx, y, cz));
      if (k !== undefined && KINDS[k].solid) return false;
    }
  }
  return true;
}

export interface Shot {
  hit: boolean;
  /** Where a miss comes down, from the target: along and across the line of fire, in squares. */
  short: number;
  wide: number;
}

/** The n-th shot of a crewed gun (design 7): seeded, CANNON.hit of them hit; a miss falls short, long or wide. */
export function crewShot(seed: number, gun: Gun, n: number): Shot {
  const hit = rand(seed, 'cannon', gun.cell, n, 'hit') < CANNON.hit;
  const a = rand(seed, 'cannon', gun.cell, n, 'a'), b = rand(seed, 'cannon', gun.cell, n, 'b');
  // A miss: 1–2.6 squares off, mostly short or long, sometimes wide.
  const r = 1 + a * 1.6;
  const ang = (b - 0.5) * Math.PI * 1.4 + (b < 0.5 ? 0 : Math.PI);
  return { hit, short: Math.cos(ang) * r, wide: Math.sin(ang) * r };
}

/** Seconds a ball takes over a distance (quicker for near shots). */
export function flightTime(dist: number): number {
  return CANNON.flight * (0.45 + 0.55 * Math.min(1, dist / CANNON.range));
}

/** Where a ball is at t (0–1) of its flight from `from` to `to`, rising `rise` over the straight line at the middle. */
export function arcAt(from: readonly [number, number, number], to: readonly [number, number, number], t: number, rise: number, out: [number, number, number] = [0, 0, 0]): [number, number, number] {
  out[0] = from[0] + (to[0] - from[0]) * t;
  out[1] = from[1] + (to[1] - from[1]) * t + 4 * rise * t * (1 - t);
  out[2] = from[2] + (to[2] - from[2]) * t;
  return out;
}

// ─────────────────────────────────────────────── the player's own aim ──

/** The ball's speed out of the muzzle (squares a second) and the fall, for the player's shots. */
export const BALL = { speed: 13, gravity: 12 } as const;

/**
 * Where a ball fired by the player comes down at sea level, and when (design 10: "the player's
 * shots hit where they land"): the muzzle along `heading`, raised `elevation` radians.
 */
export function aimedLanding(gun: Gun, heading: number, elevation: number): { x: number; z: number; t: number } {
  const [mx, my, mz] = muzzleAt(gun, heading, elevation);
  const vh = BALL.speed * Math.cos(elevation), vy = BALL.speed * Math.sin(elevation);
  const drop = my - SEA_Y;
  // y(t) = my + vy t − g t² / 2 = SEA_Y.
  const t = (vy + Math.sqrt(vy * vy + 2 * BALL.gravity * Math.max(0, drop))) / BALL.gravity;
  return { x: mx + Math.sin(heading) * vh * t, z: mz - Math.cos(heading) * vh * t, t };
}

/** Where a player's ball is `t` seconds after leaving the muzzle. */
export function aimedAt(gun: Gun, heading: number, elevation: number, t: number, out: [number, number, number] = [0, 0, 0]): [number, number, number] {
  const [mx, my, mz] = muzzleAt(gun, heading, elevation);
  const vh = BALL.speed * Math.cos(elevation), vy = BALL.speed * Math.sin(elevation);
  out[0] = mx + Math.sin(heading) * vh * t;
  out[1] = my + vy * t - (BALL.gravity * t * t) / 2;
  out[2] = mz - Math.cos(heading) * vh * t;
  return out;
}

/** A hull, as the raid's vessels have it: its middle, heading (sin, cos of yaw along +Z), half beam and ends. */
export interface HullAt {
  x: number;
  z: number;
  yaw: number;
  hull: { bow: number; stern: number; halfBeam: number };
}

/** How far a point is outside a hull (negative: on it). The same sum as src/life/raid/raid.ts hit(). */
export function offHull(v: HullAt, x: number, z: number): number {
  const sx = Math.sin(v.yaw), cz = Math.cos(v.yaw);
  const along = Math.max(v.hull.stern, Math.min(v.hull.bow, (x - v.x) * sx + (z - v.z) * cz));
  return Math.hypot(x - (v.x + sx * along), z - (v.z + cz * along)) - v.hull.halfBeam;
}
