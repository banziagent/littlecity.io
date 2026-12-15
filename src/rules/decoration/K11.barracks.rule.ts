// K11 · tier 2 · The barracks' fixed things (Empire's Stage 5a; Free build too since 1.1; pieces owner). For each
// barracks R-K04 gave its role (its yard worked out again by src/rules/roles/barracks.lib.ts):
//
//   the yard        packed earth over every square of it; the straw target on its post in the far corner at the
//                   row's high end; the banner on its pole in the near corner at the low end; the back
//                   door in the house's wall over the yard, by the middle of the drill ground (the squads come
//                   out of it)
//   the front       the house's long side away from the yard: two round shields hung on the wall at each square
//                   (not over the main door), and the spear rack beside the main door, where recruits are given
//                   their helmet and spear
//
// The banner's and the shields' colour: the nearest Flag's (in Empire, the empire's own), else the hall's own
// colour (the swatch it was built with).
//
// Claims every floor slot of the yard (it is a drill yard: no sheep, washing or bench in it, though it is bare
// ground shut in by fences), and the wall slot each thing on the front stands at. Priority 994: just after K10.

import { columnIndex, keyX, keyY, keyZ, neighbor, NO_CELL, opposite, type CellKey, type Dir4 } from '@/core/grid';
import { defineRule, slot, type Candidate } from '@/resolve/engine/api';
import { CELL_POSITIONS, type CellPos, type Slot } from '@/resolve/plan';
import { barracksYard, DRILL_OUT, type BarracksYard } from '../roles/barracks.lib';

/** The floor slot of a cell on side d (by that side's edge). */
const SIDE: Readonly<Record<Dir4, CellPos>> = { 0: 'n', 1: 'e', 2: 's', 3: 'w' };
/** The corner slot of a cell between sides a and b (one north or south, one east or west). */
function corner(a: Dir4, b: Dir4): CellPos {
  const ns = a === 0 || a === 2 ? a : b, ew = a === 1 || a === 3 ? a : b;
  return `${ns === 0 ? 'n' : 's'}${ew === 1 ? 'e' : 'w'}` as CellPos;
}

type Thing = { variant: 'ground' | 'target' | 'banner' | 'shields' | 'spear-rack' | 'back-door'; pos: CellPos; face: Dir4; look?: number };
type Data = { cell: CellKey; things: Thing[]; claims: 'all' | CellPos[]; also?: Slot[]; color: number };

/**
 * The barracks' colour (a swatch index, as the Flag's cloth takes it): the nearest Flag's to the hall (ties: the
 * first placed), else the hall's own. (lights/main: the empire's colour, the first Flag placed.)
 */
export function barracksColour(world: { blocks: ReadonlyMap<CellKey, { kind: string; color: number; seq: number }> }, hall: CellKey): number {
  let best: number | null = null, bd = Infinity, seq = Infinity;
  for (const [c, b] of world.blocks) {
    if (b.kind !== 'flag') continue;
    const d = Math.hypot(keyX(c) - keyX(hall), keyZ(c) - keyZ(hall));
    if (d < bd - 1e-9 || (Math.abs(d - bd) <= 1e-9 && b.seq < seq)) [best, bd, seq] = [b.color, d, b.seq];
  }
  return best ?? world.blocks.get(hall)?.color ?? 0;
}

