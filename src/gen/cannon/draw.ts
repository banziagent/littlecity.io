// The Cannon (design 7; pieces owner): a small bronze gun on a red wooden field carriage, two
// iron-shod wheels, its trail on the ground behind, and a little pyramid of balls beside it. Not a
// generator file: cannon.gen.ts places it and turns it to its aim.
//
// Built in its own frame, standing on the origin (the centre of the cell's floor): +Z is where the
// muzzle points, +X the gun's left-to-right seen from behind. Everything stays inside the cell at
// every one of the sixteen aims (|x|, |z| < 0.45 before turning).
//
// Designed for the playing zoom (a cell is about 55 pixels): what reads is the long gold barrel with
// its dark mouth, raised a little; the two big wheels either side; and the black balls. The barrel's
// rings are lathe creases, so they draw as bands of ink without groups of their own.

import { compose, rotationX, rotationY, rotationZ, scaling, translation, type Mat4 } from '@/core/mat4';
import { PATTERN, type ColorInput, type MeshBuilder } from '@/gen/mesh';
import { smoothBall } from '@/gen/soft';
import { CANNON } from '@/style/cannon';
import { PALETTE } from '@/style/palette';

export interface CannonLook {
  seed: number;
  /** Palette index: which paint the carriage wears (0, the default, is red). */
  color?: number;
  /** 0–1: a little give in the lean of the whole gun and the balls' pile, from the seed. */
  wobble?: number;
  /** Leave out the pile of balls (a gun with no room beside it). */
  noBalls?: boolean;
  /** Leave out the barrel (the cannon job draws it apart, so it can be raised: drawBarrel). */
  noBarrel?: boolean;
}

/**
 * The barrel alone, in its own frame: the trunnions' axis through the origin, the muzzle toward +Z,
 * at the gun's real size (drawCannon's scale is outside it). Its ink groups are the gun's own.
 */
export function drawBarrel(b: MeshBuilder): void {
  const L = CANNON.barrel, R = CANNON.bore;
  const { behind } = barrelSpan();
  b.with({ color: CANNON.bronze, pattern: PATTERN.metal, ink: 'barrel' }, () => {
    // The lathe's +Y laid along +Z, starting behind the trunnions.
    b.at(compose(translation(0, 0, -behind), rotationX(Math.PI / 2)), () => b.lathe(barrelProfile(), { segments: 12 }));
    // The trunnions: stubs either side resting in the cheeks.
    b.at(compose(translation(-0.1, 0, 0), rotationZ(-Math.PI / 2)), () => b.lathe([[0.026, 0], [0.026, 0.2]], { segments: 6, capBottom: true, capTop: true }));
  });
  // The mouth: a dark disc just inside the muzzle's face, so the bore reads from the front.
  b.with({ color: PALETTE.ink, pattern: PATTERN.none, ink: 'mouth' }, () => {
    b.at(compose(translation(0, 0, L - behind), rotationX(Math.PI / 2)), () => b.lathe([[R * 0.55, 0], [0, 0]], { segments: 10 }));
  });
}

/** Where the barrel's pivot is in the gun's frame (before drawCannon's scale), and that frame laid at an elevation. */
export function trunnionAt(): [number, number, number] {
  return [0, CANNON.trunnionY, TRUNNION_Z];
}

/** The carriage's paint, by palette index: red first, as gun carriages were. */
export function carriageColor(index = 0): ColorInput {
  const paints: ColorInput[] = [PALETTE.redDark, PALETTE.trunk, PALETTE.glass, PALETTE.leafDark, PALETTE.wood, PALETTE.metal, PALETTE.red, PALETTE.trunk];
  return paints[((index % paints.length) + paints.length) % paints.length]!;
}

/**
 * Where the barrel's pivot is and how it lies: the frame in which the barrel runs along +Z from its
 * breech (z = −behind) to its muzzle (z = ahead). The muzzle socket and the firing system use it.
 */
export function barrelFrame(elevation = CANNON.elevation): Mat4 {
  return compose(translation(0, CANNON.trunnionY, TRUNNION_Z), rotationX(-elevation));
}
/** Where the trunnions sit along the carriage (a little behind the cell's middle, so the muzzle stays in the cell). */
const TRUNNION_Z = -0.03;

/**
 * The muzzle's frame in the cannon's own frame (after drawCannon's scale): at the mouth, +Z out of
 * the bore, unscaled (so smoke spawned there is its own size).
 */
export function muzzleFrame(elevation = CANNON.elevation): Mat4 {
  const k = CANNON.scale, ahead = barrelSpan().ahead;
  const y = CANNON.trunnionY + Math.sin(elevation) * ahead, z = TRUNNION_Z + Math.cos(elevation) * ahead;
  return compose(translation(0, y * k, z * k), rotationX(-elevation));
}
/** How far the barrel runs behind and ahead of its trunnions. */
export function barrelSpan(): { behind: number; ahead: number } {
  const L = CANNON.barrel;
  return { behind: L * 0.4, ahead: L * 0.6 };
}

