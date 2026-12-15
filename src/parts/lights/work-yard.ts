// The working yards of Empire (Stage 4, chapter 5 "The town works"; pieces owner), meshes only: the props'
// part (./work-yard.part.ts) draws the fixed things, src/life/lights/pieces the moving ones.
//
//   saw shed     a saw-pit in the yard: a plank-lined pit two squares long, a log across it on two high
//                trestles (the top-sawyer stands on it, the pit-man under it), and over the far square an open
//                timber shed on six posts, a shingled roof, the spare saw hung on a post, sawdust round the
//                pit, an axe in a stump by the shed
//   cut face     the rock cut back in three squared benches, a half-cut block on the lowest, wedge marks, chips
//                at its foot; shear-legs over it with a block and tackle and a stone hanging
//   stone cart   a short wooden rail run toward the face on its sleepers, a stone sledge on it with a squared
//                block, chips and dust
//   planks       the sawn planks racked under the shed: n layers of two (0–6), on two bearers
//   logs         the logs carried in from the wood, waiting under the shed for the saw (0–2)
//   stones       the squared blocks stacked by size beside the rail: n (0–6), the big ones under
//   pit saw      the long two-man saw: a blade with the top-sawyer's tiller and the pit-man's box handle,
//                standing on its lower end (+Y up the blade, the teeth toward +Z)
//   pick         a quarryman's pick in the right fist (arm frame, as the people's tools: the hand at the
//                end of the arm, down −Y; the head forward, +Z)
//
// Frames: the yard's props as the rule places them (on the floor, +Z along the yard or toward the rock);
// the rest standing at the origin. Sizes keep to the town's: the shed's ridge under a cottage's, a person
// 0.46 tall. Built once and cached where they do not vary.

import { CELL_H } from '@/core/grid';
import { compose, rotationX, rotationY, rotationZ, translation, type Vec3 } from '@/core/mat4';
import { MeshBuilder, PATTERN, type MeshData } from '@/gen/mesh';
import { stick } from '@/parts/actors/boats/hull';
import { PALETTE, RAMPS } from '@/style/palette';
import { cached } from './art';

/** The yards' own colours (read inside builders). */
export const YARD = {
  /** Sawn wood, fresh: the planks and the log's cut ends. */
  sawn: '#ecc994',
  sawnDark: '#d6ac72',
  /** Sawdust and stone dust on the ground. */
  dust: '#efdcb4',
  /** The pit's dark floor. */
  pit: '#7a5f46',
  /** Posts, trestles, rails: weathered timber. */
  timber: '#a47852',
  /** The shed's shingles. */
  shingle: '#b0805a',
  /** Freshly cut stone: a step paler than the cliff's rock (#c8b59c). */
  cut: '#e6d9c0',
  cutShade: '#d6c6a8',
  /** Iron: the saw, the pick's head, wedges. */
  iron: '#6f707b',
} as const;

/** The saw-pit's heights: the log's centre and radius (the top-sawyer stands on its top), the shed's eave and ridge. */
export const SAW = { logY: 0.6, logR: 0.075, eave: 0.74, ridge: 1.14, trestle: 0.525 } as const;
/** Where along the yard (z) the log lies, and the stretch of it sawn in one cut (the sawyers move along it). */
export const LOG = { z0: -0.32, z1: 1.08, cut0: -0.18, cut1: 0.5 } as const;
/** The plank rack under the shed: x, and z from–to. */
export const RACK = { x: 0.25, z0: 0.72, z1: 1.36 } as const;
/** The stone stack on the rail's square: its middle (x, z). */
export const STACK = { x: -0.3, z: 0.02 } as const;
/** Where the logs carried in wait under the shed, opposite the plank rack: x, and z from–to. */
export const LOGS = { x: -0.27, z0: 0.6, z1: 0.98 } as const;

/** A low soft heap (sawdust) of radius r and height h sitting at (x, y, z). */
function heap(b: MeshBuilder, x: number, y: number, z: number, r: number, h: number): void {
  b.at(translation(x, y, z), () => b.lathe([[r, 0], [r * 0.8, h * 0.6], [r * 0.4, h], [0, h * 1.05]], { segments: 8 }));
}

/** A flat patch of dust on the ground: an irregular soft polygon just over the floor. */
function dustPatch(b: MeshBuilder, x: number, z: number, rx: number, rz: number, seed: number): void {
  const pts: Vec3[] = [];
  const n = 9;
  for (let i = 0; i < n; i++) {
    const a = -(i / n) * Math.PI * 2;
    const k = 0.78 + 0.22 * Math.abs(Math.sin(seed * 12.9898 + i * 4.1414));
    pts.push([x + Math.cos(a) * rx * k, 0.008, z + Math.sin(a) * rz * k]);
  }
  b.polygon(pts);
}

