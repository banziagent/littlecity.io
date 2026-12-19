// L76: the data center's service shutter, as its own instance so life can roll it up
// (src/life/datacenter/datacenter.system.ts). Frame: the middle of the forecourt cell in front of the
// door, +Z away from the wall; the shutter hangs in the doorway half a cell behind, from its head.

import { translation } from '@/core/mat4';
import { definePart } from '@/gen/api';
import { BAY, shutterLeaf } from '@/parts/monuments/server-hall';

/** Where the shutter's head is in the actor's frame. */
export const SHUTTER_AT: readonly [number, number, number] = [0, BAY.head, -0.5 + BAY.shutterZ];

export default definePart({
  actor: 'data-center',
  build(_item, ctx) {
    const b = ctx.mesh();
    b.at(translation(SHUTTER_AT[0], SHUTTER_AT[1], SHUTTER_AT[2]), () => shutterLeaf(b));
    return { mesh: b.build(), animated: true };
  },
});
