// Empire's kinds, Cannon, Flag and Monument (design 7, 11): where they may stand, that they stand alone,
// and (Little City 1.1) that Free build has them too: on its tray, and in its share code from version 6,
// while every town without them is written exactly as it always was.

import { describe, expect, test } from 'vitest';
import { key } from '@/core/grid';
import { ALL_KINDS, EMPIRE_KINDS, EVERY_KIND, FREE_KINDS, isEmpireKind, KINDS, type PlacedKind } from '@/core/kinds';
import type { World } from '@/core/world';
import { resolveShape } from '@/resolve/index';
import { flatTerrain } from '@/scenario';
import { allPieceIds } from '@/ui/pieces';
import { codecFacts, fingerprintOf } from './codec-fingerprint';
import { legacyDecodeRanged, legacyEncodeRanged } from './legacy-codec5';
import { codecVersion, decodeTown, encodeDeflated, encodeRanged, encodeTown } from './save';
import { fromBase64Url, toBase64Url } from './deflate';
import { applyEdit, canApply, emptyWorld } from './world';

const flat = flatTerrain(4);
const at = (w: World, kind: PlacedKind, x: number, y: number, z: number): World =>
  applyEdit(w, flat, { type: 'placeBlock', cell: key(x, y, z), kind, color: 0, from: null });
const can = (w: World, kind: PlacedKind, x: number, y: number, z: number): boolean =>
  canApply(w, flat, { type: 'placeBlock', cell: key(x, y, z), kind, color: 0, from: null }).ok;

describe('the kind table', () => {
  test('Free build’s kinds are the fourteen they always were, in the same order', () => {
    expect(ALL_KINDS).toEqual(['house', 'tower', 'lighthouse', 'arch', 'dock', 'marble', 'pillar', 'stairs', 'windmill', 'tree', 'fountain', 'stall', 'fence', 'wall']);
    expect(EMPIRE_KINDS).toEqual(['cannon', 'flag', 'monument']);
    expect(EVERY_KIND).toEqual([...ALL_KINDS, 'cannon', 'flag', 'monument']);
    for (const k of ALL_KINDS) expect(KINDS[k].empireOnly, k).toBe(false);
    for (const k of EMPIRE_KINDS) expect(isEmpireKind(k)).toBe(true);
    expect(isEmpireKind('auto')).toBe(false);
  });

  test('1.1: Free build has the Cannon and the Flag too, after the fourteen, on its tray; not the Monument', () => {
    expect(FREE_KINDS).toEqual([...ALL_KINDS, 'cannon', 'flag']);
    expect(KINDS.cannon.freeBuild && KINDS.flag.freeBuild).toBe(true);
    expect(KINDS.monument.freeBuild).toBe(false);
    expect(allPieceIds()).toEqual(expect.arrayContaining(['cannon', 'flag']));
    expect(allPieceIds()).not.toContain('monument');
  });

  test('both stand on a walkable top like a stall: not solid, no building, merge with nothing, not for Auto', () => {
    for (const k of EMPIRE_KINDS) {
      const info = KINDS[k];
      expect(info).toMatchObject({ solid: false, building: false, autoTarget: false, merge: 'none', needsWalkableTop: true, waterOnly: false, keepsFloor: true, empireOnly: true });
    }
  });
});

describe('placing them', () => {
  const w0 = emptyWorld(4);

  test('on the ground, on a floor, on the top of a tower, a keep or a dock; never on water or on a stall', () => {
    for (const k of EMPIRE_KINDS) {
      expect(can(w0, k, 10, 1, 10), `${k} on ground`).toBe(true);
      expect(can(w0, k, 2, 0, 2), `${k} on water`).toBe(false);
      let w = at(w0, 'tower', 12, 1, 12);
      w = at(w, 'tower', 12, 2, 12);
      expect(can(w, k, 12, 3, 12), `${k} on a tower`).toBe(true);
      w = at(w0, 'marble', 14, 1, 14);
      expect(can(w, k, 14, 2, 14), `${k} on marble`).toBe(true);
      w = at(w0, 'dock', 2, 0, 20);
      expect(can(w, k, 2, 1, 20), `${k} on a dock`).toBe(true);
      w = at(w0, 'stall', 16, 1, 16);
      expect(can(w, k, 16, 2, 16), `${k} on a stall`).toBe(false);
      // Not in the air.
      expect(can(w0, k, 18, 3, 18), `${k} in the air`).toBe(false);
    }
  });

  test('nothing stands on one, and a path under one stays', () => {
    for (const k of EMPIRE_KINDS) {
      let w = applyEdit(w0, flat, { type: 'placeFloor', cell: key(10, 1, 10), floor: 'path' });
      w = at(w, k, 10, 1, 10);
      expect(w.floors.get(key(10, 1, 10))).toBe('path');
      expect(can(w, 'house', 10, 2, 10)).toBe(false);
      expect(can(w, k, 10, 2, 10)).toBe(false);
    }
  });

  test('side by side they stay two structures, and the Change tool leaves them alone', () => {
    let w = at(w0, 'cannon', 10, 1, 10);
    w = at(w, 'cannon', 11, 1, 10);
    w = at(w, 'flag', 12, 1, 10);
    const shape = resolveShape(w, flat);
    const ids = [10, 11, 12].map((x) => shape.structureAt.get(key(x, 1, 10)));
    expect(new Set(ids).size).toBe(3);
    expect(shape.kinds.get(key(10, 1, 10))).toBe('cannon');
    expect(shape.kinds.get(key(12, 1, 10))).toBe('flag');
    expect(canApply(w, flat, { type: 'setKind', cell: key(10, 1, 10), kind: 'house' }).ok).toBe(false);
    expect(canApply(w, flat, { type: 'setKind', cell: key(12, 1, 10), kind: 'auto' }).ok).toBe(false);
  });
});