/** A log lying along z from z0 to z1 at height y (its axis), radius r, bark round and sawn ends. */
export function drawLog(b: MeshBuilder, x: number, y: number, z0: number, z1: number, r: number): void {
  b.with({ color: PALETTE.trunk, pattern: PATTERN.bark, ink: 'log' }, () =>
    b.at(compose(translation(x, y, z0), rotationX(Math.PI / 2)), () => b.lathe([[r, 0], [r * 0.97, z1 - z0]], { segments: 9 })),
  );
  b.with({ color: YARD.sawn, pattern: PATTERN.none, ink: 'log-ends' }, () => {
    b.at(compose(translation(x, y, z0 - 0.004), rotationX(-Math.PI / 2)), () => b.lathe([[0, 0], [r, 0], [r, 0.004]], { segments: 9 }));
    b.at(compose(translation(x, y, z1 + 0.004), rotationX(Math.PI / 2)), () => b.lathe([[0, 0], [r * 0.97, 0], [r * 0.97, 0.004]], { segments: 9 }));
  });
}

/** One trestle across the pit at z: two splayed legs each side, a cap beam the log rests on. */
function trestle(b: MeshBuilder, z: number, top: number): void {
  for (const s of [-1, 1]) {
    stick(b, [s * 0.2, 0.017, z - 0.06], [s * 0.07, top, z], 0.034);
    stick(b, [s * 0.2, 0.017, z + 0.06], [s * 0.07, top, z], 0.034);
  }
  b.box([-0.12, top - 0.04, z - 0.035], [0.12, top, z + 0.035]);
}

