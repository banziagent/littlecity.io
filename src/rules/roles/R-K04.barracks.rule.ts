// R-K04 · tier 2 · Barracks (Empire's Stage 5a, chapter 6; Free build too since 1.1; pieces owner). A long
// house, one square wide and three to eight long, with a drill yard of bare ground fenced along its whole length
// (./barracks.lib.ts). (lights/main asked for an island with the empire's Flag as well: `underFlag`.)
//
// The house takes the role 'barracks' (drawn timber-framed over plaster: src/style/houses.ts). K11 draws its
// porch of shields, the spear rack, the drill yard's packed earth, the straw target and the banner; the squads
// (src/life/lights/pieces/barracks.system.ts) are trained and drill there.
//
// The Empire's rules read the role (src/empire/lights/empire.ts: `barracks()`, `train`; `at` is the house's
// lowest cell, as for a shipyard).
//
// Priority 9948: before the work yards (a long house of three is small enough to be a sawyer's), the shops,
// inns and every plain house; after the watermill and boathouse (by the water, never with a fenced yard).

import { defineRule } from '@/resolve/engine/api';
import { barracksYard, type BarracksYard } from './barracks.lib';

export default defineRule<BarracksYard>({
  id: 'R-K04.barracks',
  part: 'roles',
  tier: 2,
  priority: 9948,
  townWide: true,
  about: 'Reads: houses one square wide and 3–8 long (storeys, footprint); the bare ground along one long side, its fences and walls. Claims: the role.',
  find(ctx) {
    const out = [];
    for (const s of ctx.facts.structures.values()) {
      if (s.kind !== 'house' || ctx.plan.roles.has(s.id)) continue;
      const y = barracksYard(ctx.facts, s);
      if (y) out.push({ anchor: s.cells[0]!, structure: s.id, data: y });
    }
    return out;
  },
  apply(c, out) {
    out.role(c.data.house, 'barracks');
  },
});
