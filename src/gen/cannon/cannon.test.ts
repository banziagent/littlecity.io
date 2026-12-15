import { describe, expect, test } from 'vitest';
import { key } from '@/core/grid';
import { multiply, positionOf, transformDir } from '@/core/mat4';
import { findDuplicateFaces, inkGroups, validateMesh } from '@/gen/checks';
import { allParts } from '@/gen/discover';
import { MeshBuilder, meshBounds, triangleCount, type MeshData } from '@/gen/mesh';
import { resolveTown } from '@/resolve/index';
import { AIMS, aimTag, dirOf, muzzleSocketId, readAim, seaAim } from '@/rules/roles/cannon-aim';
import cannonRule from '@/rules/roles/R-C01.cannon.rule';
import { TerrainBuilder, TownBuilder } from '@/scenario';
import { emptyWorld } from '@/world/world';
import cannonGen, { cannonFrame } from './cannon.gen';
import { drawCannon, muzzleFrame } from './draw';

/** Triangles per gun: about a stall's; the barrel's rings and the round balls are most of it. */
const BUDGET = 1100;

function draw(seed: number, color = 0): MeshData {
  const b = new MeshBuilder({ ink: seed });
  drawCannon(b, { seed, color, wobble: (seed % 7) / 7 });
  return b.build();
}

describe('the cannon', () => {
  test('a sound mesh, in budget, standing on the floor, inside its cell at every aim', () => {
    for (const seed of [1, 2, 3, 99]) {
      const mesh = draw(seed, seed % 8);
      expect(validateMesh(mesh)).toEqual([]);
      expect(findDuplicateFaces(mesh)).toBe(0);
      expect(triangleCount(mesh)).toBeLessThanOrEqual(BUDGET);
      const groups = inkGroups(mesh).size;
      expect(groups).toBeGreaterThanOrEqual(8);
      expect(groups).toBeLessThanOrEqual(14);
      const { min, max } = meshBounds(mesh);
      expect(min[1]).toBeGreaterThanOrEqual(-0.01); // the wheels and the trail sit on the floor (the lean may sink one a hair)
      expect(max[1]).toBeGreaterThan(0.35);
      expect(max[1]).toBeLessThan(0.6);
      // Round the cell's middle: no point further than 0.56 from it, so at any turn nothing reaches more
      // than a few hundredths into the next cell (the art guide allows an eave's 0.12).
      for (let v = 0; v < mesh.position.length; v += 3) expect(Math.hypot(mesh.position[v]!, mesh.position[v + 2]!)).toBeLessThan(0.56);
    }
  });

  test('the muzzle is in front, raised, and points the way the gun is turned', () => {
    for (let aim = 0; aim < AIMS; aim++) {
      const cell = key(20, 1, 20);
      const m = multiply(cannonFrame(cell, aim), muzzleFrame());
      const [x, y, z] = positionOf(m);
      const [dx, dz] = dirOf((aim * Math.PI) / 8);
      expect((x - 20.5) * dx + (z - 20.5) * dz).toBeGreaterThan(0.3);
      expect(y).toBeGreaterThan(0.8 + 0.25);
      const out = transformDir(m, [0, 0, 1]);
      expect(out[0] * dx + out[2] * dz).toBeGreaterThan(0.95);
      expect(out[1]).toBeGreaterThan(0);
    }
  });

  test('the same seed draws the same gun; the paint picks the carriage', () => {
    expect(draw(5).position).toEqual(draw(5).position);
    expect(draw(5, 0).color).not.toEqual(draw(5, 1).color);
  });
});

describe('R-C01 and the generator together', () => {
  const t = new TerrainBuilder(9).flat(1).water(4, 30, 43, 43).water(4, 4, 8, 43).build();
  const b = new TownBuilder(emptyWorld(9), t);
  b.put('cannon', 20, 28); // the south sea is 2 away
  b.put('cannon', 10, 15); // the west sea is 2 away
  b.put('cannon', 9, 29); // the corner: both
  for (let z = 30; z <= 34; z++) b.block('dock', 20, 0, z);
  b.block('cannon', 20, 1, 34); // the end of a pier
  b.tower(30, 20, { floors: 2 });
  b.block('cannon', 30, 3, 20); // on a tower
  const plan = resolveTown(b.world, t, { rules: [cannonRule] }).shape;
  const aimAt = (x: number, y: number, z: number): number | undefined => readAim(plan.tags.get(plan.structureAt.get(key(x, y, z))!));

  test('each points at the nearest open sea', () => {
    expect(aimAt(20, 1, 28)).toBe(8); // south
    expect(aimAt(10, 1, 15)).toBe(12); // west
    expect(aimAt(9, 1, 29)).toBe(10); // south-west
    expect(aimAt(20, 1, 34)).toBe(8); // out along the pier
    expect(aimAt(30, 3, 20)).toBe(8);
  });

  test('with no sea at all, south', () => {
    const land = new TerrainBuilder(1).flat(1).build();
    const all = new TerrainBuilder(1).flat(1).build();
    all.height.fill(1);
    expect(seaAim(all, key(20, 1, 20))).toBe(8);
    expect(seaAim(land, key(20, 1, 20))).not.toBeUndefined();
    expect(readAim(new Set([aimTag(17)]))).toBe(1);
  });

  test('the generator draws each and gives its muzzle socket a frame', () => {
    let guns = 0;
    for (const s of plan.structures.values()) {
      if (s.kind !== 'cannon') continue;
      guns++;
      const out = cannonGen.build(s, plan, allParts());
      expect(validateMesh(out.mesh)).toEqual([]);
      expect(out.anchors[muzzleSocketId(s.cells[0]!)]).toBeDefined();
    }
    expect(guns).toBe(5);
  });
});
