// The data center's layout (R-M13): where its service door, its forecourt, its rack slots and the plant
// on its roof are. Pure, and worked out from the structure alone, so the role rule (which emits the
// features), the marble generator (which draws them) and life (which spins the fans, rolls the shutter up
// and marches the protest) all read one answer.

import { above, CELL_H, columnIndex, edgeOf, keyX, keyY, keyZ, neighbor, NO_CELL, turn, type CellKey, type Dir4 } from '@/core/grid';
import type { ShapePlan, Structure } from '@/resolve/plan';

/** Storeys of a data center, exactly. */
export const DC_STOREYS = 6;
/** Columns in its footprint, at least. */
export const DC_MIN_TILES = 9;
/** The most fans that turn on one roof (a very big hall's other coolers are shut boxes). */
export const DC_MAX_FANS = 12;

/** The service door and the clear ground in front of it. */
export interface Bay {
  /** The ground-storey cell the door is in, and the side it is on. */
  cell: CellKey;
  dir: Dir4;
  /** Cells of clear, level ground along the wall to the viewer's left and right of the door's cell. */
  left: number;
  right: number;
  /** The clear ground is two cells deep all along (else one). */
  deep: boolean;
}

/** True if the cell beside a foot cell on side `dir` is open, level ground with nothing built on it and no fence between. */
function clearBeside(plan: ShapePlan, c: CellKey, dir: Dir4): boolean {
  const at = neighbor(c, dir);
  if (at === NO_CELL || keyY(at) <= 0 || plan.kinds.has(at) || plan.world.edges.has(edgeOf(c, dir))) return false;
  return plan.terrain.height[columnIndex(keyX(at), keyZ(at))] === keyY(at);
}

/**
 * The service door: the middle of a stretch of wall with clear, level ground in front of it, or undefined
 * when the hall is shut in on every side. The longest stretch wins, but three tiles is as good as any
 * longer; between equals, the south side, then east, north, west (the sides a town is mostly looked at from).
 */
export function bayOf(s: Structure, plan: ShapePlan): Bay | undefined {
  const footY = keyY(s.cells[0]!);
  const foot = s.cells.filter((c) => keyY(c) === footY);
  let best: Bay | undefined;
  let bestLen = 0;
  for (const dir of [2, 1, 0, 3] as const) {
    const walls = new Set(foot.filter((c) => clearBeside(plan, c, dir)));
    const right = turn(dir, -1), left = turn(dir, 1);
    const joins = (c: CellKey, d: Dir4): boolean => {
      const n = neighbor(c, d);
      return n !== NO_CELL && walls.has(n) && !plan.world.edges.has(edgeOf(neighbor(c, dir), d));
    };
    for (const start of walls) {
      if (joins(start, left)) continue;
      const run = [start];
      while (joins(run[run.length - 1]!, right)) run.push(neighbor(run[run.length - 1]!, right));
      if (Math.min(run.length, 3) <= bestLen) continue;
      bestLen = Math.min(run.length, 3);
      const mid = Math.floor((run.length - 1) / 2);
      // Deep: the row beyond is clear too, all along.
      const deep = run.every((c) => clearBeside(plan, neighbor(c, dir), dir));
      best = { cell: run[mid]!, dir, left: mid, right: run.length - mid - 1, deep };
    }
  }
  return best;
}

export type RoofKind = 'fan' | 'cooler' | 'pipes' | 'stack' | 'mast';

export interface RoofUnit {
  /** The top-storey cell it stands on. */
  cell: CellKey;
  kind: RoofKind;
  /** Pipes run along x (0) or along z (1); for the other kinds, the same axis (their long side). */
  axis: 0 | 1;
  /** A pipe run goes on into the next cell toward −axis / +axis. */
  before: boolean;
  after: boolean;
}

/**
 * The plant on the roof: rows of coolers along the hall's long side, every third row a service run (pipes
 * from end to end, with the exhaust stack at one end and the mast at the other of the first such row).
 * A hall one tile wide alternates along its length instead. Nothing stands where the player has built on the roof.
 */
