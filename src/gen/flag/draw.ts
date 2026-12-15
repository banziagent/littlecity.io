// The Flag (design 7; pieces owner): the empire's flagstaff. A stepped stone foot, a tall white pole
// with a gold ball, and a long swallow-tailed banner in the empire's colour flying from its head,
// with a pale band at the hoist; at its foot a bench and the town's notice board (Stage 4). Not a generator file: flag.gen.ts places it.
//
// Built standing on the origin (the centre of the cell's floor); the banner flies toward +X. The
// cloth moves with the wind through its per-vertex sway (0 at the pole, most at the fly), like the
// town's other flags; the generator turns the whole flag so the banner flies downwind.

import { compose, rotationZ, translation, type Vec3 } from '@/core/mat4';
import { PATTERN, type MeshBuilder } from '@/gen/mesh';
import { FLAG } from '@/style/flag';
import { PALETTE, RAMPS } from '@/style/palette';

export interface FlagLook {
  seed: number;
  /** The empire's colour: a palette index of the house walls (RAMPS.wall). */
  color: number;
  /** 0–1 from the seed: the pole's lean and the banner's fold. */
  wobble?: number;
  /** A raiders' nest's banner (./raiders.ts): red with a black band, on a dark staff with an iron head. */
  raiders?: boolean;
}

/** The raiders' colours: a blood red field, a black band, a tarred staff. */
const RAIDERS = { field: '#c2412f', band: '#2b2523', staff: '#4a3a30', head: '#5c5a58' } as const;

/** The banner's field colour for an empire colour. */
export function bannerColor(index: number): string {
  const cloth = FLAG.cloth;
  return cloth[((index % cloth.length) + cloth.length) % cloth.length]!;
}
/** The band at the hoist: white on a strong field, red on a pale one. */
export function bandColor(field: string): string {
  return field === PALETTE.white || field === FLAG.cloth[0] ? PALETTE.red : PALETTE.white;
}

/** The pole's head over the foot, for the flag-top socket. */
export function poleTop(): number {
  return FOOT + FLAG.pole;
}
const FOOT = 0.14;

/**
 * What stands round a home Flag's foot (Stage 4: "a town's founding"): a plank bench on two stone blocks, its
 * back to the pole, and the town's notice board on two posts under a little roof, notices pinned to both faces.
 * In the flag's frame, inside its square whichever way the frame is turned (|x| + |z| under 0.7). The flag
 * going up (src/parts/lights/flag.ts) draws it too, so nothing appears when the banner reaches the top.
 */
export function drawFlagGround(b: MeshBuilder): void {
  // The bench, on the side away from the banner's fly.
  b.at(translation(-0.31, 0, 0.17), () => {
    b.with({ color: PALETTE.stoneShade, pattern: PATTERN.stone, ink: 'bench-feet' }, () => {
      for (const x of [-0.11, 0.11]) b.boxAt([x, 0, 0], [0.05, 0.085, 0.09], { skip: ['bottom'] });
    });
    b.with({ color: PALETTE.wood, pattern: PATTERN.planks, ink: 'bench-seat' }, () => b.box([-0.16, 0.085, -0.055], [0.16, 0.11, 0.055]));
  });
  // The notice board behind the pole, toward the fly: posts, the board, a ridge cap, notices both sides.
  b.at(translation(0.15, 0, -0.3), () => {
    b.with({ color: RAMPS.wood[3]!, pattern: PATTERN.planks, ink: 'board-posts' }, () => {
      for (const x of [-0.13, 0.13]) b.box([x - 0.017, 0, -0.017], [x + 0.017, 0.5, 0.017], { skip: ['bottom'] });
    });
    b.with({ color: PALETTE.wood, pattern: PATTERN.planks, ink: 'board' }, () => b.box([-0.15, 0.25, -0.014], [0.15, 0.45, 0.014]));
    b.with({ color: PALETTE.redDark, pattern: PATTERN.shingles, ink: 'board-cap' }, () => {
      b.quad([-0.18, 0.47, 0.05], [0.18, 0.47, 0.05], [0.18, 0.53, 0], [-0.18, 0.53, 0]);
      b.quad([0.18, 0.47, -0.05], [-0.18, 0.47, -0.05], [-0.18, 0.53, 0], [0.18, 0.53, 0]);
    });
    b.with({ color: PALETTE.white, pattern: PATTERN.none, ink: 'notices' }, () => {
      const sheets: [number, number, number, number][] = [[-0.12, 0.29, -0.03, 0.42], [-0.01, 0.31, 0.07, 0.4], [0.08, 0.28, 0.13, 0.36]];
      for (const [x0, y0, x1, y1] of sheets) {
        b.quad([x0, y0, 0.016], [x1, y0, 0.016], [x1, y1, 0.016], [x0, y1, 0.016]);
        b.quad([-x0, y0, -0.016], [-x1, y0, -0.016], [-x1, y1, -0.016], [-x0, y1, -0.016]);
      }
    });
  });
}

