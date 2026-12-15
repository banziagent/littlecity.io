// The barracks (R-K04, K11; Free build and Empire since 1.1): what makes one, what does not, no Flag needed, and
// its colours: the nearest Flag's, else the hall's own.

import { describe, expect, test } from 'vitest';
import { keyX, keyZ } from '@/core/grid';
import { resolveTown } from '@/resolve/index';
import type { ShapePlan } from '@/resolve/plan';
import { TerrainBuilder, TownBuilder } from '@/scenario';
import { emptyWorld } from '@/world/world';

function ground() {
  const t = new TerrainBuilder(4);
  t.flat(1);
  return t.build();
}

/**
 * The town: a long house four squares long (x 10–13, z 30) facing a lane to the north, its yard of bare ground
 * south of it (z 31–32) fenced on its three open sides; the rest of the town well away; with `flag` the Flag.
 */
function town(o: { flag?: boolean; house?: (b: TownBuilder) => void; yard?: (b: TownBuilder) => void; fence?: (b: TownBuilder) => void } = {}) {
  const t = ground();
  const b = new TownBuilder(emptyWorld(4), t);
  (o.house ?? ((x) => x.house(10, 30, { floors: 1, w: 4, d: 1, color: 2 })))(b);
  b.path(8, 29, 16, 29);
  (o.fence ??
    ((x) => {
      for (let i = 10; i <= 13; i++) x.fenceEdge(i, 32, 'S');
      for (const z of [31, 32]) x.fenceEdge(10, z, 'W').fenceEdge(13, z, 'E');
    }))(b);
  o.yard?.(b);
  b.house(34, 34, { floors: 2, w: 2, d: 2 }).path(30, 36, 40, 36);
  if (o.flag !== false) b.plaza(36, 30, 38, 32).put('flag', 37, 31);
  return resolveTown(b.world, t);
}

const roles = (shape: ShapePlan, role: string): number => [...shape.roles.values()].filter((r) => r.role === role).length;

describe('the barracks', () => {
  test('a long house with a fenced yard of bare ground along it is a barracks, drawn with its yard, porch and banner', () => {
    const { shape, dressing } = town();
    expect(roles(shape, 'barracks')).toBe(1);
    const props = dressing.props.filter((p) => p.type === 'barracks');
    const count = (v: string): number => props.filter((p) => p.variant === v).length;
    // Every square of the yard is earth; one target, one banner, one back door; the front's shields and the rack.
    expect(count('ground')).toBe(8);
    expect(count('target')).toBe(1);
    expect(count('banner')).toBe(1);
    expect(count('back-door')).toBe(1);
    expect(count('spear-rack')).toBe(1);
    expect(count('shields')).toBe(3);
    // The yard is a drill yard: nothing else stands in it.
    const yard = (c: number): boolean => keyX(c) >= 10 && keyX(c) <= 13 && keyZ(c) >= 31 && keyZ(c) <= 32;
    const other = dressing.props.filter((p) => p.type !== 'barracks' && 'cell' in p.at && yard((p.at as { cell: number }).cell));
    expect(other.map((p) => `${p.type}/${p.variant}`)).toEqual([]);
  });

  test('no Flag needed (Free build): the hall flies its own colour; with Flags about, the nearest one’s', () => {
    const colours = (r: ReturnType<typeof town>): number[] => [...new Set(r.dressing.props.filter((p) => p.type === 'barracks').map((p) => Number((p.params as { color?: number } | undefined)?.color)))];
    const bare = town({ flag: false });
    expect(roles(bare.shape, 'barracks')).toBe(1);
    // The hall was built in swatch 2.
    expect(colours(bare)).toEqual([2]);
    // A Flag far off in 5 and one near in 7: the near one's.
    const flown = town({ flag: false, yard: (b) => b.put('flag', 40, 10, { color: 5 }).put('flag', 15, 33, { color: 7 }) });
    expect(colours(flown)).toEqual([7]);
  });

  test('not by accident: a block of a house, a planted or open yard, or one too small is nothing', () => {
    // A house two squares deep: a home with a back garden, not a hall.
    const deep = (b: TownBuilder): void => {
      for (let i = 10; i <= 13; i++) b.fenceEdge(i, 33, 'S');
      for (const z of [32, 33]) b.fenceEdge(10, z, 'W').fenceEdge(13, z, 'E');
    };
    expect(roles(town({ house: (b) => b.house(10, 30, { floors: 1, w: 4, d: 2, color: 2 }), fence: deep }).shape, 'barracks')).toBe(0);
    // A garden square, a tree or a path in the yard: a garden, not a drill yard.
    expect(roles(town({ yard: (b) => b.garden(12, 32) }).shape, 'barracks')).toBe(0);
    expect(roles(town({ yard: (b) => b.put('tree', 11, 31) }).shape, 'barracks')).toBe(0);
    expect(roles(town({ yard: (b) => b.path(11, 31) }).shape, 'barracks')).toBe(0);
    // Open on one side: grass running off, not a shut yard.
    const open = (b: TownBuilder): void => {
      for (let i = 10; i <= 13; i++) b.fenceEdge(i, 32, 'S');
      b.fenceEdge(10, 31, 'W').fenceEdge(10, 32, 'W');
    };
    expect(roles(town({ fence: open }).shape, 'barracks')).toBe(0);
    // One square deep (no room for two ranks).
    const shallow = (b: TownBuilder): void => {
      for (let i = 10; i <= 13; i++) b.fenceEdge(i, 31, 'S');
      b.fenceEdge(10, 31, 'W').fenceEdge(13, 31, 'E');
    };
    expect(roles(town({ fence: shallow }).shape, 'barracks')).toBe(0);
    // A house of two squares: too short to be a hall.
    expect(roles(town({ house: (b) => b.house(11, 30, { floors: 1, w: 2, d: 1, color: 2 }) }).shape, 'barracks')).toBe(0);
  });

  test('a yard fenced with walls, or a hall of two storeys, is a barracks too', () => {
    const walls = (b: TownBuilder): void => {
      for (let i = 10; i <= 13; i++) b.fenceEdge(i, 32, 'S', 'wall');
      for (const z of [31, 32]) b.fenceEdge(10, z, 'W', 'wall').fenceEdge(13, z, 'E', 'wall');
    };
    expect(roles(town({ fence: walls }).shape, 'barracks')).toBe(1);
    expect(roles(town({ house: (b) => b.house(10, 30, { floors: 2, w: 4, d: 1, color: 2 }) }).shape, 'barracks')).toBe(1);
  });
});
