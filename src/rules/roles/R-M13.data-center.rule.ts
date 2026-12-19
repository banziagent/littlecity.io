// R-M13 · Data center. A mass of marble of one colour, any connected footprint of nine tiles or more,
// every column exactly six storeys from the same floor: a windowless hall of louvres with coolers on its
// roof. The player's joke, and the town's: L76 pickets it.

import { columnIndex, keyX, keyY, keyZ, type CellKey } from '@/core/grid';
import { defineRule } from '@/resolve/engine/api';
import { bayOf, DC_MIN_TILES, DC_STOREYS, rackSlots, roofOf } from './data-center.lib';

export default defineRule({
  id: 'R-M13.data-center',
  part: 'roles',
  tier: 2,
  priority: 5995,
  about: 'Reads: marble structures of nine or more columns, each exactly six storeys of placed marble from one floor. Emits: role data-center; a server-bay where clear ground meets a wall; rack-slots; an exhaust-stack with a chimney-top socket.',
  find({ plan }) {
    const out = [];
    for (const s of plan.structures.values()) {
      if (s.kind !== 'marble' || s.cells.length < DC_MIN_TILES * DC_STOREYS) continue;
      if (keyY(s.cells[s.cells.length - 1]!) - keyY(s.cells[0]!) !== DC_STOREYS - 1) continue;
      const columns = new Set(s.cells.map((c) => columnIndex(keyX(c), keyZ(c))));
      // Six levels in all and six cells a column: every column is whole, from the same floor to the same roof.
      if (s.cells.length !== columns.size * DC_STOREYS) continue;
      out.push({ anchor: s.cells[0]!, structure: s.id });
    }
    return out;
  },
  apply(c, out, { plan }) {
    const id = c.structure!;
    const s = plan.structures.get(id)!;
    out.role(id, 'data-center');
    const bay = bayOf(s, plan);
    if (bay) out.feature({ type: 'server-bay', structure: id, cell: bay.cell, dir: bay.dir, params: { left: bay.left, right: bay.right, deep: bay.deep ? 1 : 0 } });
    const up = (cell: CellKey, n: number): CellKey => (cell + (n << 12)) as CellKey;
    for (const slot of rackSlots(s, plan, bay)) {
      for (const level of [2, 3, 4]) out.feature({ type: 'rack-slot', structure: id, cell: up(slot.cell, level), dir: slot.dir });
    }
    const stack = roofOf(s, plan).find((u) => u.kind === 'stack');
    if (stack) {
      const f = out.feature({ type: 'exhaust-stack', structure: id, cell: stack.cell });
      out.socket({ type: 'chimney-top', owner: f, cell: stack.cell, structure: id });
    }
  },
});
