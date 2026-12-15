// Empire's Cannon and Flag (design 7; pieces owner): what R-C01 and R-C02 decide and the generators,
// the firing system and the cannon job read back. Pure.
//
// Aim is in sixteenths of a turn, clockwise from north, seen from above: 0 points north (−z), 4 east
// (+x), 8 south (+z), 12 west (−x). As a heading in radians, θ = aim · π / 8, and the muzzle points
// along (sin θ, −cos θ) on the map.

import { columnIndex, keyX, keyZ, SIZE_X, SIZE_Z, type CellKey } from '@/core/grid';
import type { Tag } from '@/core/vocab';
import type { Terrain } from '@/core/world';

export const AIMS = 16;

export const aimTag = (aim: number): Tag => `aim:${(((aim % AIMS) + AIMS) % AIMS) as 0}` as Tag;

/** The aim a tag set names, if any. */
export function readAim(tags: ReadonlySet<Tag> | undefined): number | undefined {
  if (tags) for (let a = 0; a < AIMS; a++) if (tags.has(aimTag(a))) return a;
  return undefined;
}

/** A heading in radians (clockwise from north) as the nearest aim. */
export function aimOf(heading: number): number {
  const a = Math.round(heading / (Math.PI / 8));
  return ((a % AIMS) + AIMS) % AIMS;
}
/** The heading of a direction on the map, radians clockwise from north. */
export const headingOf = (dx: number, dz: number): number => Math.atan2(dx, -dz);
/** The map direction of a heading. */
export const dirOf = (heading: number): [dx: number, dz: number] => [Math.sin(heading), -Math.cos(heading)];

/**
 * Where a cannon at this cell should point at rest: toward the nearest open water (terrain height 0,
 * no block at sea level). Every open column within three squares of the nearest pulls on the aim,
 * the nearer the harder, so a gun at the end of a pier looks straight out to sea, not at whichever
 * side was found first. With no sea at all, south (the side the default view shows).
 * `blocked(x, z)` says a column at sea level holds something (a dock): it is not open water.
 */
export function seaAim(terrain: Terrain, cell: CellKey, blocked: (x: number, z: number) => boolean = () => false): number {
  const cx = keyX(cell), cz = keyZ(cell);
  const open = (x: number, z: number): boolean => terrain.height[columnIndex(x, z)] === 0 && !blocked(x, z);
  let best = Infinity;
  for (let z = 0; z < SIZE_Z; z++) for (let x = 0; x < SIZE_X; x++) if (open(x, z)) best = Math.min(best, Math.hypot(x - cx, z - cz));
  if (best === Infinity) return 8;
  const reach = best + 3;
  let sx = 0, sz = 0;
  const r = Math.ceil(reach);
  for (let z = Math.max(0, cz - r); z <= Math.min(SIZE_Z - 1, cz + r); z++) {
    for (let x = Math.max(0, cx - r); x <= Math.min(SIZE_X - 1, cx + r); x++) {
      const d = Math.hypot(x - cx, z - cz);
      if (d === 0 || d > reach || !open(x, z)) continue;
      const w = 1 / (d * d * d);
      sx += ((x - cx) / d) * w;
      sz += ((z - cz) / d) * w;
    }
  }
  return Math.hypot(sx, sz) < 1e-9 ? 8 : aimOf(headingOf(sx, sz));
}

export const muzzleSocketId = (cell: CellKey): string => `cannon-muzzle@${cell}`;
export const flagTopSocketId = (cell: CellKey): string => `flag-top@${cell}`;
