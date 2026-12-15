// The sawpit and the quarry (R-K01, R-K02; Free build and Empire since 1.1): what makes each, what does not, and
// that no Flag is needed (lights/main asked for the empire's Flag on the island).

import { describe, expect, test } from 'vitest';
import type { World } from '@/core/world';
import { resolveTown } from '@/resolve/index';
import type { ShapePlan } from '@/resolve/plan';
import { TerrainBuilder, TownBuilder } from '@/scenario';
import { emptyWorld } from '@/world/world';

/** An island at level 1 with a rock shelf at level 3 north of z = 20 (a face along z = 19|20). */
function ground() {
  const t = new TerrainBuilder(4);
  t.flat(1);
  t.rect(4, 4, 44, 19, 3);
  return t.build();
}

/** The town: a sawyer's cottage by a copse, a quarryman's cottage at the rock, and (with `flag`) the Flag. */
function town(o: { flag?: boolean; sawYard?: (b: TownBuilder) => void; quarryYard?: (b: TownBuilder) => void } = {}) {
  const t = ground();
  const b = new TownBuilder(emptyWorld(4), t);
  // The sawpit: a cottage, its yard of two squares east of it, three trees beside.
  b.house(10, 30, { floors: 1, w: 2, d: 2, color: 2 });
  (o.sawYard ?? ((x) => x.path(12, 30, 13, 30)))(b);
  b.put('tree', 14, 28).put('tree', 15, 30).put('tree', 13, 32);
  // The quarry: a cottage at the rock's foot, its yard of two squares against the face.
  b.house(24, 21, { floors: 1, w: 2, d: 1, color: 5 });
  (o.quarryYard ?? ((x) => x.path(26, 20, 26, 21)))(b);
  // The rest of the town, well away.
  b.house(34, 34, { floors: 2, w: 2, d: 2 }).path(30, 36, 40, 36);
  if (o.flag !== false) b.plaza(36, 30, 38, 32).put('flag', 37, 31);
  return { world: b.world, terrain: t };
}

function resolve(w: { world: World; terrain: ReturnType<typeof ground> }) {
  return resolveTown(w.world, w.terrain);
}
const roles = (shape: ShapePlan, role: string): number => [...shape.roles.values()].filter((r) => r.role === role).length;

describe('the sawpit and the quarry', () => {
  test('a cottage with a yard of path by the woods is a sawpit, one at the rock face a quarry', () => {
    const { shape, dressing } = resolve(town());
    expect(roles(shape, 'sawpit')).toBe(1);
    expect(roles(shape, 'quarry')).toBe(1);
    const yards = shape.sockets.filter((s) => s.type === 'work-yard');
    expect(yards).toHaveLength(2);
    expect(shape.sockets.filter((s) => s.type === 'quarry-face')).toHaveLength(1);
    // Drawn: the saw shed, the cut face and the stone cart.
    expect(dressing.props.filter((p) => p.type === 'work-yard').map((p) => p.variant).sort()).toEqual(['cut-face', 'saw-shed', 'stone-cart']);
  });

  test('no Flag needed (Free build): the same blocks without one make the sawpit and the quarry all the same', () => {
    const { shape, dressing } = resolve(town({ flag: false }));
    expect(roles(shape, 'sawpit')).toBe(1);
    expect(roles(shape, 'quarry')).toBe(1);
    expect(dressing.props.filter((p) => p.type === 'work-yard')).toHaveLength(3);
  });

  test('not by accident: a yard that is a way somewhere, too big, or without its woods is nothing', () => {
    // The yard joined to a lane: a street, not a yard.
    expect(roles(resolve(town({ sawYard: (b) => b.path(12, 30, 20, 30) })).shape, 'sawpit')).toBe(0);
    // One square: no shed fits.
    expect(roles(resolve(town({ sawYard: (b) => b.path(12, 30) })).shape, 'sawpit')).toBe(0);
    // Five squares: a yard is two to four.
    expect(roles(resolve(town({ sawYard: (b) => b.path(12, 30, 12, 34) })).shape, 'sawpit')).toBe(0);
    // A plaza beside it: part of a square.
    expect(roles(resolve(town({ sawYard: (b) => b.path(12, 30, 13, 30).plaza(12, 31, 13, 31) })).shape, 'sawpit')).toBe(0);
    // The quarry's yard away from the face: only a yard.
    expect(roles(resolve(town({ quarryYard: (b) => b.path(26, 21, 27, 21) })).shape, 'quarry')).toBe(0);
  });

  test('no woods, no sawpit: a yard with two trees is a yard', () => {
    const t = ground();
    const b = new TownBuilder(emptyWorld(4), t);
    b.house(10, 30, { floors: 1, w: 2, d: 2 }).path(12, 30, 13, 30).put('tree', 14, 28).put('tree', 15, 30);
    b.plaza(36, 30, 38, 32).put('flag', 37, 31);
    expect(roles(resolveTown(b.world, t).shape, 'sawpit')).toBe(0);
  });

  test('a big house is a home, not a sawyer’s: three storeys or more than four squares', () => {
    const t = ground();
    for (const opts of [{ floors: 3, w: 2, d: 2 }, { floors: 1, w: 3, d: 2 }]) {
      const b = new TownBuilder(emptyWorld(4), t);
      b.house(10, 30, opts).path(12, 30, 13, 30).put('tree', 14, 28).put('tree', 15, 30).put('tree', 13, 32);
      b.plaza(36, 30, 38, 32).put('flag', 37, 31);
      expect(roles(resolveTown(b.world, t).shape, 'sawpit')).toBe(0);
    }
  });
});
