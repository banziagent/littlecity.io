// The working yards as the town sees them (./yards.ts): found from the role rules' sockets with the rules' own
// producer keys, and the stock: a plank or stone a cut, six at most, spent from the fullest.
import { describe, expect, test } from 'vitest';
import { resolveTown } from '@/resolve/index';
import { TerrainBuilder, TownBuilder } from '@/scenario';
import { emptyWorld } from '@/world/world';
import { onMap, Stock, STACK_FIRST, STACK_MOST, yardsOf } from './yards';

function town(flag = true) {
  const t = new TerrainBuilder(4);
  t.flat(1);
  t.rect(4, 4, 44, 19, 3);
  const ground = t.build();
  const b = new TownBuilder(emptyWorld(4), ground);
  b.house(10, 30, { floors: 1, w: 2, d: 2 }).path(12, 30, 13, 30).put('tree', 14, 28).put('tree', 15, 30).put('tree', 13, 32);
  b.house(24, 21, { floors: 1, w: 2, d: 1 }).path(26, 20, 26, 21);
  if (flag) b.put('flag', 37, 31);
  return resolveTown(b.world, ground);
}

describe('the yards', () => {
  test('each yard is found, the quarry with its face', () => {
    const { shape } = town();
    const yards = yardsOf(shape);
    expect(yards.map((y) => y.kind).sort()).toEqual(['quarry', 'sawpit']);
    const saw = yards.find((y) => y.kind === 'sawpit')!;
    // The shed runs east from the yard's first square (12, 30) toward (13, 30).
    expect(saw.at.x).toBe(12.5);
    const along = onMap(saw.at, 0, 0, 1);
    expect(along.x).toBeCloseTo(13.5);
    expect(along.z).toBeCloseTo(30.5);
    const q = yards.find((y) => y.kind === 'quarry')!;
    expect(q.face).toBeDefined();
    // The face square (26, 20) looks north to the rock.
    const rock = onMap(q.face!, 0, 0, 1);
    expect(rock.z).toBeCloseTo(19.5);
  });

  test('found without a Flag too (Free build)', () => {
    expect(yardsOf(town(false).shape)).toHaveLength(2);
  });

  test('the stock: starts with a little, a cut adds one (six at most), spending takes from the fullest', () => {
    const s = new Stock();
    s.seen('a', 0);
    s.seen('b', 0);
    expect(s.stacks.get('a')).toBe(STACK_FIRST);
    for (let i = 0; i < 10; i++) s.cut('a', i * 60);
    expect(s.stacks.get('a')).toBe(STACK_MOST);
    s.spent(3);
    expect(s.stacks.get('a')).toBe(STACK_MOST - 3);
    expect(s.stacks.get('b')).toBe(STACK_FIRST);
    s.spent(20);
    expect(s.stacks.get('a')).toBe(0);
    expect(s.stacks.get('b')).toBe(0);
    // The cut's progress: a minute a block, from the last cut.
    s.cut('b', 100);
    expect(s.progress('b', 130)).toBeCloseTo(0.5);
    s.keep(new Set(['b']));
    expect(s.stacks.has('a')).toBe(false);
  });
});
