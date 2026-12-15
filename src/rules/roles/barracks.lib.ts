// The barracks of Empire (Stage 5a, chapter 6 "Across the water, and the Red Sails"; pieces owner): what the
// role rule (R-K04), its props (K11), the almanac's proof and the squads' life (src/life/lights/pieces) share.
//
// A BARRACKS is a long house with its drill yard fenced along its whole length:
//
//   the house    a House one square wide and LONG_MIN (3) to LONG_MAX (8) squares long in a straight row, one or
//                two storeys, standing on the ground, with no role yet: a long low hall, not a home's block
//   the yard     bare ground (no block, no floor: no garden, no path, no tree in it) at the house's own level,
//                along one long side of the house, touching every square of that side; shut in on every other
//                side by fences or walls (edge pieces, or fence and wall pieces), and by nothing else: no
//                street, no other building, no water or cliff; YARD_MIN (6) to YARD_MAX (24) squares, with
//                two ranks' room in it: two squares out from the house along three squares of it
//
// Why this recipe: a barracks is a long hall with its drill yard, and the drill yard is the deliberate act. A
// player's houses are blocks of two by two and more; a house one square wide and three long is a hall laid on
// purpose, and a fenced patch of bare ground along its whole length with nothing put in it (gardens, trees and
// paths all spoil it) is not a garden, a paddock or a back yard by accident: a back garden is planted, a paddock
// is bigger and stands off by itself, and nobody fences an empty strip the length of a house for nothing.
//
// Free build and Empire alike since Little City 1.1 (lights/main asked for the empire's Flag on the island as
// well, ./work-yard.lib.ts `underFlag`).

import { DIR4, edgeOf, keyX, keyY, keyZ, neighbor, NO_CELL, columnIndex, inColumnBounds, type CellKey, type Dir4 } from '@/core/grid';
import type { Facts } from '@/resolve/facts/api';
import type { Structure, StructureId } from '@/resolve/plan';

/** The house's length in squares (one wide). */
export const LONG_MIN = 3, LONG_MAX = 8;
/** At most this many storeys. */
export const STOREYS_MAX = 2;
/** The yard's size in squares. */
export const YARD_MIN = 6, YARD_MAX = 24;
/** The drill ground the ranks need: DRILL_ALONG squares along the house, DRILL_OUT out from it. */
export const DRILL_ALONG = 3, DRILL_OUT = 2;

/** What the recipe reads: the facts of a resolve, or a finished shape plan (both have these). */
export type Town = Pick<Facts, 'world' | 'terrain' | 'kinds' | 'structures' | 'structureAt'>;

export interface BarracksYard {
  house: StructureId;
  /** The house's ground squares in a row, low end first (west or north). */
  row: readonly CellKey[];
  /** The way along the row (1 east, 2 south) and the side the yard lies on (from the house toward it). */
  along: Dir4;
  side: Dir4;
  /** The yard's squares, ascending. */
  cells: readonly CellKey[];
  /** The drill ground: the yard square against the house where it starts, and how many squares along the row it runs (≥ 3). */
  drill: { from: CellKey; length: number };
}

const groundOf = (t: Town, x: number, z: number): number => (inColumnBounds(x, z) ? t.terrain.height[columnIndex(x, z)]! : 0);
const onGround = (t: Town, c: CellKey): boolean => keyY(c) > 0 && keyY(c) === groundOf(t, keyX(c), keyZ(c));

/** A house one square wide in a straight row of LONG_MIN–LONG_MAX on the ground: the row (low end first) and its axis, or null. */
export function longRow(t: Town, s: Structure): { row: CellKey[]; along: Dir4 } | null {
  if (s.kind !== 'house' || s.cells.length === 0) return null;
  let y0 = Infinity, y1 = -Infinity;
  for (const c of s.cells) {
    y0 = Math.min(y0, keyY(c));
    y1 = Math.max(y1, keyY(c));
  }
  if (y1 - y0 + 1 > STOREYS_MAX) return null;
  const row = s.cells.filter((c) => keyY(c) === y0).sort((a, b) => keyX(a) - keyX(b) || keyZ(a) - keyZ(b));
  if (row.length < LONG_MIN || row.length > LONG_MAX) return null;
  if (!row.every((c) => onGround(t, c))) return null;
  // Every storey above stands on the ground storey's footprint (a hall, not a house with a wing upstairs).
  const cols = new Set(row.map((c) => columnIndex(keyX(c), keyZ(c))));
  if (!s.cells.every((c) => cols.has(columnIndex(keyX(c), keyZ(c))))) return null;
  const xs = new Set(row.map(keyX)), zs = new Set(row.map(keyZ));
  let along: Dir4;
  if (zs.size === 1 && xs.size === row.length) along = 1;
  else if (xs.size === 1 && zs.size === row.length) {
    along = 2;
    row.sort((a, b) => keyZ(a) - keyZ(b));
  } else return null;
  // No gap in the row.
  for (let i = 1; i < row.length; i++) if (neighbor(row[i - 1]!, along) !== row[i]) return null;
  return { row, along };
}

