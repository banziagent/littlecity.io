// R-M13 · the data center, drawn onto the marble mass. Low, long and windowless in manner even at six
// storeys: three bands tie the storeys into a ground floor, two double-height halls and a plant floor;
// flat piers stand on the cell lines; louvre panels run along the top of each hall and round the plant
// floor; the door's column carries the sign and a tall slot that shows the racks; the roof is rows of
// coolers along a run of pipes, a stack that steams (L02) and a mast.
//
// The pieces are src/parts/monuments/server-hall.ts; where they go is src/rules/roles/data-center.lib.ts
// (shared with life, which turns the fans and rolls the shutter up: src/life/datacenter).

import { CELL_H, keyX, keyY, keyZ, neighbor, turn, type CellKey, type Dir4 } from '@/core/grid';
import { compose, rotationY, translation, type Mat4Like } from '@/core/mat4';
import { rand } from '@/core/rand';
import { faceFrame } from '@/gen/frames';
import { PATTERN, type ColorInput, type MeshBuilder } from '@/gen/mesh';
import { ownSockets } from '@/parts/monuments/kit';
import { cableTray, cloudSign, cooler, exhaustStack, louvre, mast, pipeRun, rackSlot, serviceDoor } from '@/parts/monuments/server-hall';
import type { Feature, ShapePlan, Structure } from '@/resolve/plan';
import { roofOf } from '@/rules/roles/data-center.lib';
import { MONUMENTS } from '@/style/monuments';
import { PALETTE } from '@/style/palette';
import type { MarbleCell } from './marble.gen';

/** How far the piers stand out of the wall, and their half width. */
const PIER = { proud: 0.028, half: 0.07 } as const;
/** The bands between the floors: how high, how far out. */
const BAND = { h: 0.07, out: 0.04 } as const;

export interface HallContext {
  b: MeshBuilder;
  s: Structure;
  plan: ShapePlan;
  cells: readonly MarbleCell[];
  byCell: ReadonlyMap<CellKey, MarbleCell>;
  stone: ColorInput;
  features: readonly Feature[];
  anchors: Record<string, Mat4Like>;
  /** The marble generator's band round the mass (see marble.gen.ts). */
  band(has: (c: MarbleCell, d: number) => boolean, y0: (c: MarbleCell) => number, h: number, reach: number, inset?: number): void;
  /** Life draws the shutter and the fans (their parts exist); otherwise they are drawn here, still. */
  moving: boolean;
}

/** Storeys whose top carries a band: the ground floor's, and each hall's. */
const BANDED = new Set([0, 2, 4]);

