// Flags (R-C02; Empire only, design 7; pieces owner): the empire's flagstaff, a tall pole with a
// long banner in the empire's colour (the block's colour: a placed Flag is given the empire's).
// The banner flies broadside to the default view (yaw 45: toward the screen's right or left), on
// whichever side is downwind of the town's prevailing wind (the bearing src/life/signals.ts wanders
// round): so it is never seen end on from where the player looks, and with the wind's sway it
// streams the way the other flags and the trees lean.
//
// Reads: the structure (cell, seed, colour) and the world's seed. Gives the frame of its
// 'flag-top' socket.

import { CELL_H, keyX, keyY, keyZ } from '@/core/grid';
import { compose, rotationY, translation, type Mat4, type Mat4Like } from '@/core/mat4';
import { rand } from '@/core/rand';
import { defineGenerator } from '@/gen/api';
import { MeshBuilder } from '@/gen/mesh';
import { flagTopSocketId } from '@/rules/roles/cannon-aim';
import { drawFlag, poleTop } from './draw';
import { isRaidersWorld } from './raiders';

/** The flag's frame on the map: the cell's floor centre, turned so the banner (+X) flies broadside to the default view, downwind. */
export function flagFrame(cell: number, worldSeed: number): Mat4 {
  // The prevailing wind of src/life/signals.ts windFieldAt: it blows along (cos b, sin b).
  const bearing = rand(worldSeed, 'wind', 'bearing') * Math.PI * 2;
  // The default view's screen-right on the map is (1, −1) / √2; the banner takes it or its opposite.
  const right = Math.cos(bearing) - Math.sin(bearing) >= 0;
  const angle = right ? -Math.PI / 4 : (3 * Math.PI) / 4; // the direction (cos a, sin a) the banner flies
  return compose(translation(keyX(cell) + 0.5, keyY(cell) * CELL_H, keyZ(cell) + 0.5), rotationY(-angle));
}

export default defineGenerator({
  kind: 'flag',
  build(s, plan) {
    const anchors: Record<string, Mat4Like> = {};
    const b = new MeshBuilder({ ink: s.id });
    const raiders = isRaidersWorld(plan.world.seed);
    for (const cell of s.cells) {
      const frame = flagFrame(cell, plan.world.seed);
      b.at(frame, () => drawFlag(b, { seed: s.seed, color: s.color, wobble: rand(s.seed, 'flag', 'wobble'), raiders }));
      anchors[flagTopSocketId(cell)] = compose(frame, translation(0, poleTop(), 0));
    }
    return { mesh: b.build(), anchors };
  },
});
