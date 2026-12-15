// R-K01 · tier 2 · Quarry (Empire's Stage 4, chapter 5; Free build too since 1.1; pieces owner). A small house
// with a work yard of path at the foot of a rock face (./work-yard.lib.ts: 2–4 squares of path joined to
// nothing, beside the house, one of them beside land standing 2 levels or more over it).
//
// The house takes the role 'quarry' and the tag 'stone-ground' (the quarryman's cottage is stone below,
// as a cliff house is). Sockets for its work: 'quarry-face' on the yard cell under the rock (dir toward
// the rock) and 'work-yard' on the square beside it (dir toward the face: the rail's way). K10 draws the
// cut face and the stone cart; src/life/lights/pieces the quarrymen and the stone stacked by size (in Free
// build ./free-yards.system.ts).
//
// The Empire's rules read the role (src/empire/lights/gold.ts: a producer of kind 'quarry' at the house's
// main door, cutting a block a minute while staffed).
//
// Priority 9947: before the shops, inns and every plain house (and the cliff house, which a quarry's
// house would otherwise be), after the watermill and boathouse (by the water, never on a yard of path).

import { defineRule } from '@/resolve/engine/api';
import { workYards, type WorkYard } from './work-yard.lib';

export default defineRule<WorkYard>({
  id: 'R-K01.quarry',
  part: 'roles',
  tier: 2,
  priority: 9947,
  townWide: true,
  about: 'Reads: path regions of 2–4 squares; the house beside one (storeys, footprint); terrain beside the yard. Claims: the role. Tags stone-ground. Declares the quarry-face and work-yard sockets.',
  find(ctx) {
    return workYards(ctx, 'quarry').map((y) => ({ anchor: ctx.facts.structures.get(y.house)!.cells[0]!, structure: y.house, data: y }));
  },
  apply(c, out) {
    const y = c.data;
    out.role(y.house, 'quarry');
    out.tag(y.house, 'stone-ground');
    out.socket({ type: 'quarry-face', cell: y.face!.cell, dir: y.face!.dir, structure: y.house });
    out.socket({ type: 'work-yard', cell: y.at, dir: y.dir, structure: y.house });
  },
});