/** The barrel along +Y (lathe axis), breech knob at y = 0, muzzle at y = L. */
function barrelProfile(): [number, number][] {
  const L = CANNON.barrel, R = CANNON.bore;
  return [
    [0, 0],
    [R * 0.42, 0.012],
    [R * 0.38, 0.035], // the knob's neck
    [R * 0.3, 0.05],
    [R * 0.95, 0.07], // the breech's round end
    [R * 1.08, 0.1],
    [R * 1.08, 0.13], // the base ring
    [R, 0.14],
    [R * 0.96, L * 0.4],
    [R * 1.04, L * 0.4 + 0.012], // the reinforce ring by the trunnions
    [R * 1.04, L * 0.4 + 0.03],
    [R * 0.86, L * 0.4 + 0.042],
    [R * 0.72, L - 0.08], // the chase tapering to the muzzle
    [R * 0.8, L - 0.06],
    [R * 0.98, L - 0.03], // the muzzle's swell
    [R * 0.98, L],
    [R * 0.55, L], // the muzzle's face, round the mouth
  ];
}

export function drawCannon(b: MeshBuilder, look: CannonLook): void {
  const wr = CANNON.wheel;
  const wood = carriageColor(look.color);
  const lean = ((look.wobble ?? 0.5) - 0.5) * 0.02;
  b.push(scaling(CANNON.scale));
  b.at(rotationZ(lean), () => {
    // ── the carriage: two cheeks, the trail, the axle ──
    // The cheeks: side boards that rise toward the front where they cradle the trunnions.
    const cheek = (x: number, ink: string): void => {
      b.with({ color: wood, pattern: PATTERN.planks, ink }, () => {
        b.box([x - 0.022, 0.12, -0.2], [x + 0.022, 0.2, 0.1], { skip: ['bottom'] });
        b.box([x - 0.022, 0.2, -0.06], [x + 0.022, CANNON.trunnionY - 0.01, 0.1]);
      });
    };
    cheek(-0.085, 'cheek-l');
    cheek(0.085, 'cheek-r');
    // The trail: one beam from between the cheeks down to the ground behind, with a bed under the breech.
    b.with({ color: wood, pattern: PATTERN.planks, ink: 'trail' }, () => {
      b.box([-0.063, 0.12, -0.2], [0.063, 0.16, 0.1], { skip: [] });
      b.at(compose(translation(0, 0.13, -0.2), rotationX(-0.62)), () => b.box([-0.05, -0.03, -0.17], [0.05, 0.03, 0]));
    });
    // The axle: an iron bar through both wheels.
    b.with({ color: PALETTE.metal, pattern: PATTERN.metal, ink: 'axle' }, () => {
      b.at(compose(translation(-0.19, wr, 0.03), rotationZ(-Math.PI / 2)), () => b.lathe([[0.022, 0], [0.022, 0.38]], { segments: 6, capBottom: true, capTop: true }));
    });

    // ── the wheels: wooden discs with an iron tyre and a hub ──
    const wheel = (x: number, side: number, ink: string): void => {
      b.at(compose(translation(x, wr, 0.03), rotationZ((-side * Math.PI) / 2)), () => {
        // Along the wheel's own +Y, outward from the gun.
        b.with({ color: PALETTE.wood, pattern: PATTERN.none, ink }, () => {
          b.lathe([[wr * 0.9, -0.022], [wr * 0.9, 0.022]], { segments: 14, capBottom: true, capTop: true });
        });
        b.with({ color: PALETTE.metal, pattern: PATTERN.metal, ink }, () => {
          b.lathe([[wr, -0.026], [wr, 0.026]], { segments: 14 });
          b.lathe([[wr, 0.026], [wr * 0.9, 0.026]], { segments: 14 });
          b.lathe([[wr * 0.9, -0.026], [wr, -0.026]], { segments: 14 });
        });
        // The spokes, a shade darker than the disc between them: six bars on the outer face.
        b.with({ color: PALETTE.trunk, pattern: PATTERN.none, ink }, () => {
          for (let k = 0; k < 3; k++) {
            b.at(compose(translation(0, 0.023, 0), rotationY((k * Math.PI) / 3)), () => b.box([-wr * 0.86, 0, -0.014], [wr * 0.86, 0.008, 0.014], { skip: ['bottom'] }));
          }
        });
        b.with({ color: PALETTE.metal, pattern: PATTERN.metal, ink: `${ink}-hub` }, () => {
          b.lathe([[0.04, 0.022], [0.036, 0.05], [0, 0.056]], { segments: 8, capBottom: true });
        });
      });
    };
    wheel(-0.155, -1, 'wheel-l');
    wheel(0.155, 1, 'wheel-r');

    // ── the gun ──
    if (!look.noBarrel) b.at(barrelFrame(), () => drawBarrel(b));
  });

  // ── the balls: a little pyramid on the ground by the right wheel, toward the back ──
  if (!look.noBalls) {
    const r = CANNON.ball;
    const bx = 0.26, bz = -0.19;
    b.with({ color: PALETTE.metal, pattern: PATTERN.metal, ink: 'balls' }, () => {
      const at: [number, number, number][] = [
        [bx - r, r, bz - r * 0.6],
        [bx + r, r, bz - r * 0.6],
        [bx, r, bz + r * 1.1],
        [bx, r * 2.5, bz - r * 0.05],
      ];
      for (const [x, y, z] of at) smoothBall(b, x, y, z, r, r, r, 8, 4);
    });
  }
  b.pop();
}