export function drawDataCenter(k: HallContext): void {
  const { b, s, plan, cells, byCell, stone, features } = k;
  const foot = keyY(s.cells[0]!);
  const level = (c: MarbleCell): number => keyY(c.cell) - foot;
  const wall = (c: MarbleCell | undefined, d: number): boolean => !!c && c.open[d]! && !c.bank[d] && !c.against[d];
  const slotAt = new Set<number>();
  for (const f of features) if (f.type === 'rack-slot' && f.cell !== undefined && f.dir !== undefined) slotAt.add(f.cell * 4 + f.dir);
  const bay = features.find((f) => f.type === 'server-bay' && f.cell !== undefined && f.dir !== undefined);
  const isSlot = (c: MarbleCell, d: number): boolean => slotAt.has(c.cell * 4 + d);
  const seed = (...p: (number | string)[]): number => rand(s.seed, 'hall', ...p);

  // ── the bands that make three floors of six storeys ──
  b.with({ color: PALETTE.stoneShade, pattern: PATTERN.none, ink: 'floor-band' }, () =>
    k.band((c, d) => wall(c, d) && BANDED.has(level(c)) && !c.topOpen && !(level(c) === 2 && isSlot(c, d)), () => CELL_H - BAND.h, BAND.h, BAND.out),
  );
  // A low parapet round the roof, on the cornice.
  b.with({ color: stone, pattern: PATTERN.none, ink: 'parapet' }, () => k.band((c, d) => wall(c, d) && c.topOpen, () => CELL_H, 0.07, MONUMENTS.marbleCorniceOut, 0.07));

  // ── piers on the cell lines and the corners ──
  b.with({ color: stone, pattern: PATTERN.marble, ink: 'piers' }, () => {
    for (const c of cells) {
      const y0 = level(c) === 0 ? MONUMENTS.marbleBase : 0;
      const y1 = c.topOpen ? CELL_H - MONUMENTS.marbleCornice : CELL_H;
      for (let d = 0 as Dir4; d < 4; d = (d + 1) as Dir4) {
        if (!wall(c, d)) continue;
        const right = turn(d, -1);
        const beside = byCell.get(neighbor(c.cell, right));
        const { proud, half } = PIER;
        b.at(faceFrame(c.cell, d), () => {
          // The wall runs on: one pier astride the line. An outer corner: a post that wraps it. Else it stops flat.
          if (beside && wall(beside, d)) b.box([0.5 - half, y0, 0], [0.5 + half, y1, proud], { skip: ['n', 'top', 'bottom'] });
          else if (!beside && wall(c, right)) b.box([0.5 - half, y0, -half], [0.5 + proud, y1, proud], { skip: ['top', 'bottom'] });
          else if (!beside) b.box([0.5 - half, y0, 0], [0.5, y1, proud], { skip: ['n', 'top', 'bottom'] });
          // The far end, where the wall stops against something (an outer corner is the next side's).
          const left = turn(d, 1);
          const before = byCell.get(neighbor(c.cell, left));
          if (!before && !wall(c, left)) b.box([-0.5, y0, 0], [-0.5 + half, y1, proud], { skip: ['n', 'top', 'bottom'] });
        });
      }
    }
  });

  // ── the walls: louvres, the rack slots, the door ──
  const clear = PIER.half + 0.05;
  for (const c of cells) {
    const lv = level(c);
    for (let d = 0 as Dir4; d < 4; d = (d + 1) as Dir4) {
      if (!wall(c, d)) continue;
      const id = `${c.cell}:${d}`;
      const at = faceFrame(c.cell, d);
      const isBay = bay !== undefined && bay.cell === c.cell && bay.dir === d;
      const overBay = bay !== undefined && bay.dir === d && lv === 1 && bay.cell === ((c.cell - (1 << 12)) as CellKey);
      b.at(at, () => {
        if (isSlot(c, d)) {
          // The slot runs through storeys three to five as one opening.
          rackSlot(b, `slot${id}`, lv === 2 ? 0.1 : 0, lv === 2 ? CELL_H - 0.1 : lv === 4 ? CELL_H - BAND.h - 0.06 : CELL_H, lv === 2, lv === 4, (i) => seed('lamp', c.cell, d, i));
        } else if (lv === 2 || lv === 4) {
          louvre(b, `louvre${id}`, -0.5 + clear, 0.5 - clear, 0.33, 0.33 + 0.3);
        } else if (lv === 5) {
          louvre(b, `louvre${id}`, -0.5 + clear, 0.5 - clear, 0.12, 0.12 + 0.42);
        } else if (isBay) {
          serviceDoor(b, !k.moving, (i) => seed('bay', i));
        } else if (overBay) {
          cloudSign(b, 0.16);
        } else if (lv === 0 && seed('intake', c.cell, d) < 0.5) {
          louvre(b, `intake${id}`, -0.24, 0.24, MONUMENTS.marbleBase + 0.08, MONUMENTS.marbleBase + 0.08 + 0.2);
        }
      });
    }
  }
  // The cables: up the pier beside the door's column, from over the door to the roof.
  if (bay) {
    const d = bay.dir as Dir4;
    const c0 = byCell.get(bay.cell!);
    const side = c0 && wall(byCell.get(neighbor(bay.cell!, turn(d, -1))), d) ? 1 : c0 && wall(byCell.get(neighbor(bay.cell!, turn(d, 1))), d) ? -1 : 0;
    if (side !== 0) {
      b.at(faceFrame(bay.cell!, d), () => cableTray(b, 'cables', side * 0.5, CELL_H, 6 * CELL_H - MONUMENTS.marbleCornice));
    }
  }

  // ── the roof ──
  const deck = (keyY(s.cells[s.cells.length - 1]!) + 1) * CELL_H;
  for (const u of roofOf(s, plan)) {
    const at = compose(translation(keyX(u.cell) + 0.5, deck, keyZ(u.cell) + 0.5), rotationY(u.axis === 0 ? 0 : -Math.PI / 2));
    const id = `roof${u.cell}`;
    b.at(at, () => {
      if (u.kind === 'fan' || u.kind === 'cooler') cooler(b, id, u.kind === 'fan', !k.moving);
      else if (u.kind === 'pipes') pipeRun(b, id, u.before ? -0.5 : -0.3, u.after ? 0.5 : 0.3);
      else if (u.kind === 'stack') {
        const f = features.find((x) => x.type === 'exhaust-stack' && x.cell === u.cell);
        const frames = exhaustStack(b, id);
        if (f) ownSockets(plan, k.anchors, f.id, at, frames);
        if (u.after) pipeRun(b, `${id}-pipes`, 0.2, 0.5);
      } else {
        if (u.before) pipeRun(b, `${id}-pipes`, -0.5, -0.12);
        b.at(translation(0.2, 0, 0), () => mast(b, id));
      }
    });
  }
}
