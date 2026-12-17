// The ghost's grounding: the footprint under a piece and how far above it the
// piece stands, and the Erase tool's ghost.

import { describe, expect, test } from 'vitest';
import { CELL_H, edgeKey, key, SEA_Y } from '@/core/grid';
import type { Edit } from '@/core/world';
import { resolveShape } from '@/resolve/index';
import { flatTerrain, TownBuilder } from '@/scenario';
import { canApply, emptyWorld } from '@/world/world';
import { ghostFor, ghostForErase, groundMarks, groundUnder, type GhostHost } from './ghost';

const terrain = flatTerrain(1);

function town() {
  const b = new TownBuilder(emptyWorld(1), terrain);
  b.edit({ type: 'placeBlock', cell: key(10, 1, 10), kind: 'house', color: 6, from: null });
  b.edit({ type: 'placeBlock', cell: key(10, 2, 10), kind: 'house', color: 6, from: null });
  return b.world;
}

function host(world = town()): GhostHost {
  return {
    world,
    terrain,
    shape: resolveShape(world, terrain),
    can: (e: Edit) => canApply(world, terrain, e),
    preview: (w) => resolveShape(w, terrain),
  };
}

describe('the surface under a piece', () => {
  test('the ground, the top of the block below, or the sea', () => {
    const w = town();
    expect(groundUnder(w, terrain, 20, 20, 1)).toBeCloseTo(CELL_H);
    expect(groundUnder(w, terrain, 20, 20, 5)).toBeCloseTo(CELL_H);
    expect(groundUnder(w, terrain, 10, 10, 3)).toBeCloseTo(3 * CELL_H);
    expect(groundUnder(w, terrain, 10, 10, 6)).toBeCloseTo(3 * CELL_H);
    expect(groundUnder(w, terrain, 1, 1, 0)).toBeCloseTo(SEA_Y);
  });

  test('one footprint per column, under its lowest piece; an edge piece gets a strip on its side', () => {
    const w = town();
    const marks = groundMarks(
      [
        { type: 'placeBlock', cell: key(20, 3, 20), kind: 'house', color: 6, from: null },
        { type: 'placeBlock', cell: key(20, 2, 20), kind: 'house', color: 6, from: null },
        { type: 'placeEdge', edge: edgeKey(20, 1, 22, 'E'), kind: 'wall' } as Edit,
      ],
      w,
      terrain,
    );
    expect(marks).toHaveLength(2);
    expect(marks[0]).toMatchObject({ floor: expect.closeTo(CELL_H), base: expect.closeTo(2 * CELL_H) });
    // Just past the tile's sides: a hairline gap round the foot of the piece.
    expect(marks[0]).toMatchObject({ x0: expect.closeTo(19.95), z0: expect.closeTo(19.95), x1: expect.closeTo(21.05), z1: expect.closeTo(21.05) });
    // The strip straddles the line x = 21, thin across it.
    expect(marks[1]!.x0).toBeLessThan(21);
    expect(marks[1]!.x1).toBeGreaterThan(21);
    expect(marks[1]!.x1 - marks[1]!.x0).toBeLessThan(0.5);
  });
});

describe('the ghost', () => {
  test('a piece on top of a house is grounded on its roof', () => {
    const h = host();
    const g = ghostFor({ tries: [{ type: 'placeBlock', cell: key(10, 3, 10), kind: 'house', color: 6, from: null }], at: key(10, 3, 10) }, h)!;
    expect(g.ground).toHaveLength(1);
    expect(g.ground![0]).toMatchObject({ floor: expect.closeTo(3 * CELL_H), base: expect.closeTo(3 * CELL_H) });
  });

  test('the Erase tool shows the block it would take; bare ground shows nothing', () => {
    const h = host();
    const g = ghostForErase({ tries: [{ type: 'eraseBlock', cell: key(10, 2, 10) }], at: key(10, 2, 10) }, h)!;
    expect(g.erase).toEqual({ cell: key(10, 2, 10), part: 'block' });
    expect(g.show).toEqual([]);
    expect(g.ground![0]).toMatchObject({ floor: expect.closeTo(2 * CELL_H), base: expect.closeTo(2 * CELL_H) });
    expect(ghostForErase({ tries: [], at: key(20, 1, 20) }, h)).toBeNull();
  });
});
