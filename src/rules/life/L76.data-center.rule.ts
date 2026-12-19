// L76 · 2 · The data center's door, and the town's opinion of it. A data center (R-M13) with a service
// door on clear ground gets one 'data-center' actor in front of it: the shutter life rolls up, and the
// address of the protest (src/life/datacenter: the marchers, their signs and tomatoes, the bottle, the
// robot). The actor has no home, so it stays while the hall is scorched and mended (a ruin's own
// dressing goes: src/resolve/ruins.ts). Two cells out, where the walking graph reaches, a viewpoint:
// residents stop to watch.

import { keyY, neighbor, NO_CELL, opposite, type Dir4 } from '@/core/grid';
import { defineRule } from '@/resolve/engine/api';
import { navOf } from './people.lib';

export default defineRule<{ feature: string }>({
  id: 'L76.data-center',
  part: 'life',
  tier: 2,
  priority: 676,
  about: 'Reads: data centers with a server-bay; the walking graph. Emits: one data-center actor on the cell in front of the door; a viewpoint haunt two or three cells out.',
  find({ plan }) {
    const out = [];
    for (const [id, r] of plan.roles) {
      if (r.role !== 'data-center') continue;
      const bay = plan.featuresByStructure.get(id)?.find((f) => f.type === 'server-bay' && f.cell !== undefined && f.dir !== undefined);
      if (bay) out.push({ anchor: bay.cell!, structure: id, data: { feature: bay.id } });
    }
    return out;
  },
  apply(c, out, ctx) {
    const bay = ctx.plan.featuresByStructure.get(c.structure!)?.find((f) => f.id === c.data.feature);
    if (!bay || bay.cell === undefined || bay.dir === undefined) return;
    const dir = bay.dir as Dir4;
    const front = neighbor(bay.cell, dir);
    if (front === NO_CELL) return;
    const p = (bay.params ?? {}) as { left?: number; right?: number; deep?: number };
    out.actor({ type: 'data-center', at: { cell: front, pos: 'c', face: dir }, params: { left: Number(p.left ?? 0), right: Number(p.right ?? 0), deep: Number(p.deep ?? 0) } });
    const nav = navOf(ctx);
    if (!nav) return;
    // Onlookers: beyond the marchers, facing the door.
    let at = front;
    for (let i = 0; i < (p.deep ? 3 : 2); i++) at = at === NO_CELL ? at : neighbor(at, dir);
    if (at !== NO_CELL && keyY(at) === keyY(front) && nav.nodeAt.has(at) && !ctx.plan.kinds.has(at)) out.socket({ type: 'haunt-viewpoint', cell: at, dir: opposite(dir) });
  },
});
