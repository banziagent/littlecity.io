// K10 · tier 2 · The working yards' fixed things (Empire only; Stage 4; pieces owner). For each work yard the
// role rules declared (R-K01 the quarry, R-K02 the sawpit: the 'work-yard' and 'quarry-face' sockets):
//
//   a sawpit   the saw shed over its pit, two squares long, from the yard's first square along it
//   a quarry   the cut face on the square under the rock (+Z toward it), with the shear-legs; the stone cart
//              on its rail on the square beside it, running toward the face
//
// Claims every floor slot of the yard's squares, so nothing else (a lamp, a bench, a bike) stands in a
// working yard. Priority 995: first of the decoration.

import { columnIndex, keyX, keyY, keyZ, neighbor, type CellKey, type Dir4 } from '@/core/grid';
import { defineRule, slot, type Candidate } from '@/resolve/engine/api';
import { CELL_POSITIONS, type Slot } from '@/resolve/plan';

type Data = { variant: 'saw-shed' | 'cut-face' | 'stone-cart'; cell: CellKey; dir: Dir4; rise?: number; cells: CellKey[] };

const allSlots = (cells: readonly CellKey[]): Slot[] => cells.flatMap((c) => CELL_POSITIONS.map((p) => slot.floor(c, p)));

export default defineRule<Data>({
  id: 'K10.work-yards',
  part: 'decoration',
  tier: 2,
  priority: 995,
  about: 'Reads: the work-yard and quarry-face sockets of R-K01 and R-K02, and the terrain at the face. Emits: work-yard props (saw-shed, cut-face, stone-cart). Claims: every floor slot of the squares they stand on.',
  find(ctx) {
    const out: Candidate<Data>[] = [];
    const { plan, facts } = ctx;
    for (const s of plan.sockets) {
      if (s.structure === undefined || s.dir === undefined) continue;
      const role = plan.roles.get(s.structure)?.role;
      if (s.type === 'work-yard' && role === 'sawpit') {
        const cells = [s.cell, neighbor(s.cell, s.dir)];
        out.push({ anchor: s.cell, structure: s.structure, key: 'shed', data: { variant: 'saw-shed', cell: s.cell, dir: s.dir, cells } });
      } else if (s.type === 'work-yard' && role === 'quarry') {
        out.push({ anchor: s.cell, structure: s.structure, key: 'cart', data: { variant: 'stone-cart', cell: s.cell, dir: s.dir, cells: [s.cell] } });
      } else if (s.type === 'quarry-face' && role === 'quarry') {
        const n = neighbor(s.cell, s.dir);
        const rock = facts.terrain.height[columnIndex(keyX(n), keyZ(n))]!;
        const rise = Math.max(2, Math.min(4, rock - keyY(s.cell)));
        out.push({ anchor: s.cell, structure: s.structure, key: 'face', data: { variant: 'cut-face', cell: s.cell, dir: s.dir, rise, cells: [s.cell] } });
      }
    }
    return out;
  },
  claims: (c) => allSlots(c.data.cells),
  apply(c, out) {
    const d = c.data;
    out.prop({ type: 'work-yard', variant: d.variant, at: { cell: d.cell, pos: 'c', face: d.dir }, params: d.rise !== undefined ? { rise: d.rise } : undefined });
  },
});
