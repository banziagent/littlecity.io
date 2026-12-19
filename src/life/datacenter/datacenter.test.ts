// The data center in a town: the recipe (R-M13), what the town plans for it (L76), and the system that
// runs it against a recording stage: fans, the protest, the bottle through the game's own fire.

import { describe, expect, test } from 'vitest';
import { key } from '@/core/grid';
import type { Edit } from '@/core/world';
import { resolveTown } from '@/resolve';
import { flatTerrain, TownBuilder } from '@/scenario';
import { ruinStage } from '@/world/damage';
import { applyEdits, emptyWorld } from '@/world/world';
import { mischiefOf } from '../mischief/director';
import { createLife } from '../runtime';
import { createSignals } from '../signals';
import { recordingStage, step } from '../testing/stage';
import system from './datacenter.system';

function town(build: (b: TownBuilder) => void): { builder: TownBuilder; terrain: ReturnType<typeof flatTerrain>; resolve(): ReturnType<typeof resolveTown> } {
  const terrain = flatTerrain(13);
  const builder = new TownBuilder(emptyWorld(13), terrain);
  build(builder);
  return { builder, terrain, resolve: () => resolveTown(builder.world, terrain) };
}
const roleAt = (t: ReturnType<typeof resolveTown>, x: number, z: number): string | undefined => {
  const sid = t.shape.structureAt.get(key(x, 1, z));
  return sid === undefined ? undefined : t.shape.roles.get(sid)?.role;
};

describe('the recipe (R-M13)', () => {
  test('marble of one colour, nine tiles or more in any connected shape, every column six storeys', () => {
    // A square, a slab two by five, an L of ten, a line of nine.
    expect(roleAt(town((b) => b.fill('marble', 19, 19, 21, 21, { floors: 6 })).resolve(), 19, 19)).toBe('data-center');
    expect(roleAt(town((b) => b.fill('marble', 18, 19, 22, 20, { floors: 6 })).resolve(), 18, 19)).toBe('data-center');
    expect(roleAt(town((b) => b.fill('marble', 18, 18, 21, 19, { floors: 6 }).fill('marble', 18, 20, 18, 21, { floors: 6 })).resolve(), 18, 21)).toBe('data-center');
    expect(roleAt(town((b) => b.fill('marble', 15, 20, 23, 20, { floors: 6 })).resolve(), 15, 20)).toBe('data-center');
  });

  test('not with eight tiles, five or seven storeys, a column short, or two colours', () => {
    expect(roleAt(town((b) => b.fill('marble', 19, 19, 22, 20, { floors: 6 })).resolve(), 19, 19)).not.toBe('data-center');
    expect(roleAt(town((b) => b.fill('marble', 19, 19, 21, 21, { floors: 5 })).resolve(), 19, 19)).not.toBe('data-center');
    expect(roleAt(town((b) => b.fill('marble', 19, 19, 21, 21, { floors: 7 })).resolve(), 19, 19)).not.toBe('data-center');
    const short = town((b) => b.fill('marble', 19, 19, 21, 21, { floors: 6 }));
    short.builder.erase(20, 6, 20);
    expect(roleAt(short.resolve(), 19, 19)).not.toBe('data-center');
    // Two colours are two masses of marble: neither is nine tiles.
    expect(roleAt(town((b) => b.fill('marble', 19, 19, 20, 21, { floors: 6, color: 1 }).fill('marble', 21, 19, 21, 21, { floors: 6, color: 3 })).resolve(), 19, 19)).not.toBe('data-center');
  });

  test('its door is on the longest clear wall; shut in, it has none, and no protest', () => {
    const open = town((b) => b.fill('marble', 19, 19, 21, 21, { floors: 6 })).resolve();
    const bay = open.shape.features.find((f) => f.type === 'server-bay')!;
    expect(bay.cell).toBe(key(20, 1, 21));
    expect(bay.dir).toBe(2);
    expect(open.shape.features.filter((f) => f.type === 'rack-slot').length).toBeGreaterThanOrEqual(3);
    expect(open.dressing.actors.filter((a) => a.type === 'data-center')).toHaveLength(1);
    // The stack steams as a chimney smokes (L02).
    expect(open.dressing.actors.some((a) => a.type === 'smoke')).toBe(true);
    // No shops are let into its wall (U16), and nothing else claims it.
    expect(open.dressing.props.some((p) => p.rule === 'U16.shops-in-the-wall')).toBe(false);
    const shut = town((b) => {
      b.fill('marble', 19, 19, 21, 21, { floors: 6 });
      b.fill('house', 18, 18, 22, 18).fill('house', 18, 22, 22, 22).fill('house', 18, 19, 18, 21).fill('house', 22, 19, 22, 21);
    }).resolve();
    expect(roleAt(shut, 19, 19)).toBe('data-center');
    expect(shut.shape.features.some((f) => f.type === 'server-bay')).toBe(false);
    expect(shut.dressing.actors.some((a) => a.type === 'data-center')).toBe(false);
  });

  test('a town with no data center plans none of it', () => {
    const t = town((b) => b.fill('marble', 19, 19, 21, 21, { floors: 3 }).house(24, 20)).resolve();
    expect(t.shape.features.some((f) => f.type === 'server-bay' || f.type === 'rack-slot' || f.type === 'exhaust-stack')).toBe(false);
    expect(t.dressing.actors.some((a) => a.type === 'data-center')).toBe(false);
  });
});