describe('the share code: version 6 holds them (1.1), and a town without them is written as it always was', () => {
  const town = at(at(emptyWorld(4), 'house', 10, 1, 10), 'tower', 14, 1, 14);
  const withPieces = at(at(at(town, 'cannon', 20, 1, 20), 'flag', 22, 1, 22), 'monument', 24, 1, 22);
  const version = (code: string): number => fromBase64Url(code.slice(0, 4))![2]!;

  test('a town with none: version 5 as the frozen encoder writes it, byte for byte', () => {
    expect(encodeRanged(town)).toBe(legacyEncodeRanged(town));
    expect(version(encodeRanged(town))).toBe(5);
    expect(codecVersion(town)).not.toBe(6);
  });

  test('a town with them is written as version 6 and read back whole, colours and all', () => {
    const painted = applyEdit(withPieces, flat, { type: 'paint', cell: key(22, 1, 22), color: 5 });
    for (const w of [withPieces, painted]) {
      const code = encodeTown(w);
      expect(version(code)).toBe(6);
      expect(code).toBe(encodeRanged(w));
      expect(decodeTown(code)).toEqual({ ok: true, world: w });
    }
    expect(decodeTown(encodeTown(painted)).ok && (decodeTown(encodeTown(painted)) as { world: World }).world.blocks.get(key(22, 1, 22))!.color).toBe(5);
    // The deflated versions have no kind for them.
    expect(() => encodeDeflated(withPieces)).toThrow();
  });

  test('every piece, alone, stacked on a tower, side by side, high up and damaged, round-trips', () => {
    let w = town;
    w = at(w, 'tower', 30, 1, 30);
    w = at(w, 'tower', 30, 2, 30);
    w = at(w, 'monument', 30, 3, 30);
    for (let x = 4; x < 12; x++) w = at(w, EMPIRE_KINDS[x % 3]!, x, 1, 30);
    // A Cannon on a pillar above the old 32 storeys (the tall section).
    for (let y = 1; y < 36; y++) w = at(w, 'pillar', 36, y, 36);
    w = at(w, 'cannon', 36, 36, 36);
    const hurt = { ...w, blocks: new Map(w.blocks) };
    const c = key(5, 1, 30);
    hurt.blocks.set(c, { ...hurt.blocks.get(c)!, ruin: 2 });
    for (const t of [w, hurt]) expect(decodeTown(encodeTown(t))).toEqual({ ok: true, world: t });
  });

  test('a build from before 1.1 says a version 6 code is from another version, not damaged', () => {
    const code = encodeTown(withPieces);
    // A build before 1.1 knows versions 1 to 5 and says any other byte is another version: as this build
    // says of a version 7.
    const bytes = fromBase64Url(code)!;
    bytes[2] = 7;
    expect(decodeTown(toBase64Url(bytes))).toEqual({ ok: false, reason: 'This town was made by a different version of Little City.' });
    // And the same body under a version 5 header is refused, never misread, by this build and the frozen
    // version 5 decoder alike.
    bytes[2] = 5;
    expect(decodeTown(toBase64Url(bytes)).ok).toBe(false);
    expect(legacyDecodeRanged(toBase64Url(bytes)).ok).toBe(false);
  });

  test('the codec fingerprint changes with the three, so the forum server goes up first', () => {
    const f = codecFacts();
    expect(f.version).toBe(6);
    expect(f.placed.slice(-3)).toEqual(['cannon', 'flag', 'monument']);
    expect(fingerprintOf(f)).not.toBe(fingerprintOf({ ...f, version: 5, placed: f.placed.slice(0, -3) }));
  });
});
