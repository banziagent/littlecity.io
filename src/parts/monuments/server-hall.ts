// The pieces of a data center (R-M13), built onto a marble mass like the keep's and the temple's
// (./marble-parts.ts): louvre panels, the rack slot, the service door and its shutter, the sign, and the
// plant on the roof. Wall pieces are drawn in a face frame (origin at the bottom centre of a cell face,
// +Z out of the wall, +X to the viewer's right, +Y up); roof pieces stand on the deck at the middle of
// their cell, their long side along +X.
//
// The look (docs/swarm/ART.md): no glass and no windows. Pale slats over a dark slot say "vent"; pale
// bars with a pilot lamp each say "rack"; everything else is the marble's own.

import { compose, rotationX, rotationY, rotationZ, translation, type Mat4Like } from '@/core/mat4';
import { PATTERN, type MeshBuilder } from '@/gen/mesh';
import { dot } from '@/parts/people/balloon';
import { tube } from '@/parts/ground/kit';
import { COOLER, STACK } from '@/rules/roles/data-center.lib';
import { PALETTE } from '@/style/palette';
import { INTERIOR } from '../openings/door-leaf';
import { ball, TAU } from './kit';

type Vec3 = [number, number, number];

/** The pilot lamps on a rack, by how often each colour comes up: mostly green, some amber, a rare red. */
export const LAMPS: readonly string[] = [PALETTE.leaf, PALETTE.leaf, PALETTE.leaf, PALETTE.yellow, PALETTE.leaf, PALETTE.red];

/**
 * A louvre panel from (x0, y0) to (x1, y1) on the wall: a pale frame round a dark slot, with slats
 * tipped out at the foot as real ones are (so they take the light a tone apart from the wall).
 * One ink group: the slats read by colour, not by a pen line each.
 */
export function louvre(b: MeshBuilder, id: string, x0: number, x1: number, y0: number, y1: number): void {
  const rim = 0.035, proud = 0.045;
  b.with({ color: PALETTE.stoneShade, pattern: PATTERN.none, ink: id }, () => {
    b.box([x0, y0, 0], [x1, y0 + rim, proud], { skip: ['n'] });
    b.box([x0, y1 - rim, 0], [x1, y1, proud], { skip: ['n'] });
    b.box([x0, y0 + rim, 0], [x0 + rim, y1 - rim, proud], { skip: ['n', 'top', 'bottom'] });
    b.box([x1 - rim, y0 + rim, 0], [x1, y1 - rim, proud], { skip: ['n', 'top', 'bottom'] });
    const ix0 = x0 + rim, ix1 = x1 - rim, iy0 = y0 + rim, iy1 = y1 - rim;
    b.setColor(PALETTE.metal);
    b.quad([ix0, iy0, 0.008], [ix1, iy0, 0.008], [ix1, iy1, 0.008], [ix0, iy1, 0.008]);
    // Slats, evenly from foot to head.
    const n = Math.max(2, Math.round((iy1 - iy0) / 0.078));
    const pitch = (iy1 - iy0) / n, h = pitch * 0.62;
    b.setColor(PALETTE.stoneShade);
    for (let i = 0; i < n; i++) {
      const yb = iy0 + i * pitch + pitch * 0.1, yt = yb + h;
      b.quad([ix0, yb, 0.04], [ix1, yb, 0.04], [ix1, yt, 0.014], [ix0, yt, 0.014]);
    }
  });
}

/**
 * A stretch of the rack slot, `h` high from y0: a stone surround (its head and foot only where the slot
 * ends) round a dark aisle with two cabinets of pale units, a pilot lamp on each. `seed` picks the lamps.
 */