/** The saw shed: pit, trestles, log, the open shed over the far square, the spare saw, sawdust, the axe and stump. */
export function drawSawShed(b: MeshBuilder, seed: number): void {
  // The pit: a dark floor between plank kerbs, the length of the log.
  b.with({ color: YARD.pit, pattern: PATTERN.dirt, ink: 'pit' }, () => b.quad([-0.12, 0.006, 1.02], [0.12, 0.006, 1.02], [0.12, 0.006, -0.22], [-0.12, 0.006, -0.22]));
  b.with({ color: YARD.timber, pattern: PATTERN.planks, ink: 'kerb' }, () => {
    for (const s of [-1, 1]) b.box([s * 0.12 - 0.025, 0, -0.24], [s * 0.12 + 0.025, 0.035, 1.04], { skip: ['bottom'] });
    for (const z of [-0.245, 1.045]) b.box([-0.145, 0, z - 0.02], [0.145, 0.035, z + 0.02], { skip: ['bottom'] });
  });
  // Sawdust heaped beside the pit where the cut falls, and drifted on the yard.
  b.with({ color: YARD.dust, pattern: PATTERN.sand, ink: 'sawdust' }, () => {
    dustPatch(b, 0.21, 0.12, 0.1, 0.26, seed);
    dustPatch(b, -0.22, 0.3, 0.08, 0.2, seed + 1);
    heap(b, 0.2, 0.005, 0.02, 0.06, 0.03);
  });
  // Two high trestles and the log across them.
  b.with({ color: YARD.timber, pattern: PATTERN.planks, ink: 'trestles' }, () => {
    trestle(b, -0.14, SAW.trestle);
    trestle(b, 0.92, SAW.trestle);
  });
  drawLog(b, 0, SAW.logY, LOG.z0, LOG.z1, SAW.logR);
  // The kerf down the sawn stretch: a dark line on the log's top where the saw has been.
  b.with({ color: PALETTE.ink, pattern: PATTERN.none, ink: 'kerf' }, () => b.box([-0.004, SAW.logY + SAW.logR - 0.01, LOG.z0 + 0.02], [0.004, SAW.logY + SAW.logR + 0.002, LOG.cut0 + 0.02]));

  // The open shed over the far square: six posts, plates, tie beams and a shingled roof, gable ends open.
  const E = SAW.eave, R = SAW.ridge, hw = 0.36, z0 = 0.56, z1 = 1.42;
  b.with({ color: YARD.timber, pattern: PATTERN.planks, ink: 'shed-frame' }, () => {
    for (const x of [-hw, hw]) for (const z of [z0 + 0.03, (z0 + z1) / 2, z1 - 0.03]) b.box([x - 0.026, 0, z - 0.026], [x + 0.026, E, z + 0.026], { skip: ['bottom'] });
    for (const x of [-hw, hw]) b.box([x - 0.03, E - 0.05, z0 - 0.02], [x + 0.03, E, z1 + 0.02]);
    for (const z of [z0 + 0.03, z1 - 0.03]) b.box([-hw - 0.03, E - 0.05, z - 0.025], [hw + 0.03, E - 0.005, z + 0.025]);
    // King posts in the gables and the ridge beam.
    for (const z of [z0 + 0.03, z1 - 0.03]) b.box([-0.018, E - 0.01, z - 0.018], [0.018, R - 0.02, z + 0.018]);
    b.box([-0.022, R - 0.05, z0 - 0.02], [0.022, R - 0.01, z1 + 0.02]);
  });
  const ox = hw + 0.1, eaveY = E - 0.03, len = Math.hypot(ox, R - eaveY), ang = Math.atan2(R - eaveY, ox);
  b.with({ color: YARD.shingle, pattern: PATTERN.shingles, ink: 'shed-roof' }, () => {
    for (const s of [-1, 1]) {
      b.at(compose(translation((s * ox) / 2, (eaveY + R) / 2, (z0 + z1) / 2), rotationZ(-s * ang)), () =>
        b.box([-len / 2 - 0.02, -0.02, (z0 - z1) / 2 - 0.06], [len / 2 + 0.01, 0.02, (z1 - z0) / 2 + 0.06]),
      );
    }
  });
  // The spare saw hung on the middle post, outside, teeth to the post.
  b.at(translation(hw + 0.035, 0, (z0 + z1) / 2), () => {
    b.with({ color: YARD.iron, pattern: PATTERN.metal, ink: 'spare-saw' }, () => b.box([0, 0.18, -0.03], [0.008, 0.62, 0.03]));
    b.with({ color: YARD.timber, pattern: PATTERN.none, ink: 'spare-saw-handle' }, () => b.box([0, 0.6, -0.012], [0.07, 0.625, 0.012]));
  });
  // The axe in its stump, by the shed's open side.
  b.at(translation(-0.27, 0, 1.18), () => {
    b.with({ color: PALETTE.trunk, pattern: PATTERN.bark, ink: 'stump' }, () => b.lathe([[0.075, 0], [0.068, 0.12]], { segments: 9 }));
    b.with({ color: YARD.sawn, pattern: PATTERN.none, ink: 'stump-top' }, () => b.lathe([[0.066, 0.12], [0.066, 0.124], [0, 0.124]], { segments: 9 }));
    b.with({ color: YARD.iron, pattern: PATTERN.metal, ink: 'axe' }, () => b.box([-0.012, 0.1, -0.04], [0.012, 0.15, 0.02]));
    b.with({ color: PALETTE.trunk, pattern: PATTERN.none, ink: 'axe-haft' }, () => stick(b, [0, 0.14, 0], [0.0, 0.31, 0.11], 0.016));
  });
}

