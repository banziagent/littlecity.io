// R-K03 · tier 1 · Monument (Empire only; Stage 4, chapter 5; pieces owner).
//
//   every Monument → the role 'monument': a marble column on a stepped plinth, a figure on top holding up a
//                    lamp (src/gen/monument). The almanac proves it by this role; the Empire's happiness may
//                    count it as pride (docs/lights/requests/pieces.md).

import { defineRule, type Candidate } from '@/resolve/engine/api';

export default defineRule({
  id: 'R-K03.monument',
  part: 'roles',
  tier: 1,
  priority: 3969,
  about: 'Reads: nothing but the Monument itself. Claims: its role.',
  find({ facts }) {
    const out: Candidate<undefined>[] = [];
    for (const s of facts.structures.values()) if (s.kind === 'monument') out.push({ anchor: s.cells[0]!, structure: s.id });
    return out;
  },
  apply(c, out) {
    out.role(c.structure!, 'monument');
  },
});