export function rackSlot(b: MeshBuilder, id: string, y0: number, h: number, foot: boolean, head: boolean, seed: (i: number) => number): void {
  const half = 0.27, rim = 0.04, proud = 0.05;
  b.with({ color: PALETTE.stoneShade, pattern: PATTERN.none, ink: `${id}-frame` }, () => {
    for (const sx of [-1, 1]) {
      const xa = sx < 0 ? -half : half - rim, xb = sx < 0 ? -half + rim : half;
      b.box([xa, y0, 0], [xb, y0 + h, proud], { skip: ['n', ...(foot ? [] : ['bottom' as const]), ...(head ? [] : ['top' as const])] });
    }
    if (foot) b.box([-half + rim, y0, 0], [half - rim, y0 + rim, proud], { skip: ['n', 'e', 'w'] });
    if (head) b.box([-half + rim, y0 + h - rim, 0], [half - rim, y0 + h, proud], { skip: ['n', 'e', 'w'] });
  });
  const iy0 = y0 + (foot ? rim : 0), iy1 = y0 + h - (head ? rim : 0);
  b.with({ color: INTERIOR, pattern: PATTERN.none, ink: `${id}-racks` }, () => {
    b.quad([-half + rim, iy0, 0.008], [half - rim, iy0, 0.008], [half - rim, iy1, 0.008], [-half + rim, iy1, 0.008]);
    // Two cabinets side by side; units stacked from the floor of each storey.
    const pitch = 0.1, unit = 0.066, w = 0.19;
    const n = Math.floor((iy1 - iy0 - 0.02) / pitch);
    const lift = (iy1 - iy0 - n * pitch) / 2 + (pitch - unit) / 2;
    for (let i = 0; i < n; i++) {
      const y = iy0 + lift + i * pitch;
      for (const sx of [-1, 1]) {
        const cx = sx * 0.108;
        b.setColor(PALETTE.white).setPattern(PATTERN.none);
        b.quad([cx - w / 2, y, 0.014], [cx + w / 2, y, 0.014], [cx + w / 2, y + unit, 0.014], [cx - w / 2, y + unit, 0.014]);
        const r = seed(i * 2 + (sx > 0 ? 1 : 0));
        b.setColor(LAMPS[Math.floor(r * LAMPS.length)]!).setPattern(PATTERN.glow);
        const lx = cx + sx * -0.055, s = 0.017;
        b.quad([lx - s, y + unit / 2 - s, 0.018], [lx + s, y + unit / 2 - s, 0.018], [lx + s, y + unit / 2 + s, 0.018], [lx - s, y + unit / 2 + s, 0.018]);
      }
    }
  });
}

/** The service door's opening: how wide, where its sill and head are, and how far out the shutter hangs. */
export const BAY = { half: 0.34, sill: 0.05, head: 0.6, shutterZ: 0.03, step: 0.18 } as const;

/**
 * The service door (the bay's cell, ground storey): a stone surround on a loading step with a yellow
 * nosing, the dark hall behind it (two racks, lamps lit), a red lamp at its head. With `shutter` the
 * shutter is drawn shut in it; otherwise life's own (the 'data-center' actor) hangs there and rolls up.
 */
