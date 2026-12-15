// Little City 1.1: Empire's working yards and barracks in Free build, one of each built by hand in a small
// village under a rock shelf, each at work: the quarry at the foot of the rock (quarrymen at the face and the
// stack), the sawpit by the woods (the sawyers at the pit), and the barracks (its soldiers drilling in their
// fenced yard, one at the straw man), in the colour of the Flag on the village square.
//
//   /?scenario=v11-yards

import { scenario } from '@/scenario';

export default scenario({
  name: 'v11-yards',
  seed: 1916,
  about: 'A village with a quarry, a sawpit and a barracks built by hand, all at work, and a Flag on its square.',
  terrain(t) {
    t.flat(1);
    // The rock shelf to the north, two levels over the village: the quarry's face along z = 15 | 16.
    t.rect(4, 4, 43, 15, 3);
  },
  build(b) {
    // The quarry: a cottage at the rock's foot, two squares of path against the face, joined to nothing.
    b.house(14, 17, { floors: 1, w: 2, d: 1, color: 5 });
    b.path(16, 16, 16, 17);
    // The sawpit: a cottage at the edge of the wood, its yard of two squares, the trees round it.
    b.house(25, 18, { floors: 1, w: 2, d: 2, color: 2 });
    b.path(27, 18, 28, 18);
    for (const [x, z] of [[30, 16], [31, 16], [33, 16], [35, 16], [32, 17], [34, 17], [31, 18], [33, 18], [35, 18], [29, 20], [32, 19], [34, 19], [36, 20], [28, 21], [30, 21], [33, 21], [35, 21], [31, 22], [34, 23], [37, 17]] as const) b.put('tree', x, z);
    // The barracks: a hall one square wide and four long on the lane, its drill yard fenced behind it.
    b.path(10, 24, 30, 24);
    b.house(13, 25, { floors: 1, w: 4, d: 1, color: 0 });
    for (let x = 13; x <= 16; x++) b.fenceEdge(x, 27, 'S');
    for (const z of [26, 27]) b.fenceEdge(13, z, 'W').fenceEdge(16, z, 'E');
    // The village: cottages along the lane, the square with its Flag (the barracks flies its colour).
    b.house(10, 22, { floors: 2, w: 2, d: 2, color: 3 }).house(19, 21, { floors: 2, w: 2, d: 2, color: 1 }).house(22, 25, { floors: 2, w: 2, d: 2, color: 4 });
    b.plaza(18, 25, 20, 27).put('flag', 19, 26, { color: 6 });
    b.house(25, 25, { floors: 1, w: 2, d: 2, color: 7 });
    for (const [x, z] of [[9, 26], [11, 28], [20, 29], [24, 28], [8, 19], [21, 18], [12, 20]] as const) b.put('tree', x, z);
  },
  cameras: [{ name: 'yards', yaw: 30, pitch: 34, zoom: 3.3, target: [21, 1, 21] }],
  expect(_plan, _dressing, check) {
    check.ok(check.applied('R-K01.quarry') === 1, 'a quarry');
    check.ok(check.applied('R-K02.sawpit') === 1, 'a sawpit');
    check.ok(check.applied('R-K04.barracks') === 1, 'a barracks');
  },
});
