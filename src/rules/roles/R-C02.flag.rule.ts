// R-C02 · tier 1 · Flag (Empire only, design 7; pieces owner).
//
//   every Flag       → the role 'flagstaff': a tall pole flying a long banner in the empire's
//                      colour (its block's colour; the gate gives a placed Flag the empire's)
//
// Declares the 'flag-top' socket at the pole's head; the flag generator gives its frame.

import { defineRule, type Candidate } from '@/resolve/engine/api';
import { flagTopSocketId } from './cannon-aim';

export default defineRule({
  id: 'R-C02.flag',
  part: 'roles',
  tier: 1,
  priority: 3970,
  about: 'Reads: nothing but the Flag itself. Claims: the Flag’s role. Declares the flag-top socket.',
  find({ facts }) {
    const out: Candidate<undefined>[] = [];
    for (const s of facts.structures.values()) if (s.kind === 'flag') out.push({ anchor: s.cells[0]!, structure: s.id });
    return out;
  },
  apply(c, out) {
    out.role(c.structure!, 'flagstaff');
    out.socket({ id: flagTopSocketId(c.anchor), type: 'flag-top', name: 'top', cell: c.anchor, structure: c.structure });
  },
});
