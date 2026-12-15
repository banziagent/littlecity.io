// Little City 1.1: the Cannon, the Flag and the Monument in every damage state, as mischief-ruins-kinds has
// the other kinds (sound, scorched, half-burnt, burnt out, cracked, half-wrecked, rubble, then mending):
// mischief treats them as it treats a stall (the Monument is marble: it scorches, never catches).

import { scenario } from '@/scenario';
import type { PlacedKind } from '@/core/kinds';
import { ruinBox, STATES } from '../mischief/states';

const ROWS: readonly PlacedKind[] = ['cannon', 'flag', 'monument'];

export default scenario({
  name: 'v11-pieces-ruins',
  seed: 1915,
  about: 'Cannons, Flags and Monuments in every damage state.',
  terrain(t) {
    t.rect(1, 1, 46, 16, 1);
  },
  build(b) {
    ROWS.forEach((kind, r) => {
      const z = 2 + r * 4;
      STATES.forEach((st, i) => {
        const x = 1 + i * 4;
        b.put(kind, x, z, { color: 1 });
        ruinBox(b, x, 1, z, 1, 1, 1, st.ruin);
      });
    });
  },
  cameras: [{ name: 'all', yaw: 45, pitch: 32, zoom: 2.4, target: [23, 1, 7] }],
});
