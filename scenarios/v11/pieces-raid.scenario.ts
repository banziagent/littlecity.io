// Little City 1.1, the pieces from Empire in Free build: the grown harbour town with Cannons along its
// shore, and a Flag and a Monument on its squares. Open it with a raid on its way, and the guns answer it:
//
//   /?scenario=v11-pieces-raid&raid=now      (a longship lands; &raid=boats for rowing boats)

import { columnIndex, key, keyX, keyY, keyZ } from '@/core/grid';
import { scenario } from '@/scenario';
import harbour from '../core/grown-harbour.scenario';

export default scenario({
  ...harbour,
  name: 'v11-pieces-raid',
  about: 'The grown harbour town with Cannons along its shore and a Flag and a Monument on its squares, for a raid (?raid=now).',
  build(b) {
    harbour.build(b);
    const h = b.terrain.height;
    const empty = (x: number, z: number): boolean => b.onTerrain(x, z) === h[columnIndex(x, z)];
    // A gun every few squares of shore, on open ground by the water.
    let guns = 0;
    for (let z = 2; z < 46; z += 4) {
      for (let x = 2; x < 46; x += 4) {
        if (h[columnIndex(x, z)] === 0 || !empty(x, z)) continue;
        if (![[1, 0], [-1, 0], [0, 1], [0, -1]].some(([dx, dz]) => h[columnIndex(x + dx!, z + dz!)] === 0)) continue;
        try {
          b.put('cannon', x, z);
          guns++;
        } catch {
          // Not a walkable top: no gun.
        }
      }
    }
    // The Flag and the Monument on the two plaza squares nearest the middle of the town, each with room round it.
    let sx = 0, sz = 0;
    for (const c of b.world.blocks.keys()) [sx, sz] = [sx + keyX(c), sz + keyZ(c)];
    const mx = sx / Math.max(1, b.world.blocks.size), mz = sz / Math.max(1, b.world.blocks.size);
    const squares = [...b.world.floors]
      .filter(([c, f]) => f === 'plaza' && keyY(c) === h[columnIndex(keyX(c), keyZ(c))] && empty(keyX(c), keyZ(c)))
      .map(([c]) => c)
      .sort((a, c) => Math.hypot(keyX(a) - mx, keyZ(a) - mz) - Math.hypot(keyX(c) - mx, keyZ(c) - mz));
    const placed: number[] = [];
    for (const kind of ['flag', 'monument'] as const) {
      const at = squares.find((c) => placed.every((p) => Math.hypot(keyX(p) - keyX(c), keyZ(p) - keyZ(c)) >= 4) && !b.world.blocks.has(key(keyX(c), keyY(c), keyZ(c))));
      if (at === undefined) continue;
      b.put(kind, keyX(at), keyZ(at), kind === 'flag' ? { color: 6 } : {});
      placed.push(at);
    }
    void guns;
  },
  expect(_plan, _dressing, check) {
    check.ok(check.applied('R-C01.cannon') > 6, 'guns along the shore');
    check.ok(check.applied('R-C02.flag') === 1, 'a Flag');
    check.ok(check.applied('R-K03.monument') === 1, 'a Monument');
  },
});
