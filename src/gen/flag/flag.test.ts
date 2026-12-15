import { describe, expect, test } from 'vitest';
import { key } from '@/core/grid';
import { transformDir } from '@/core/mat4';
import { findDuplicateFaces, inkGroups, validateMesh } from '@/gen/checks';
import { allParts } from '@/gen/discover';
import { MeshBuilder, meshBounds, PATTERN, triangleCount, type MeshData } from '@/gen/mesh';
import { resolveTown } from '@/resolve/index';
import { flagTopSocketId } from '@/rules/roles/cannon-aim';
import flagRule from '@/rules/roles/R-C02.flag.rule';
import { flatTerrain, TownBuilder } from '@/scenario';
import { FLAG } from '@/style/flag';
import { emptyWorld } from '@/world/world';
import { bannerColor, drawFlag } from './draw';
import flagGen, { flagFrame } from './flag.gen';

function draw(color: number, seed = 3): MeshData {
  const b = new MeshBuilder({ ink: seed });
  drawFlag(b, { seed, color, wobble: (seed % 5) / 5 });
  return b.build();
}

describe('the Flag', () => {
  test('a sound mesh, in budget: a foot, a pole, a ball and the cloth, a bench and a notice board', () => {
    for (let c = 0; c < 8; c++) {
      const mesh = draw(c, c + 1);
      expect(validateMesh(mesh)).toEqual([]);
      expect(findDuplicateFaces(mesh)).toBe(0);
      expect(triangleCount(mesh)).toBeLessThanOrEqual(400);
      // foot, pole, ball, cloth; bench feet and seat; the board's posts, board, cap and notices (Stage 4).
      expect(inkGroups(mesh).size).toBe(10);
    }
  });

  test('taller than a two-storey house and its roof, standing on the floor', () => {
    const { min, max } = meshBounds(draw(0));
    expect(min[1]).toBeGreaterThanOrEqual(0);
    expect(max[1]).toBeGreaterThan(2 * 0.8 + 0.6 + 0.4);
    // The banner flies along +X; the foot, the bench and the board within the cell, which the frame turns by an
    // eighth: inside |x| + |z| < 0.7.
    expect(max[0]).toBeGreaterThan(FLAG.fly * 0.95);
    expect(Math.abs(min[2])).toBeLessThan(0.4);
    const ground = draw(0);
    for (let v = 0; v < ground.position.length / 3; v++) {
      if (ground.position[v * 3 + 1]! > 0.6) continue;
      expect(Math.abs(ground.position[v * 3]!) + Math.abs(ground.position[v * 3 + 2]!)).toBeLessThan(0.7);
    }
  });

  test('the cloth moves with the wind and the pole does not; the free end most', () => {
    const mesh = draw(4);
    let cloth = 0, most = 0, mostX = 0;
    for (let v = 0; v < mesh.pattern.length; v++) {
      if (mesh.pattern[v] !== PATTERN.cloth) {
        expect(mesh.sway[v]).toBe(0);
        continue;
      }
      cloth++;
      const x = mesh.position[v * 3]!;
      if (x < 0.01) expect(mesh.sway[v]).toBe(0);
      if (mesh.sway[v]! >= most) [most, mostX] = [mesh.sway[v]!, x];
    }
    expect(cloth).toBeGreaterThan(50);
    expect(most).toBeCloseTo(FLAG.sway, 5);
    expect(mostX).toBeGreaterThan(FLAG.fly * 0.9);
  });

  test('each colour of the empire is a banner of its own', () => {
    expect(new Set(Array.from({ length: 8 }, (_, i) => bannerColor(i))).size).toBe(8);
    expect(draw(1).color).not.toEqual(draw(2).color);
  });

  test('the banner flies broadside to the default view (screen right or left), on the downwind side', () => {
    for (let seed = 1; seed < 40; seed++) {
      const [dx, , dz] = transformDir(flagFrame(key(10, 1, 10), seed), [1, 0, 0]);
      expect(Math.abs(dx + dz)).toBeLessThan(1e-9); // along (1, −1) or (−1, 1)
      expect(Math.abs(dx)).toBeCloseTo(Math.SQRT1_2, 9);
    }
  });
});

test('R-C02 and the generator: every Flag is a flagstaff with its top socket', () => {
  const t = flatTerrain(5);
  const b = new TownBuilder(emptyWorld(5), t);
  b.put('flag', 10, 10, { color: 3 }).put('flag', 11, 10);
  b.tower(14, 14, { floors: 2 }).block('flag', 14, 3, 14);
  const plan = resolveTown(b.world, t, { rules: [flagRule] }).shape;
  let flags = 0;
  for (const s of plan.structures.values()) {
    if (s.kind !== 'flag') continue;
    flags++;
    expect(plan.roles.get(s.id)?.role).toBe('flagstaff');
    const out = flagGen.build(s, plan, allParts());
    expect(validateMesh(out.mesh)).toEqual([]);
    expect(out.anchors[flagTopSocketId(s.cells[0]!)]).toBeDefined();
  }
  expect(flags).toBe(3);
});