/** The rock cut back in squared benches against the face (+Z, at z = 0.5), `rise` levels high, the shear-legs over it. */
export function drawCutFace(b: MeshBuilder, rise: number, seed: number): void {
  const H = Math.max(2, Math.min(4, rise)) * CELL_H - 0.03;
  // The benches stepped back into the rock, each a little narrower and set off to one side, so the cut reads as
  // worked stone and not a wall: [x from, x to, front z, bottom y, top y].
  const benches: [number, number, number, number, number][] = [
    [-0.47, 0.47, 0.14, 0, H * 0.34],
    [-0.47, 0.38, 0.28, H * 0.34, H * 0.68],
    [-0.3, 0.47, 0.4, H * 0.68, H],
  ];
  // Each bench runs back into the rock column (to z = 0.8), so it meets the bank however the bank is rounded.
  b.with({ color: YARD.cut, pattern: PATTERN.rock, ink: 'cut-face' }, () => {
    for (const [x0, x1, z, y0, y1] of benches) b.box([x0, y0, z], [x1, y1, 0.8], { skip: ['bottom', 'n'] });
  });
  // Blocks cut and left standing on the benches, waiting for the shear-legs.
  b.with({ color: YARD.cutShade, pattern: PATTERN.stone, ink: 'half-block' }, () => {
    b.box([0.12, H * 0.34, 0.16], [0.34, H * 0.34 + 0.1, 0.27], { skip: ['bottom'] });
    b.box([-0.4, H * 0.68, 0.29], [-0.22, H * 0.68 + 0.08, 0.38], { skip: ['bottom'] });
  });
  // Chips and dust at the foot.
  b.with({ color: YARD.dust, pattern: PATTERN.sand, ink: 'chips-dust' }, () => {
    dustPatch(b, 0.05, 0.05, 0.32, 0.08, seed);
  });
  b.with({ color: YARD.cut, pattern: PATTERN.stone, ink: 'chips' }, () => {
    for (let k = 0; k < 6; k++) {
      const x = -0.35 + k * 0.14 + Math.sin(seed * 3 + k) * 0.03, z = 0.03 + Math.cos(seed * 5 + k * 2) * 0.05;
      b.at(compose(translation(x, 0, z), rotationY(k * 1.3)), () => b.box([-0.022, 0, -0.016], [0.022, 0.022, 0.016], { skip: ['bottom'] }));
    }
  });
  // The shear-legs: two poles leaning over the face from the yard, lashed at the top with a block and tackle,
  // the rope down to a stone in its sling.
  const top: Vec3 = [0, 1.02, 0.08];
  b.with({ color: YARD.timber, pattern: PATTERN.planks, ink: 'shear-legs' }, () => {
    stick(b, [-0.36, 0.018, -0.3], top, 0.036);
    stick(b, [0.36, 0.018, -0.3], top, 0.036);
  });
  b.with({ color: PALETTE.metal, pattern: PATTERN.none, ink: 'tackle' }, () => {
    b.box([-0.025, top[1] - 0.09, top[2] - 0.02], [0.025, top[1] - 0.02, top[2] + 0.02]);
  });
  b.with({ color: '#d9c7a0', pattern: PATTERN.none, ink: 'rope' }, () => {
    stick(b, [0, top[1] - 0.09, top[2]], [0, 0.52, top[2]], 0.011);
    // The guy rope back to a peg in the yard.
    stick(b, top, [0, 0.005, -0.46], 0.009);
  });
  b.with({ color: YARD.cut, pattern: PATTERN.stone, ink: 'hung-stone' }, () => b.box([-0.08, 0.38, top[2] - 0.07], [0.08, 0.52, top[2] + 0.07]));
}

/** The rail run toward the face (+Z) on its sleepers, the stone sledge on it with a squared block, dust. */
export function drawStoneCart(b: MeshBuilder, seed: number): void {
  b.with({ color: YARD.dust, pattern: PATTERN.sand, ink: 'cart-dust' }, () => dustPatch(b, 0, 0.15, 0.24, 0.4, seed));
  b.with({ color: YARD.timber, pattern: PATTERN.planks, ink: 'sleepers' }, () => {
    for (let z = -0.4; z <= 0.82; z += 0.2) b.box([-0.17, 0, z - 0.03], [0.17, 0.018, z + 0.03], { skip: ['bottom'] });
  });
  b.with({ color: PALETTE.trunk, pattern: PATTERN.planks, ink: 'rails' }, () => {
    for (const x of [-0.1, 0.1]) b.box([x - 0.016, 0.018, -0.44], [x + 0.016, 0.045, 0.86], { skip: ['bottom'] });
  });
  // The sledge: a low plank bed on runners that sit on the rails, a block roped on it.
  b.at(translation(0, 0.045, 0.04), () => {
    b.with({ color: YARD.timber, pattern: PATTERN.planks, ink: 'sledge' }, () => {
      for (const x of [-0.1, 0.1]) b.box([x - 0.018, 0, -0.16], [x + 0.018, 0.035, 0.16]);
      b.box([-0.15, 0.035, -0.15], [0.15, 0.06, 0.15]);
    });
    b.with({ color: YARD.cut, pattern: PATTERN.stone, ink: 'sledge-block' }, () => b.box([-0.1, 0.06, -0.11], [0.1, 0.19, 0.11], { skip: ['bottom'] }));
    b.with({ color: '#d9c7a0', pattern: PATTERN.none, ink: 'sledge-rope' }, () => b.box([-0.104, 0.06, -0.012], [0.104, 0.194, 0.012]));
  });
}