export function serviceDoor(b: MeshBuilder, shutter: boolean, seed: (i: number) => number): void {
  const { half, sill, head } = BAY;
  const rim = 0.07, proud = 0.06;
  b.with({ color: PALETTE.stoneShade, pattern: PATTERN.none, ink: 'bay-frame' }, () => {
    b.box([-half - rim, 0, 0], [-half, head + rim, proud], { skip: ['n', 'bottom'] });
    b.box([half, 0, 0], [half + rim, head + rim, proud], { skip: ['n', 'bottom'] });
    b.box([-half, head, 0], [half, head + rim, proud], { skip: ['n', 'e', 'w'] });
  });
  b.with({ color: PALETTE.stoneShade, pattern: PATTERN.none, ink: 'bay-step' }, () => {
    b.box([-half - rim - 0.03, 0, 0], [half + rim + 0.03, sill, BAY.step - 0.035], { skip: ['n', 'bottom'] });
    // The nosing, in warning yellow.
    b.setColor(PALETTE.yellow);
    b.box([-half - rim - 0.03, 0, BAY.step - 0.035], [half + rim + 0.03, sill, BAY.step], { skip: ['n', 'bottom'] });
  });
  // Inside: the aisle and two racks, seen when the shutter is up.
  b.with({ color: INTERIOR, pattern: PATTERN.none, ink: 'bay-hall' }, () => {
    b.quad([-half, sill, 0.008], [half, sill, 0.008], [half, head, 0.008], [-half, head, 0.008]);
    const pitch = 0.094, unit = 0.06, w = 0.2;
    for (let i = 0; i < 5; i++) {
      const y = sill + 0.04 + i * pitch;
      for (const sx of [-1, 1]) {
        const cx = sx * 0.2;
        b.setColor(PALETTE.white).setPattern(PATTERN.none);
        b.quad([cx - w / 2, y, 0.012], [cx + w / 2, y, 0.012], [cx + w / 2, y + unit, 0.012], [cx - w / 2, y + unit, 0.012]);
        b.setColor(LAMPS[Math.floor(seed(i * 2 + (sx > 0 ? 1 : 0)) * LAMPS.length)]!).setPattern(PATTERN.glow);
        const lx = cx - sx * 0.06, s = 0.016;
        b.quad([lx - s, y + unit / 2 - s, 0.016], [lx + s, y + unit / 2 - s, 0.016], [lx + s, y + unit / 2 + s, 0.016], [lx - s, y + unit / 2 + s, 0.016]);
      }
    }
  });
  if (shutter) b.at(translation(0, head, BAY.shutterZ), () => shutterLeaf(b));
  // The warning lamp over the door: a red dome on a little bracket.
  b.with({ color: PALETTE.metal, pattern: PATTERN.none, ink: 'bay-lamp' }, () => {
    b.box([half - 0.04, head + rim, 0], [half + 0.05, head + rim + 0.03, 0.07], { skip: ['n', 'bottom'] });
    b.setColor(PALETTE.red);
    ball(b, half + 0.005, head + rim + 0.05, 0.04, 0.036, 0.04, 8);
  });
}

/** Where the warning lamp's dome is, in the bay's frame (life lights it). */
export const BAY_LAMP: readonly [number, number, number] = [BAY.half + 0.005, BAY.head + 0.07 + 0.05, 0.04];

/**
 * The roll-up shutter, hanging from its head (the origin is the middle of its top edge; it reaches down
 * −Y to the sill): galvanised laths, a dark bottom rail with a handle. Life scales it in Y to roll it up.
 */
export function shutterLeaf(b: MeshBuilder): void {
  const { half } = BAY;
  const h = BAY.head - BAY.sill;
  b.with({ color: PALETTE.stoneShade, pattern: PATTERN.metal, ink: 'shutter' }, () => {
    b.box([-half, -h, 0], [half, 0, 0.018], { skip: ['n'] });
    // Laths: thin darker lines, flat on the face.
    b.setColor(PALETTE.metal).setPattern(PATTERN.none);
    const n = 6;
    for (let i = 1; i < n; i++) {
      const y = -h + 0.06 + ((h - 0.06) * i) / n;
      b.quad([-half, y - 0.007, 0.0215], [half, y - 0.007, 0.0215], [half, y + 0.007, 0.0215], [-half, y + 0.007, 0.0215]);
    }
    b.box([-half, -h, 0.018], [half, -h + 0.05, 0.034], { skip: ['n'] });
    b.setColor(PALETTE.yellow);
    b.box([-0.07, -h + 0.014, 0.034], [0.07, -h + 0.036, 0.046], { skip: ['n'] });
  });
}

/** The sign over the door: a blue enamel board that lights at night, a white cloud on it. `w` wide, its foot at y0. */
export function cloudSign(b: MeshBuilder, y0: number): void {
  const w = 0.62, h = 0.36, proud = 0.045;
  b.with({ color: PALETTE.white, pattern: PATTERN.none, ink: 'sign' }, () => {
    b.box([-w / 2, y0, 0], [w / 2, y0 + h, proud], { skip: ['n'] });
    b.setColor(PALETTE.glass).setPattern(PATTERN.glow);
    const m = 0.03, z = proud + 0.003;
    b.quad([-w / 2 + m, y0 + m, z], [w / 2 - m, y0 + m, z], [w / 2 - m, y0 + h - m, z], [-w / 2 + m, y0 + h - m, z]);
    b.setColor(PALETTE.white);
    cloudShape(b, 0, y0 + h / 2 - 0.02, 0.36, z + 0.003);
  });
}

