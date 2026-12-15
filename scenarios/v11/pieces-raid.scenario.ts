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
  // Opens on the town's own bay, where a raid lands (the heart of the town is about (31, 11)).
  cameras: [{ name: 'bay', yaw: 45, pitch: 34, zoom: 2.6, target: [34, 1, 12] }, ...(harbour.cameras ?? [])],
  about: 'The grown harbour town with Cannons along its shore and a Flag and a Monument on its squares, for a raid (?raid=now).',
  build(b) {
    harbour.build(b);
    const h = b.terrain.height;
    const empty = (x: number, z: number): boolean => b.onTerrain(x, z) === h[columnIndex(x, z)];
    // A gun every few squares round the shore: open ground a square back from the water (the beaches stay
    // free for a raid to land on), at least five squares apart; round the bay the raid makes for (the town's
    // east shore, her beach about (40, 13)) three apart and on the sand too, so she comes under fire well
    // before she lands.
    const guns: [number, number][] = [];
    const apart = (x: number, z: number): number => (Math.hypot(x - 40, z - 13) < 11 ? 3 : 5);
    for (let z = 1; z < 47; z++) {
      for (let x = 1; x < 47; x++) {
        // Never on a path or a square: a gun there would cut the town's streets.
        if (h[columnIndex(x, z)] === 0 || !empty(x, z) || b.world.floors.has(key(x, h[columnIndex(x, z)]!, z))) continue;
        const wet = (r: number): boolean => [[r, 0], [-r, 0], [0, r], [0, -r]].some(([dx, dz]) => h[columnIndex(x + dx!, z + dz!)] === 0);
        // Round the bay a gun may stand on the sand at the water's edge too, all but the raid's own beach.
        const bay = Math.hypot(x - 40, z - 13);
        if (bay < 11 ? bay < 3.5 || !wet(2) : wet(1) || !wet(2)) continue;
        if (guns.some(([gx, gz]) => Math.hypot(gx - x, gz - z) < Math.min(apart(x, z), apart(gx, gz)))) continue;
        try {
          b.put('cannon', x, z);
          guns.push([x, z]);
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
  },
  expect(_plan, _dressing, check) {
    check.ok(check.applied('R-C01.cannon') > 6, 'guns along the shore');
    check.ok(check.applied('R-C02.flag') === 1, 'a Flag');
    check.ok(check.applied('R-K03.monument') === 1, 'a Monument');
  },
});
