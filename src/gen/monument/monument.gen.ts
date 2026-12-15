// Monuments (R-K03; Empire only; Stage 4, chapter 5; pieces owner): a marble column on a stepped plinth with
// a figure holding up a lamp (./draw.ts), turned so the lamp is held out toward the default view's right.
//
// Reads: the structure (cell, seed).

import { CELL_H, keyX, keyY, keyZ } from '@/core/grid';
import { compose, rotationY, translation } from '@/core/mat4';
import { rand } from '@/core/rand';
import { defineGenerator } from '@/gen/api';
import { MeshBuilder } from '@/gen/mesh';
import { drawMonument } from './draw';

export default defineGenerator({
  kind: 'monument',
  build(s) {
    const b = new MeshBuilder({ ink: s.id });
    for (const cell of s.cells) {
      // The default view looks from the south-east: the figure faces it, the lamp toward the screen's right.
      const frame = compose(translation(keyX(cell) + 0.5, keyY(cell) * CELL_H, keyZ(cell) + 0.5), rotationY(Math.PI / 4));
      b.at(frame, () => drawMonument(b, rand(s.seed, 'monument', 'wobble')));
    }
    return { mesh: b.build(), anchors: {} };
  },
});