/** A flat cloud about `w` wide, its flat foot's middle near (x, y), at depth z facing +Z: three puffs on a base. */
export function cloudShape(b: MeshBuilder, x: number, y: number, w: number, z: number): void {
  const u = w / 0.36;
  const foot = y - 0.055 * u;
  b.quad([x - 0.13 * u, foot, z], [x + 0.13 * u, foot, z], [x + 0.13 * u, foot + 0.06 * u, z], [x - 0.13 * u, foot + 0.06 * u, z]);
  dot(b, x - 0.115 * u, foot + 0.05 * u, 0.05 * u, z, 12);
  dot(b, x + 0.125 * u, foot + 0.045 * u, 0.045 * u, z, 12);
  dot(b, x - 0.02 * u, foot + 0.1 * u, 0.078 * u, z, 14);
  dot(b, x + 0.07 * u, foot + 0.075 * u, 0.055 * u, z, 12);
}

/** A bundle of cables up the wall in a tray, from y0 to y1, centred on x: two rails, rungs, three cables. */
export function cableTray(b: MeshBuilder, id: string, x: number, y0: number, y1: number): void {
  const half = 0.085;
  b.with({ color: PALETTE.metal, pattern: PATTERN.none, ink: id }, () => {
    for (const sx of [-1, 1]) b.box([x + sx * half - 0.012, y0, 0], [x + sx * half + 0.012, y1, 0.05], { skip: ['n', 'bottom'] });
    b.quad([x - half, y0, 0.006], [x + half, y0, 0.006], [x + half, y1, 0.006], [x - half, y1, 0.006]);
    [PALETTE.red, PALETTE.yellow, PALETTE.glass].forEach((c, i) => {
      const cx = x + (i - 1) * 0.048;
      b.setColor(c);
      b.box([cx - 0.016, y0, 0.006], [cx + 0.016, y1, 0.034], { skip: ['n', 'bottom'] });
    });
  });
}

function disc(r: number, y: number, n = 16): Vec3[] {
  const pts: Vec3[] = [];
  for (let i = 0; i < n; i++) pts.push([r * Math.cos((i / n) * TAU), y, -r * Math.sin((i / n) * TAU)]);
  return pts;
}

/**
 * A cooler on the roof: a galvanised casing with a vent strip on each side. `fan`: a shroud on top with
 * the dark well a fan turns in (life's rotor, or a still one with `still`); otherwise a shut lid.
 */
export function cooler(b: MeshBuilder, id: string, fan: boolean, still: boolean): void {
  const s = COOLER.size / 2, h = COOLER.height;
  b.with({ color: PALETTE.stoneShade, pattern: PATTERN.metal, ink: id }, () => {
    b.box([-s, 0, -s], [s, h, s], { skip: ['bottom'] });
    // Vent strips: three dark bars on each side, flat.
    b.setColor(PALETTE.metal).setPattern(PATTERN.none);
    for (let k = 0; k < 4; k++) {
      b.at(compose(rotationY((k * Math.PI) / 2), translation(0, 0, s + 0.003)), () => {
        for (const y of [0.065, 0.115, 0.165]) b.quad([-0.26, y, 0], [0.26, y, 0], [0.26, y + 0.026, 0], [-0.26, y + 0.026, 0]);
      });
    }
    if (!fan) {
      b.setColor(PALETTE.stoneShade).setPattern(PATTERN.metal);
      b.box([-0.3, h, -0.3], [0.3, h + 0.045, 0.3], { skip: ['bottom'] });
      return;
    }
    const r = COOLER.fanR + 0.03;
    b.setColor(PALETTE.stoneShade).setPattern(PATTERN.metal);
    b.lathe([[r + 0.035, h], [r + 0.035, h + 0.085], [r, h + 0.085], [r, h + 0.012]], { segments: 18 });
    b.setColor(PALETTE.metal).setPattern(PATTERN.none);
    b.polygon(disc(r, h + 0.012, 18));
  });
  if (fan && still) b.at(translation(0, COOLER.fanY, 0), () => fanRotor(b, id));
}