export function drawFlag(b: MeshBuilder, look: FlagLook): void {
  const wob = look.wobble ?? 0.5;
  const field = look.raiders ? RAIDERS.field : bannerColor(look.color);
  const band = look.raiders ? RAIDERS.band : bandColor(field);
  // The foot: two stone steps.
  b.with({ color: PALETTE.stoneShade, pattern: PATTERN.stone, ink: 'foot' }, () => {
    b.boxAt([0, 0, 0], [0.34, 0.07, 0.34], { skip: ['bottom'] });
    b.boxAt([0, 0.07, 0], [0.2, 0.07, 0.2], { skip: ['bottom'] });
  });
  const H = FLAG.pole;
  b.at(compose(translation(0, FOOT, 0), rotationZ((wob - 0.5) * 0.02)), () => {
    // The pole, tapering, with a collar at a third of its height (reads as a mast, not a stick).
    b.with({ color: look.raiders ? RAIDERS.staff : PALETTE.white, pattern: PATTERN.none, ink: 'pole' }, () => {
      b.lathe([[0.042, 0], [0.034, H * 0.33], [0.046, H * 0.33], [0.046, H * 0.35], [0.032, H * 0.35], [0.022, H]], { segments: 8, capTop: true });
    });
    b.with({ color: look.raiders ? RAIDERS.head : PALETTE.yellow, pattern: PATTERN.none, ink: 'ball' }, () => {
      b.lathe([[0, H - 0.005], [0.04, H + 0.02], [0.05, H + 0.055], [0.04, H + 0.09], [0, H + 0.11]], { segments: 8 });
    });
    // The banner, from just under the ball.
    const top = H - 0.06;
    banner(b, top - FLAG.hoist, FLAG.hoist, FLAG.fly, field, band, wob);
  });
  if (look.raiders) watchFire(b, wob);
  else drawFlagGround(b);
}

/**
 * The raiders' watch fire beside their banner: an iron cresset on a tarred post, heaped with coals under a
 * tall flame (the glow pattern: it lights up at dusk and burns through the night, so the nest shows across the
 * dark sea). Opposite the banner's fly, so the cloth never hangs in it.
 */
function watchFire(b: MeshBuilder, wob: number): void {
  // Big enough to read from the sea: a post as tall as a person and a half, a wide basket, a tall flame.
  b.at(translation(-0.26, 0, 0.22), () => {
    b.with({ color: RAIDERS.staff, pattern: PATTERN.none, ink: 'fire-post' }, () => {
      b.lathe([[0.04, 0], [0.03, 0.9], [0, 0.9]], { segments: 6 });
    });
    b.with({ color: RAIDERS.head, pattern: PATTERN.metal, ink: 'cresset' }, () => {
      b.at(translation(0, 0.86, 0), () => b.lathe([[0.03, 0], [0.17, 0.07], [0.2, 0.17], [0.18, 0.17]], { segments: 10 }));
    });
    b.with({ color: PALETTE.red, pattern: PATTERN.glow, ink: 'coals' }, () => {
      b.at(translation(0, 1.02, 0), () => b.lathe([[0.18, 0], [0.09, 0.05], [0, 0.07]], { segments: 10 }));
    });
    b.with({ color: PALETTE.yellow, pattern: PATTERN.glow, ink: 'coals', sway: 0.6 }, () => {
      for (let i = 0; i < 5; i++) {
        const a = (i / 5) * Math.PI * 2 + wob * 3;
        const r = i === 0 ? 0 : 0.085;
        const tall = i === 0 ? 0.5 : 0.26 + ((i * 37 + Math.round(wob * 100)) % 10) * 0.012;
        b.at(translation(Math.cos(a) * r, 1.05, Math.sin(a) * r), () => b.lathe([[i === 0 ? 0.09 : 0.055, 0], [0, tall]], { segments: 6, capBottom: true }));
      }
    });
  });
}

/**
 * A long banner in the XY plane hoisted along x = 0 from y0 to y0 + hoist, flying to +X, with a
 * swallow tail and a band at the hoist. Cut into strips so it ripples; baked into soft folds; the
 * free end droops a little.
 */
function banner(b: MeshBuilder, y0: number, hoist: number, fly: number, field: string, band: string, wob: number): void {
  const strips = 9, rows = 4;
  const tail = FLAG.tail;
  const fold = 0.05 + wob * 0.03;
  const pt = (t: number, v: number, side: number): Vec3 => [
    t * fly,
    y0 + v * hoist - t * t * hoist * 0.16,
    Math.sin(t * Math.PI * 2.6 + wob * 2) * fold * (0.25 + t) + side * 0.005,
  ];
  b.setPattern(PATTERN.cloth).setInk('cloth');
  b.setSway((x) => Math.min(1, Math.max(0, x / fly)) * FLAG.sway);
  for (let i = 0; i < strips; i++) {
    const t0 = i / strips, t1 = (i + 1) / strips;
    for (let r = 0; r < rows; r++) {
      const v0 = r / rows, v1 = (r + 1) / rows;
      // The swallow tail: the middle rows stop short of the end.
      if ((r === 1 || r === 2) && i >= Math.round(strips * (1 - tail))) continue;
      const color = (t0 + t1) / 2 < 0.16 ? band : field;
      b.with({ color }, () => {
        b.quad(pt(t0, v0, 1), pt(t1, v0, 1), pt(t1, v1, 1), pt(t0, v1, 1));
        b.quad(pt(t0, v1, -1), pt(t1, v1, -1), pt(t1, v0, -1), pt(t0, v0, -1));
      });
    }
  }
  b.setSway(0);
}
