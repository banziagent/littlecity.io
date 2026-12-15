// R-K02 · tier 2 · Sawpit (Empire's Stage 4, chapter 5; Free build too since 1.1; pieces owner). A small house
// with a work yard of path at the edge of the woods (./work-yard.lib.ts: 2–4 squares of path joined to
// nothing, beside the house, three trees or more within three columns of it, no rock face).
//
// The house takes the role 'sawpit'. Socket 'work-yard' on the yard's first cell, dir along it to the
// second: K10 draws the open saw shed over the pit there, two squares long, a log on its trestles; and
// src/life/lights/pieces the sawyer pair at the saw and the planks stacking up.
//
// The Empire's rules read the role (src/empire/lights/gold.ts: a producer of kind 'sawpit' at the house's
// main door, cutting a block a minute while staffed).
//
// Priority 9946: just after the quarry (a yard under rock is a quarry's), before the shops, inns and every
// plain house.

import { defineRule } from '@/resolve/engine/api';
import { workYards, type WorkYard } from './work-yard.lib';

export default defineRule<WorkYard>({
  id: 'R-K02.sawpit',
  part: 'roles',
  tier: 2,
  priority: 9946,
  townWide: true,
  about: 'Reads: path regions of 2–4 squares; the house beside one (storeys, footprint); trees within 3 of the yard. Claims: the role. Declares the work-yard socket.',
  find(ctx) {
    return workYards(ctx, 'sawpit').map((y) => ({ anchor: ctx.facts.structures.get(y.house)!.cells[0]!, structure: y.house, data: y }));
  },
  apply(c, out) {
    const y = c.data;
    out.role(y.house, 'sawpit');
    out.socket({ type: 'work-yard', cell: y.at, dir: y.dir, structure: y.house });
  },
});
