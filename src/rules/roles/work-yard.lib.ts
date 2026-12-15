// The working yards (Empire's Stage 4, chapter 5 "The town works"; in Free build too since Little City 1.1;
// pieces owner): what the sawpit
// (R-K02) and the quarry (R-K01) are made of, shared by the two role rules, their props (K10) and the
// almanac's proofs.
//
// A WORK YARD is a little patch of Path laid beside a small house and joined to nothing:
//
//   the house    a House of one or two storeys, no more than four squares on the ground, standing on the
//                ground (not on a roof, a dock or a bridge), with no role yet;
//   the yard     a Path region of 2 to 4 squares, every square on the ground at the house's own level and
//                bare (no block in it), touching the house, with no Plaza beside it, and two squares of it
//                side by side (the shed's or the rail's length). A region of path is every path square
//                joined to it, so a yard is joined to no street: it is a yard, not a way somewhere.
//
// Beside the woods (3 trees or more within 3 columns of the yard) it is a SAWPIT; at the foot of a rock
// face (a square of the yard beside land 2 levels or more above it) it is a QUARRY, which wins when both.
//
// Why this recipe: a sawyer's or a quarryman's cottage is a home with its work yard beside it, and the yard
// is the deliberate act. Players lay paths as ways from one place to another; a two-square patch of path
// that goes nowhere is not made by accident, and the woods or the rock face beside it says what work it is.
// The same grammar for both, so learning one teaches the other.
//
// Free build and Empire alike (Little City 1.1): lights/main asked for an island with the empire's Flag as
// well; Free build's Flag is only a flag, so the yard alone makes the sawpit or the quarry. `underFlag` is
// kept for Empire to ask it again.

import { columnIndex, inColumnBounds, key, keyX, keyY, keyZ, neighbor, NO_CELL, type CellKey, type Dir4 } from '@/core/grid';
import type { RuleContext } from '@/resolve/engine/api';
import { structureInfo } from '@/resolve/facts/structure.fact';
import type { Facts } from '@/resolve/facts/api';
import type { Structure, StructureId } from '@/resolve/plan';

/** The trees a sawpit needs within WOOD_REACH columns of its yard. */
export const WOOD_TREES = 3;
export const WOOD_REACH = 3;
/** How many levels the rock must stand over a quarry's yard. */
export const FACE_RISE = 2;
/** A yard's size in squares. */
export const YARD_MIN = 2, YARD_MAX = 4;
/** The house: at most this many squares on the ground and this many storeys. */
export const HOUSE_FOOTPRINT = 4, HOUSE_STOREYS = 2;

export interface WorkYard {
  kind: 'sawpit' | 'quarry';
  house: StructureId;
  yard: StructureId;
  cells: readonly CellKey[];
  /** The yard's first cell and the way along it to the second (the shed, the rail). */
  at: CellKey;
  dir: Dir4;
  /** A quarry: the yard cell under the rock, the way to the rock, how many levels it stands over the yard. */
  face?: { cell: CellKey; dir: Dir4; rise: number };
}

const flagged = new WeakMap<object, boolean>();
/** Does a Flag stand in the world being worked out (an island with the empire's Flag)? Not asked in Free build. */
export function underFlag(facts: Facts): boolean {
  let v = flagged.get(facts.structures);
  if (v === undefined) {
    v = false;
    for (const s of facts.structures.values()) {
      if (s.kind === 'flag') {
        v = true;
        break;
      }
    }
    flagged.set(facts.structures, v);
  }
  return v;
}

const groundOf = (f: Facts, x: number, z: number): number => (inColumnBounds(x, z) ? f.terrain.height[columnIndex(x, z)]! : 0);

/** Does a cell lie on the ground (its level is the terrain's top there)? */
const onGround = (f: Facts, c: CellKey): boolean => keyY(c) === groundOf(f, keyX(c), keyZ(c)) && keyY(c) > 0;

/** The yard's two squares side by side: the first cell (ascending) with a neighbour in the yard, east or south first. */
function lengthOf(cells: readonly CellKey[]): { at: CellKey; dir: Dir4 } | null {
  const inYard = new Set(cells);
  for (const a of cells) for (const d of [1, 2, 3, 0] as Dir4[]) if (inYard.has(neighbor(a, d))) return { at: a, dir: d };
  return null;
}

