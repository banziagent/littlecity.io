// Cannons (R-C01; Empire only, design 7; pieces owner): a bronze gun on a red field carriage,
// turned to the aim its rule pinned (toward the nearest open sea). It stands on whatever carries it:
// the ground, a tower or keep, a quay, a lighthouse gallery.
//
// Reads: the structure (cell, seed, colour), its tags (aim:<n>). With no tag (rules not run) it
// points south. Gives the frame of its 'cannon-muzzle' socket.

import { CELL_H, keyX, keyY, keyZ } from '@/core/grid';
import { compose, rotationY, translation, type Mat4, type Mat4Like } from '@/core/mat4';
import { rand } from '@/core/rand';
import { defineGenerator } from '@/gen/api';
import { MeshBuilder } from '@/gen/mesh';
import { muzzleSocketId, readAim } from '@/rules/roles/cannon-aim';
import { drawCannon, muzzleFrame } from './draw';

/** The cannon's own frame on the map: the cell's floor centre, turned so +Z is the aim. */
export function cannonFrame(cell: number, aim: number): Mat4 {
  const heading = (aim * Math.PI) / 8;
  return compose(translation(keyX(cell) + 0.5, keyY(cell) * CELL_H, keyZ(cell) + 0.5), rotationY(Math.PI - heading));
}


export default defineGenerator({
  kind: 'cannon',
  build(s, plan) {
    const anchors: Record<string, Mat4Like> = {};
    const b = new MeshBuilder({ ink: s.id });
    const aim = readAim(plan.tags.get(s.id)) ?? 8;
    for (const cell of s.cells) {
      const frame = cannonFrame(cell, aim);
      b.at(frame, () => drawCannon(b, { seed: s.seed, color: s.color, wobble: rand(s.seed, 'cannon', 'lean') }));
      anchors[muzzleSocketId(cell)] = compose(frame, muzzleFrame());
    }
    return { mesh: b.build(), anchors };
  },
});