/** A cooler's fan: four swept pale blades and a hub, flat in XZ about the origin (life turns it about Y). */
export function fanRotor(b: MeshBuilder, id: string): void {
  const R = COOLER.fanR;
  b.with({ color: PALETTE.white, pattern: PATTERN.none, ink: `${id}-fan` }, () => {
    // Four, so a quarter turn brings it back on itself: turned a third of that each drawing, it plainly goes round.
    for (let k = 0; k < 4; k++) {
      const a = (k / 4) * TAU;
      const p = (r: number, da: number, y: number): Vec3 => [r * Math.cos(a + da), y, -r * Math.sin(a + da)];
      // A blade: narrow at the hub, broader and swept back at the tip, its leading edge a little higher (it has pitch).
      b.polygon([p(0.05, -0.3, 0.012), p(R * 0.6, -0.42, 0.008), p(R, -0.62, 0.004), p(R, 0.0, 0.024), p(R * 0.6, 0.14, 0.022), p(0.05, 0.36, 0.02)]);
    }
    b.setColor(PALETTE.metal);
    b.lathe([[0.062, 0], [0.062, 0.03], [0.03, 0.045], [0, 0.047]], { segments: 10 });
  });
}

/**
 * A run of the chilled-water pipes across a roof cell, along X: the supply and the return on saddles,
 * a blue and a red collar to say which. `from` and `to` are where it ends (−0.5 and 0.5 run on into the
 * next cell; anything short of that turns down into the deck).
 */
export function pipeRun(b: MeshBuilder, id: string, from: number, to: number): void {
  const y = 0.12, r = 0.05;
  b.with({ color: PALETTE.stoneShade, pattern: PATTERN.none, ink: id }, () => {
    for (const z of [-0.13, 0.13]) {
      const pts: Vec3[] = [];
      if (from > -0.5) pts.push([from, 0, z]);
      pts.push([from, y, z], [to, y, z]);
      if (to < 0.5) pts.push([to, 0, z]);
      b.setColor(PALETTE.stoneShade);
      tube(b, pts, r, { seg: 8 });
      const mid = (from + to) / 2;
      b.setColor(z < 0 ? PALETTE.glass : PALETTE.redDark);
      tube(b, [[mid - 0.05, y, z], [mid + 0.05, y, z]], r + 0.014, { seg: 8, capStart: true, capEnd: true });
    }
    b.setColor(PALETTE.metal);
    const mid = (from + to) / 2;
    b.box([mid + 0.12, 0, -0.22], [mid + 0.18, y - 0.03, 0.22], { skip: ['bottom'] });
  });
}

/** The exhaust stack: a fat galvanised flue with a collar at its mouth. Returns the 'chimney-top' frame. */
export function exhaustStack(b: MeshBuilder, id: string): Record<string, Mat4Like> {
  const r = STACK.radius, h = STACK.height;
  b.with({ color: PALETTE.stoneShade, pattern: PATTERN.metal, ink: id }, () => {
    b.lathe([[r + 0.05, 0], [r + 0.05, 0.05], [r, 0.075], [r, h - 0.09], [r + 0.03, h - 0.07], [r + 0.03, h], [r - 0.035, h], [r - 0.035, h - 0.12]], { segments: 14 });
    b.setColor(PALETTE.metal).setPattern(PATTERN.none);
    b.polygon(disc(r - 0.035, h - 0.12, 14));
  });
  return { 'chimney-top': translation(0, h, 0) };
}

/** The mast: a thin pole with a dish turned to the sky and a red lamp at its tip. */
export function mast(b: MeshBuilder, id: string): void {
  b.with({ color: PALETTE.metal, pattern: PATTERN.metal, ink: id }, () => {
    b.lathe([[0.07, 0], [0.07, 0.03], [0.022, 0.05], [0.018, 0.78]], { segments: 8 });
    b.setColor(PALETTE.white).setPattern(PATTERN.none);
    b.at(compose(translation(0.03, 0.47, 0.03), rotationZ(-0.5), rotationX(0.6)), () => {
      b.lathe([[0, 0], [0.09, 0.015], [0.15, 0.06], [0.155, 0.075], [0.09, 0.03], [0, 0.015]], { segments: 12 });
    });
    b.setColor(PALETTE.red).setPattern(PATTERN.glow);
    ball(b, 0, 0.8, 0, 0.03, 0.03, 6);
  });
}
