// A cannon ball striking a raid's longship (design 6.6, 7; pieces owner).
//
// Free build (Little City 1.1): one drawn stage per hit, through the raid's own damage (src/life/raid/raid.ts
// hit(): a blast reaching only this hull): the first scorches her and tears the sail (she sails slower), the
// second sets her burning, the third breaks her and she goes down, her raiders swimming for it. (In Empire,
// lights/main, the raid carries its gold and the longship counts its hull's hits by rank: `raid.gold`,
// `raid.hitVessel`.)

import type { Raid } from '@/life/raid/raid';
import type { Vessel } from '@/life/raid/vessel';

/** One cannon ball strikes this vessel of the raid. True when it did anything (it was afloat and not yet broken). */
export function hitLongship(raid: Raid, v: Vessel): boolean {
  if (raid.ended || v.hurt >= 3 || v.sink > 0.3) return false;
  // On this very hull: not on whatever lies nearest the point (a raid's rowing boat drawn up beside a beached
  // longship took the longship's hits).
  const next = (v.hurt + 1) as 1 | 2 | 3;
  // A blast centred on the hull's middle reaching nothing beyond it: d < 0 only on this hull.
  const on = 0.01, off = -99;
  raid.hit(v.x, v.z, next >= 3 ? on : off, next >= 2 ? on : off, on);
  return v.hurt >= next;
}