export function roofOf(s: Structure, plan: ShapePlan): RoofUnit[] {
  const topY = keyY(s.cells[s.cells.length - 1]!);
  const all = s.cells.filter((c) => keyY(c) === topY);
  const tops = all.filter((c) => above(c) === NO_CELL || !plan.kinds.has(above(c)));
  if (tops.length === 0) return [];
  const xs = all.map(keyX), zs = all.map(keyZ);
  const x0 = Math.min(...xs), x1 = Math.max(...xs), z0 = Math.min(...zs), z1 = Math.max(...zs);
  const axis: 0 | 1 = x1 - x0 >= z1 - z0 ? 0 : 1;
  const along = (c: CellKey): number => (axis === 0 ? keyX(c) - x0 : keyZ(c) - z0);
  const across = (c: CellKey): number => (axis === 0 ? keyZ(c) - z0 : keyX(c) - x0);
  const narrow = (axis === 0 ? z1 - z0 : x1 - x0) === 0;
  const set = new Set(tops);
  // Service rows: the second of every three across; in a hall one tile wide, every third tile along.
  const service = (c: CellKey): boolean => (narrow ? along(c) % 3 === 1 : across(c) % 3 === 1);
  const stepAlong = (c: CellKey, sign: 1 | -1): CellKey => neighbor(c, (axis === 0 ? (sign > 0 ? 1 : 3) : sign > 0 ? 2 : 0) as Dir4);
  const out: RoofUnit[] = [];
  const firstRow = Math.min(...tops.filter(service).map(across), Infinity);
  let fans = 0;
  const fanCells = tops.filter((c) => !service(c));
  // Past the cap, every k-th cooler turns and the rest are shut.
  const every = Math.max(1, Math.ceil(fanCells.length / DC_MAX_FANS));
  for (const c of [...tops].sort((a, b) => across(a) - across(b) || along(a) - along(b))) {
    if (!service(c)) {
      const turning = fanCells.indexOf(c) % every === 0 && fans < DC_MAX_FANS;
      if (turning) fans++;
      out.push({ cell: c, kind: turning ? 'fan' : 'cooler', axis, before: false, after: false });
      continue;
    }
    const prev = stepAlong(c, -1), next = stepAlong(c, 1);
    const before = !narrow && prev !== NO_CELL && set.has(prev) && service(prev);
    const after = !narrow && next !== NO_CELL && set.has(next) && service(next);
    const lead = narrow ? along(c) === 1 : across(c) === firstRow;
    const kind: RoofKind = lead && !before ? 'stack' : lead && !after && before ? 'mast' : 'pipes';
    out.push({ cell: c, kind, axis, before, after });
  }
  // A hall with no service row at all (two tiles deep) gives up its last cooler for the stack.
  if (!out.some((u) => u.kind === 'stack') && out.length > 0) out[out.length - 1]!.kind = 'stack';
  return out;
}

/** World y of a data center's roof deck. */
export function roofY(s: Structure): number {
  return (keyY(s.cells[s.cells.length - 1]!) + 1) * CELL_H;
}

/** How high a cooler's casing stands, and its fan above the deck. */
export const COOLER = { size: 0.78, height: 0.24, fanY: 0.3, fanR: 0.27 } as const;
/** The exhaust stack: how tall, and how wide at its mouth. */
export const STACK = { height: 0.62, radius: 0.15 } as const;

/**
 * The middle column of every straight run of open wall three tiles or longer gets a tall rack slot (the
 * door's own column always does): the foot cell and side of each.
 */
export function rackSlots(s: Structure, plan: ShapePlan, bay: Bay | undefined): { cell: CellKey; dir: Dir4 }[] {
  const footY = keyY(s.cells[0]!);
  const foot = s.cells.filter((c) => keyY(c) === footY);
  const mine = new Set(foot);
  const out: { cell: CellKey; dir: Dir4 }[] = [];
  if (bay) out.push({ cell: bay.cell, dir: bay.dir });
  for (const dir of [0, 1, 2, 3] as const) {
    const open = (c: CellKey): boolean => {
      const n = neighbor(c, dir);
      return n === NO_CELL || (!mine.has(n) && plan.kinds.get(n) !== 'marble');
    };
    const right = turn(dir, -1), left = turn(dir, 1);
    for (const start of foot) {
      if (!open(start)) continue;
      const l = neighbor(start, left);
      if (l !== NO_CELL && mine.has(l) && open(l)) continue;
      const run = [start];
      for (;;) {
        const n = neighbor(run[run.length - 1]!, right);
        if (n === NO_CELL || !mine.has(n) || !open(n)) break;
        run.push(n);
      }
      if (run.length < 3) continue;
      if (bay && bay.dir === dir && run.includes(bay.cell)) continue;
      out.push({ cell: run[Math.floor((run.length - 1) / 2)]!, dir });
    }
  }
  return out;
}

/** The frame of the door on the ground: where its middle is at the foot of the wall, the way out of the wall (n), and along it to the viewer's right (u). */
export function bayFrame(bay: Bay): { x: number; y: number; z: number; nx: number; nz: number; ux: number; uz: number } {
  const dx = [0, 1, 0, -1][bay.dir]!, dz = [-1, 0, 1, 0][bay.dir]!;
  return { x: keyX(bay.cell) + 0.5 + dx * 0.5, y: keyY(bay.cell) * CELL_H, z: keyZ(bay.cell) + 0.5 + dz * 0.5, nx: dx, nz: dz, ux: dz, uz: -dx };
}
