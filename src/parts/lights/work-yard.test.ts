// The working yards' meshes and the Monument's (pieces owner): sound, in budget, inside their squares, never
// bigger than what the town has (the saw shed's ridge under a cottage's, the Monument under the Flag).
import { describe, expect, test } from 'vitest';
import { findDuplicateFaces, validateMesh } from '@/gen/checks';
import { MeshBuilder, meshBounds, triangleCount, type MeshData } from '@/gen/mesh';
import { drawMonument } from '@/gen/monument/draw';
import { FLAG } from '@/style/flag';
import { drawCutFace, drawSawShed, drawStoneCart, pickMesh, pitSawMesh, planksMesh, SAW, stonesMesh } from './work-yard';

const built = (draw: (b: MeshBuilder) => void): MeshData => {
  const b = new MeshBuilder({ ink: 1 });
  draw(b);
  return b.build();
};

describe('the working yards', () => {
  const cases: [string, MeshData, number][] = [
    ['saw shed', built((b) => drawSawShed(b, 0.3)), 900],
    ['cut face (2 levels)', built((b) => drawCutFace(b, 2, 0.3)), 600],
    ['cut face (4 levels)', built((b) => drawCutFace(b, 4, 0.7)), 600],
    ['stone cart', built((b) => drawStoneCart(b, 0.3)), 400],
    ['planks (6)', planksMesh(6), 300],
    ['stones (6)', stonesMesh(6), 200],
    ['pit saw', pitSawMesh(), 100],
    ['pick', pickMesh(), 100],
    ['monument', built((b) => drawMonument(b, 0.5)), 1400],
  ];
  test.each(cases)('%s: a sound mesh in budget', (_name, mesh, budget) => {
    expect(validateMesh(mesh)).toEqual([]);
    expect(findDuplicateFaces(mesh)).toBe(0);
    expect(triangleCount(mesh)).toBeLessThanOrEqual(budget);
  });

  test('the saw shed stands on its two squares, its ridge under a one-storey cottage’s (0.8 and a roof of 0.5)', () => {
    const { min, max } = meshBounds(built((b) => drawSawShed(b, 0.3)));
    expect(min[1]).toBeGreaterThanOrEqual(0);
    expect(max[1]).toBeLessThan(0.8 + 0.5);
    expect(max[1]).toBeCloseTo(SAW.ridge + 0.04, 1);
    // Along the yard: from the first square's near edge to the second's far edge; across: inside the square.
    expect(min[2]).toBeGreaterThan(-0.5);
    expect(max[2]).toBeLessThan(1.5);
    expect(Math.max(-min[0], max[0])).toBeLessThan(0.5);
  });

  test('the cut face stands in its square and runs back into the rock, no higher than the rock', () => {
    for (const rise of [2, 3, 4]) {
      const { min, max } = meshBounds(built((b) => drawCutFace(b, rise, 0.5)));
      expect(min[1]).toBeGreaterThanOrEqual(0);
      expect(max[1]).toBeLessThanOrEqual(rise * 0.8);
      expect(max[2]).toBeLessThan(0.81);
      expect(Math.max(-min[0], max[0])).toBeLessThan(0.5);
    }
  });

  test('stacks grow by what is in them', () => {
    expect(triangleCount(planksMesh(0))).toBeLessThan(triangleCount(planksMesh(3)));
    expect(triangleCount(planksMesh(3))).toBeLessThan(triangleCount(planksMesh(6)));
    expect(triangleCount(stonesMesh(0))).toBe(0);
    expect(meshBounds(stonesMesh(6)).max[1]).toBeGreaterThan(meshBounds(stonesMesh(2)).max[1]);
  });

  test('the Monument: one square, taller than a house storey, shorter than the Flag', () => {
    const { min, max } = meshBounds(built((b) => drawMonument(b, 0.5)));
    expect(min[1]).toBeGreaterThanOrEqual(0);
    expect(max[1]).toBeGreaterThan(1.6);
    expect(max[1]).toBeLessThan(FLAG.pole);
    expect(Math.max(-min[0], max[0], -min[2], max[2])).toBeLessThanOrEqual(0.45);
  });
});