/** The plank rack under the shed: two bearers and `n` layers of two sawn planks (0–6). */
export function planksMesh(n: number): MeshData {
  const k = Math.max(0, Math.min(6, Math.round(n)));
  return cached(`work-yard-planks-${k}`, () => {
    const b = new MeshBuilder({ ink: 'work-yard-planks' });
    const { z0, z1 } = RACK;
    b.with({ color: YARD.timber, pattern: PATTERN.planks, ink: 'bearers' }, () => {
      for (const z of [z0 + 0.08, z1 - 0.08]) b.box([-0.09, 0, z - 0.025], [0.09, 0.035, z + 0.025], { skip: ['bottom'] });
    });
    b.with({ color: YARD.sawn, pattern: PATTERN.planksAcross, ink: 'planks' }, () => {
      for (let i = 0; i < k; i++) {
        const y = 0.035 + i * 0.024, shift = (i % 2) * 0.02;
        for (const x of [-0.042, 0.042]) b.box([x - 0.038, y, z0 + shift], [x + 0.038, y + 0.022, z1 - 0.02 + shift]);
      }
    });
    return b.build();
  });
}

/** The logs carried in and waiting for the saw: `n` (0–2) lying along the shed, one on the other. */
export function logsMesh(n: number): MeshData {
  const k = Math.max(0, Math.min(2, Math.round(n)));
  return cached(`work-yard-logs-${k}`, () => {
    const b = new MeshBuilder({ ink: 'work-yard-logs' });
    const r = 0.048;
    if (k >= 1) drawLog(b, 0.0, r, LOGS.z0, LOGS.z1, r);
    if (k >= 2) drawLog(b, 0.0, r * 2.7, LOGS.z0 + 0.03, LOGS.z1 - 0.02, r * 0.92);
    return b.build();
  });
}

/** The squared blocks stacked by size: `n` (0–6): two big below, two middling, two small on top. */
export function stonesMesh(n: number): MeshData {
  const k = Math.max(0, Math.min(6, Math.round(n)));
  return cached(`work-yard-stones-${k}`, () => {
    const b = new MeshBuilder({ ink: 'work-yard-stones' });
    const sizes: [number, number, number, number, number][] = [
      // [x, z, half width, height, half depth] with the base of each course under it
      [-0.06, 0, 0.065, 0.1, 0.1],
      [0.075, 0, 0.065, 0.1, 0.1],
      [-0.045, -0.01, 0.055, 0.085, 0.08],
      [0.07, 0.01, 0.055, 0.085, 0.08],
      [-0.02, 0, 0.05, 0.07, 0.065],
      [0.085, 0.015, 0.042, 0.06, 0.055],
    ];
    const base = [0, 0, 0.1, 0.1, 0.185, 0.185];
    b.with({ color: YARD.cut, pattern: PATTERN.stone, ink: 'stones' }, () => {
      for (let i = 0; i < k; i++) {
        const [x, z, hw, h, hd] = sizes[i]!;
        b.box([x - hw, base[i]!, z - hd], [x + hw, base[i]! + h, z + hd], { skip: i < 2 ? ['bottom'] : [] });
      }
    });
    return b.build();
  });
}

/** The pit saw, standing on its lower end: the blade up +Y (0.7 long), teeth toward +Z, the box handle at the foot and the tiller at the top. */
export function pitSawMesh(): MeshData {
  return cached('work-yard-pit-saw', () => {
    const b = new MeshBuilder({ ink: 'work-yard-pit-saw' });
    b.with({ color: '#a9abb5', pattern: PATTERN.metal, ink: 'blade' }, () => b.box([-0.005, 0.02, -0.035], [0.005, 0.7, 0.03]));
    b.with({ color: RAMPS.wood[3]!, pattern: PATTERN.none, ink: 'handles' }, () => {
      // The tiller across the top, the box handle across the foot.
      b.box([-0.075, 0.69, -0.014], [0.075, 0.715, 0.014]);
      b.box([-0.06, 0.0, -0.014], [0.06, 0.025, 0.014]);
      b.box([-0.012, 0.66, -0.012], [0.012, 0.7, 0.012]);
    });
    return b.build();
  });
}

/** A quarryman's pick in the right fist (arm frame: the hand at the end of the arm, down −Y; the head forward +Z). */
export function pickMesh(): MeshData {
  return cached('work-yard-pick', () => {
    const b = new MeshBuilder({ ink: 'work-yard-pick' });
    b.with({ color: PALETTE.trunk, pattern: PATTERN.none, ink: 'haft' }, () => stick(b, [0, -0.11, -0.01], [0, -0.11, 0.17], 0.014));
    b.with({ color: YARD.iron, pattern: PATTERN.metal, ink: 'head' }, () => {
      stick(b, [0, -0.11, 0.165], [0, -0.04, 0.175], 0.016);
      stick(b, [0, -0.11, 0.165], [0, -0.18, 0.15], 0.016);
    });
    return b.build();
  });
}