/** The trees on the ground within `r` columns of any of the cells. */
export function treesNear(f: Facts, cells: readonly CellKey[], r: number): number {
  let x0 = Infinity, x1 = -Infinity, z0 = Infinity, z1 = -Infinity;
  for (const c of cells) {
    x0 = Math.min(x0, keyX(c) - r);
    x1 = Math.max(x1, keyX(c) + r);
    z0 = Math.min(z0, keyZ(c) - r);
    z1 = Math.max(z1, keyZ(c) + r);
  }
  let n = 0;
  for (let z = z0; z <= z1; z++) {
    for (let x = x0; x <= x1; x++) {
      if (!inColumnBounds(x, z)) continue;
      const h = groundOf(f, x, z);
      if (h > 0 && f.kinds.get(key(x, h, z)) === 'tree') n++;
    }
  }
  return n;
}

/** A yard cell beside rock standing FACE_RISE levels or more over it, and the way to the rock. */
export function faceOf(f: Facts, cells: readonly CellKey[]): { cell: CellKey; dir: Dir4; rise: number } | null {
  let best: { cell: CellKey; dir: Dir4; rise: number } | null = null;
  for (const c of cells) {
    for (const d of [0, 1, 2, 3] as Dir4[]) {
      const n = neighbor(c, d);
      if (n === NO_CELL) continue;
      const rise = groundOf(f, keyX(n), keyZ(n)) - keyY(c);
      if (rise >= FACE_RISE && (!best || rise > best.rise)) best = { cell: c, dir: d, rise };
    }
  }
  return best;
}

/** Is this structure a small house on the ground, as a work yard's house must be? */
function smallHouse(ctx: RuleContext, s: Structure): boolean {
  if (s.kind !== 'house' || s.cells.length === 0 || ctx.plan.roles.has(s.id)) return false;
  const i = structureInfo(ctx.facts).get(s.id);
  if (!i || i.storeys > HOUSE_STOREYS || i.footprint > HOUSE_FOOTPRINT) return false;
  let minY = Infinity;
  for (const c of s.cells) minY = Math.min(minY, keyY(c));
  for (const c of s.cells) if (keyY(c) === minY && !onGround(ctx.facts, c)) return false;
  return true;
}

/** Is a path region a yard: 2–4 bare squares on the ground, no plaza beside it? */
function yardShape(f: Facts, s: Structure): boolean {
  if (s.kind !== 'path' || s.cells.length < YARD_MIN || s.cells.length > YARD_MAX) return false;
  const y = keyY(s.cells[0]!);
  for (const c of s.cells) {
    if (keyY(c) !== y || !onGround(f, c) || f.kinds.has(c)) return false;
    for (const d of [0, 1, 2, 3] as Dir4[]) {
      const n = neighbor(c, d);
      const r = n === NO_CELL ? undefined : f.floorAt.get(n);
      if (r !== undefined && r !== s.id && f.structures.get(r)?.kind === 'plaza') return false;
    }
  }
  return true;
}

/**
 * The work yards of the town of `kind`, each with its house: for the role rules (a house already given a role,
 * a quarry's, is passed over). Each yard serves one house (the lowest id touching it) and each house one yard.
 */
export function workYards(ctx: RuleContext, kind: 'sawpit' | 'quarry'): WorkYard[] {
  const f = ctx.facts;
  const out: WorkYard[] = [];
  const used = new Set<StructureId>();
  for (const s of f.structures.values()) {
    if (!yardShape(f, s)) continue;
    // The houses it touches at its own level, lowest id first.
    let house: Structure | null = null;
    for (const c of s.cells) {
      for (const d of [0, 1, 2, 3] as Dir4[]) {
        const n = neighbor(c, d);
        const id = n === NO_CELL ? undefined : f.structureAt.get(n);
        const h = id === undefined ? undefined : f.structures.get(id);
        if (!h || h.kind !== 'house' || used.has(h.id)) continue;
        if (!house || h.id < house.id) house = h;
      }
    }
    if (!house || !smallHouse(ctx, house)) continue;
    const length = lengthOf(s.cells);
    if (!length) continue;
    const face = faceOf(f, s.cells);
    if (kind === 'quarry') {
      if (!face) continue;
      // The rail runs from a square beside the face cell toward it.
      const inYard = new Set(s.cells);
      let rail: { at: CellKey; dir: Dir4 } | null = null;
      for (const d of [0, 1, 2, 3] as Dir4[]) {
        const g = neighbor(face.cell, d);
        if (inYard.has(g)) {
          rail = { at: g, dir: ((d + 2) & 3) as Dir4 };
          break;
        }
      }
      if (!rail) continue;
      used.add(house.id);
      out.push({ kind, house: house.id, yard: s.id, cells: s.cells, at: rail.at, dir: rail.dir, face });
    } else {
      if (face || treesNear(f, s.cells, WOOD_REACH) < WOOD_TREES) continue;
      used.add(house.id);
      out.push({ kind, house: house.id, yard: s.id, cells: s.cells, at: length.at, dir: length.dir });
    }
  }
  return out;
}