/**
 * The yard on `side` of the row: bare ground at the row's level reached from the squares beside it, shut in by
 * fences or walls and the house alone; null if anything else bounds it, or it is too big or too small.
 */
export function yardOn(t: Town, house: StructureId, row: readonly CellKey[], side: Dir4): CellKey[] | null {
  const y = keyY(row[0]!);
  const own = (c: CellKey): boolean => t.structureAt.get(c) === house;
  const bare = (c: CellKey): boolean => onGround(t, c) && keyY(c) === y && !t.world.blocks.has(c) && !t.world.floors.has(c);
  const cells: CellKey[] = [];
  const seen = new Set<CellKey>();
  for (const r of row) {
    const c = neighbor(r, side);
    if (c === NO_CELL || !bare(c)) return null;
    if (!seen.has(c)) {
      seen.add(c);
      cells.push(c);
    }
  }
  let fenced = false;
  for (let i = 0; i < cells.length; i++) {
    const c = cells[i]!;
    for (const d of [0, 1, 2, 3] as Dir4[]) {
      const e = edgeOf(c, d);
      const edge = e === NO_CELL ? undefined : t.world.edges.get(e);
      if (edge === 'fence' || edge === 'wall') {
        fenced = true;
        continue;
      }
      const n = neighbor(c, d);
      if (n === NO_CELL) return null;
      if (own(n)) continue;
      const k = t.kinds.get(n);
      if (k === 'fence' || k === 'wall') {
        fenced = true;
        continue;
      }
      // Anything else beside it (a block, a floor, a step in the ground, the sea) and it is not a shut yard.
      if (!bare(n)) return null;
      if (seen.has(n)) continue;
      seen.add(n);
      cells.push(n);
      if (cells.length > YARD_MAX) return null;
    }
  }
  if (!fenced || cells.length < YARD_MIN) return null;
  return cells.sort((a, b) => a - b);
}

/** The longest stretch along the row with two squares of yard out from it (at least DRILL_ALONG long), or null. */
function drillOf(row: readonly CellKey[], side: Dir4, yard: ReadonlySet<CellKey>): { from: CellKey; length: number } | null {
  let best: { from: CellKey; length: number } | null = null;
  let start = -1;
  for (let i = 0; i <= row.length; i++) {
    let ok = i < row.length;
    if (ok) {
      let c = row[i]!;
      for (let k = 0; k < DRILL_OUT && ok; k++) {
        c = neighbor(c, side);
        ok = c !== NO_CELL && yard.has(c);
      }
    }
    if (ok && start < 0) start = i;
    if (!ok && start >= 0) {
      const length = i - start;
      if (length >= DRILL_ALONG && (!best || length > best.length)) best = { from: neighbor(row[start]!, side), length };
      start = -1;
    }
  }
  return best;
}

/** The barracks' yard of a long house: the first long side (low side first) with a yard that has drill room. */
export function barracksYard(t: Town, s: Structure): BarracksYard | null {
  const long = longRow(t, s);
  if (!long) return null;
  const sides: Dir4[] = long.along === 1 ? [0, 2] : [3, 1];
  for (const side of sides) {
    const cells = yardOn(t, s.id, long.row, side);
    if (!cells) continue;
    const drill = drillOf(long.row, side, new Set(cells));
    if (!drill) continue;
    return { house: s.id, row: long.row, along: long.along, side, cells, drill };
  }
  return null;
}

/** The barracks of a finished shape plan (the role R-K04 gave), each with its yard, lowest id first. */
export function barracksOf(t: Town & { roles: ReadonlyMap<StructureId, { role: string }> }): BarracksYard[] {
  const out: BarracksYard[] = [];
  for (const [id, r] of t.roles) {
    if (r.role !== 'barracks') continue;
    const s = t.structures.get(id);
    const y = s ? barracksYard(t, s) : null;
    if (y) out.push(y);
  }
  return out.sort((a, b) => a.house - b.house);
}

/** The unit step of a way (x, z). */
export const stepOf = (d: Dir4): readonly [number, number] => DIR4[d]! as readonly [number, number];