export default defineRule<Data>({
  id: 'K11.barracks',
  part: 'decoration',
  tier: 2,
  priority: 994,
  about: 'Reads: barracks (R-K04) and their yards, their main doors, the nearest Flag’s colour or the hall’s own. Emits: barracks props (ground, target, banner, back-door, shields, spear-rack). Claims: every floor slot of the yard, and the wall slots of the front’s things.',
  find(ctx) {
    const { plan, facts } = ctx;
    const out: Candidate<Data>[] = [];
    for (const [id, r] of plan.roles) {
      if (r.role !== 'barracks') continue;
      const s = plan.structures.get(id);
      const y: BarracksYard | null = s ? barracksYard(facts, s) : null;
      if (!y) continue;
      const { row, along, side, cells } = y;
      const color = barracksColour(facts.world as never, row[Math.floor(row.length / 2)]!);
      const back = opposite(along) as Dir4, toHouse = opposite(side) as Dir4;
      const things = new Map<CellKey, Thing[]>();
      const add = (c: CellKey, t: Thing): void => void (things.get(c) ?? things.set(c, []).get(c)!).push(t);
      for (const c of cells) add(c, { variant: 'ground', pos: 'c', face: side });
      // The banner: the near corner of the yard at the row's low end, against the house.
      const near = neighbor(row[0]!, side);
      add(near, { variant: 'banner', pos: corner(toHouse, back), face: along });
      // The target: the yard square farthest out at the row's high end (beyond the drill ground if the yard is deeper).
      const depth = (c: CellKey): number => Math.abs((keyX(c) - keyX(row[0]!)) * (side === 1 || side === 3 ? 1 : 0) + (keyZ(c) - keyZ(row[0]!)) * (side === 0 || side === 2 ? 1 : 0));
      const alongOf = (c: CellKey): number => (along === 1 ? keyX(c) : keyZ(c));
      const far = [...cells].sort((a, b) => depth(b) - depth(a) || alongOf(b) - alongOf(a) || a - b)[0]!;
      add(far, depth(far) > DRILL_OUT ? { variant: 'target', pos: 'c', face: toHouse } : { variant: 'target', pos: corner(side, along), face: toHouse });
      // The back door: by the middle of the drill ground, in the house's wall.
      let door = y.drill.from;
      for (let i = 0; i < Math.floor((y.drill.length - 1) / 2); i++) door = neighbor(door, along);
      add(door, { variant: 'back-door', pos: SIDE[toHouse], face: side });
      // The hall's wall over the yard is kept plain (no creeper up it: D10's slot for that bay is taken).
      const house = new Set(row);
      for (const [c, list] of things) {
        const wall = house.has(neighbor(c, toHouse));
        out.push({ anchor: c, structure: id, key: `yard${c}`, data: { cell: c, things: list, claims: 'all', color, ...(wall ? { also: [slot.custom('D10.creepers', c, side)] } : {}) } });
      }
      // The front: the long side away from the yard, where the main door is (else no porch is drawn).
      const front = toHouse;
      const doors = (plan.featuresByStructure.get(id) ?? []).filter((f) => f.type === 'door' && f.cell !== undefined && f.dir !== undefined && keyY(f.cell) === keyY(row[0]!));
      const main = doors.find((f) => (f.params as { main?: number } | undefined)?.main === 1) ?? doors[0];
      const doorCell = main && main.dir === front ? main.cell! : NO_CELL;
      const inYard = new Set(cells);
      const free = (c: CellKey): boolean =>
        c !== NO_CELL && !inYard.has(c) && !facts.world.blocks.has(c) && facts.terrain.height[columnIndex(keyX(c), keyZ(c))] === keyY(c);
      row.forEach((h, i) => {
        const o = neighbor(h, front);
        if (!free(o)) return;
        if (h === doorCell) {
          // The spear rack beside the door, at the corner of the square in front of it.
          const pos = corner(side, along);
          out.push({ anchor: o, structure: id, key: `rack${o}`, data: { cell: o, things: [{ variant: 'spear-rack', pos, face: front }], claims: [pos], color } });
          return;
        }
        const pos = SIDE[side];
        out.push({ anchor: o, structure: id, key: `shields${o}`, data: { cell: o, things: [{ variant: 'shields', pos, face: front, look: i }], claims: [pos], color } });
      });
    }
    return out;
  },
  claims: (c): Slot[] => [...(c.data.claims === 'all' ? CELL_POSITIONS : c.data.claims).map((p) => slot.floor(c.data.cell, p)), ...(c.data.also ?? [])],
  apply(c, out) {
    const color = c.data.color;
    for (const t of c.data.things) out.prop({ type: 'barracks', variant: t.variant, at: { cell: c.data.cell, pos: t.pos, face: t.face }, params: { color, ...(t.look !== undefined ? { look: t.look } : {}) } });
  },
});