describe('the data center, alive', () => {
  test('fans turn, the protest is drawn, the bottle blows the door in and sets the game\'s own fire with no undo step, and it all goes when the marble does', () => {
    const t = town((b) => {
      b.fill('marble', 19, 19, 21, 21, { floors: 6 });
      b.plaza(17, 22, 23, 24);
      b.house(16, 23).house(24, 23);
    });
    let now = t.resolve();
    const record = recordingStage(now);
    const signals = createSignals(13);
    const life = createLife(record.stage, signals, { behaviours: [], systems: [system] });
    // The app's side of mischief: edits go into the world, and we count the undo steps they would make.
    const director = mischiefOf(record.stage);
    const calls = { begin: 0, edit: 0, amend: 0 };
    const write = (edits: readonly Edit[]): void => {
      t.builder.world = applyEdits(t.builder.world, t.terrain, edits).world;
      now = t.resolve();
      record.setTown(now.shape, now.dressing);
      director.sync(now.shape);
      life.sync(now);
    };
    director.connect({ begin: () => void calls.begin++, apply: write, end: () => {}, abort: () => {}, edit: (e) => (calls.edit++, write(e)), amend: (e) => (calls.amend++, write(e)) });
    director.sync(now.shape);
    life.sync(now);
    const run = (seconds: number): void => {
      for (let s = 0; s < seconds; s += 0.1) {
        step(life, signals, 0.1);
        director.update(0.1, { wind: () => ({ dirX: 1, dirZ: 0, strength: 0 }) });
        director.flush();
      }
    };
    run(1);
    // Six fans on a three-by-three roof, and they turn.
    const fans = record.spawned.filter((r) => r.base[13]! > 5);
    expect(fans).toHaveLength(6);
    const before = fans[0]!.matrix[0];
    run(0.5);
    expect(fans[0]!.matrix[0]).not.toBeCloseTo(before!, 3);
    // The town opened with it standing: the protest is under way (people and placards drawn).
    const state = (globalThis as { __lcDataCenter?: { halls: Map<string, { crowd: { picket: { mood: string; provoke(w: string): void; protesters: { scale: number }[] } } | null }> } }).__lcDataCenter!;
    const crowd = [...state.halls.values()][0]!.crowd!;
    expect(crowd.picket.mood).toBe('march');
    expect(crowd.picket.protesters.length).toBe(7);
    const drawn = record.spawned.filter((r) => !r.released).length;
    expect(drawn).toBeGreaterThan(6 + 7 * 5);
    // The bottle.
    crowd.picket.provoke('riot');
    run(6);
    expect(director.engine.burning().length).toBeGreaterThan(0);
    expect(crowd.picket.mood).toBe('flee');
    run(30);
    // Out by itself. The door was blown in and its column came down on it, top to bottom; the wall either
    // side is only cracked, the back of the hall untouched, and no house was cracked or caught.
    expect(director.engine.burning()).toHaveLength(0);
    for (let y = 1; y <= 6; y++) expect(ruinStage(t.builder.world.blocks.get(key(20, y, 21))!.ruin), `door column, storey ${y}`).toBe(3);
    expect(ruinStage(t.builder.world.blocks.get(key(19, 1, 21))!.ruin)).toBe(1);
    expect(t.builder.world.blocks.get(key(20, 1, 19))!.ruin).toBeUndefined();
    for (const [cell, b] of t.builder.world.blocks) if (b.kind === 'house') expect(b.ruin, `house at ${cell}`).toBeUndefined();
    // The fan over the fallen column went with it; the others turn on.
    const gone = fans.filter((f) => !f.visible);
    expect(gone).toHaveLength(1);
    expect(gone[0]!.base[14]).toBeCloseTo(21.5);
    const turning = fans.find((f) => f.visible)!;
    const was = turning.matrix[0];
    run(0.5);
    expect(turning.matrix[0]).not.toBeCloseTo(was!, 3);
    // Nobody clicked: no undo step was made for it (the charring amends, as the town's mending does).
    expect(calls.begin).toBe(0);
    expect(calls.edit).toBe(0);
    expect(calls.amend).toBeGreaterThan(0);
    // Still a data center while it is scorched and mended; and it mends.
    expect(roleAt(now, 20, 20)).toBe('data-center');
    for (let i = 0; i < 130 && t.builder.world.blocks.get(key(20, 1, 21))!.ruin !== undefined; i++) run(1);
    expect(t.builder.world.blocks.get(key(20, 1, 21))!.ruin).toBeUndefined();
    expect(fans.every((f) => f.visible)).toBe(true);
    expect(['march', 'chant', 'standoff', 'riot']).toContain(crowd.picket.mood);
    // A block off the top: no longer the recipe. They cheer and go; everything drawn is given back.
    write([{ type: 'eraseBlock', cell: key(20, 6, 20) }]);
    expect(roleAt(now, 20, 20)).not.toBe('data-center');
    expect(state.halls.size).toBe(0);
    run(25);
    expect(record.spawned.every((r) => r.released)).toBe(true);
    life.dispose();
  });
});
