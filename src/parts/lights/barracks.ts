// The barracks of Empire (Stage 5a, chapter 6; pieces owner), meshes only: the props' part (./barracks.part.ts)
// draws the fixed things K11 places, src/life/lights/pieces/barracks.system.ts the squads and what they carry.
//
//   ground       packed earth over one square of the drill yard, worn paler where the ranks stand, a few stones
//   target       a straw man on a post, arms out on a cross-bar, a red ring painted on his chest
//   banner       a tall pole in the yard's corner by the house, a gilt knob, the empire's banner hanging from a
//                cross-arm, swallow-tailed, a white chevron on it
//   shields      two round shields hung on the front wall of the house, the empire's colour and white, iron bosses
//   spear rack   a timber rack standing against the wall beside the main door, five spears leaning in it
//   back door    a plank door in the house's wall over the yard, ledged and braced, a stone step before it
//   squad banner a small banner the squad's front man carries: a pole a little over a person's height
//                (the squads' spears and torches are the people's own pike and torch: src/parts/people/extras.ts)
//
// Lifted from the first Empire build's war art (empire/pieces: war.part.ts), at the town's own scale: a person
// 0.46 tall, a storey 0.8, nothing drawn bigger than life. Frames: the props as K11 places them (a floor slot;
// against a wall +Z points out of it, the wall at z = WALL); the rest standing at the origin.

import { compose, rotationX, rotationZ, translation } from '@/core/mat4';
import { SLOT_INSET } from '@/gen/frames';
import { MeshBuilder, PATTERN, type MeshData } from '@/gen/mesh';
import { smoothBall } from '@/gen/soft';
import { bandColor, bannerColor } from '@/gen/flag/draw';
import { PALETTE } from '@/style/palette';
import { cached } from './art';

/** The barracks' own colours. */
export const BARRACKS = {
  /** The drill yard's packed earth, and where the ranks have trodden it paler. */
  earth: '#d4b58c',
  trodden: '#e2c9a2',
  /** Straw (the target). */
  straw: '#ecd08a',
  strawDark: '#d8b66a',
  /** Weathered timber: posts, racks, the door. */
  timber: '#a47852',
  /** Iron: spearheads, bosses. */
  iron: '#6f707b',
} as const;

/** A wall's line from a slot by it (the cell's edge), and the wall's face 0.07 behind that. */
const LINE = -(0.5 - SLOT_INSET);
const WALL = LINE + 0.07;

/** One ink id for every square of every drill yard, so the squares join with no line between them. */
const GROUND_INK = 0x7a12;

/** Packed earth over the whole square, a hair above the grass; trodden paler down the middle; a few stones. */
export function drawGround(b: MeshBuilder, seed: number): void {
  b.with({ color: BARRACKS.earth, pattern: PATTERN.dirt }, () => {
    b.setInkId(GROUND_INK);
    b.quad([-0.5, 0.01, 0.5], [0.5, 0.01, 0.5], [0.5, 0.01, -0.5], [-0.5, 0.01, -0.5]);
  });
  b.with({ color: BARRACKS.trodden, pattern: PATTERN.dirt }, () => {
    b.setInkId(GROUND_INK);
    const pts: [number, number, number][] = [];
    for (let i = 0; i < 10; i++) {
      const a = -(i / 10) * Math.PI * 2;
      const k = 0.8 + 0.2 * Math.abs(Math.sin(seed * 7.13 + i * 3.7));
      pts.push([Math.cos(a) * 0.36 * k, 0.013, Math.sin(a) * 0.3 * k]);
    }
    b.polygon(pts);
  });
  b.with({ color: PALETTE.stoneShade, pattern: PATTERN.none, ink: 'yard-stones' }, () => {
    for (let i = 0; i < 2; i++) {
      const x = -0.38 + 0.76 * Math.abs(Math.sin(seed * 3.1 + i * 5.3)), z = -0.38 + 0.76 * Math.abs(Math.sin(seed * 1.7 + i * 2.9));
      smoothBall(b, x, 0.012, z, 0.025, 0.014, 0.02, 6, 3);
    }
  });
}

/** A straw man on a post, arms out, a red ring on his chest toward +Z. About as tall as a person. */
export function drawTarget(b: MeshBuilder): void {
  b.with({ color: BARRACKS.timber, pattern: PATTERN.none, ink: 'target-post' }, () => {
    b.boxAt([0, 0, 0], [0.035, 0.42, 0.035]);
    b.box([-0.14, 0.3, -0.012], [0.14, 0.325, 0.012]);
  });
  b.with({ color: BARRACKS.straw, pattern: PATTERN.thatch, ink: 'straw-man' }, () => {
    b.at(translation(0, 0.17, 0), () => b.lathe([[0, 0], [0.06, 0.015], [0.072, 0.09], [0.062, 0.15], [0, 0.17]], { segments: 8 }));
    smoothBall(b, 0, 0.4, 0, 0.05, 0.055, 0.05, 8, 5);
    for (const x of [-0.14, 0.14]) smoothBall(b, x, 0.312, 0, 0.026, 0.026, 0.026, 6, 4);
  });
  b.with({ color: BARRACKS.strawDark, pattern: PATTERN.none, ink: 'straw-binding' }, () => {
    for (const y of [0.2, 0.3]) b.at(translation(0, y, 0), () => b.lathe([[0.074, 0], [0.074, 0.012]], { segments: 8 }));
  });
  b.with({ color: PALETTE.red, pattern: PATTERN.none, ink: 'target-ring' }, () => {
    b.at(compose(translation(0, 0.25, 0.071), rotationX(Math.PI / 2)), () => {
      b.lathe([[0.045, 0], [0.03, 0]], { segments: 12 });
      b.lathe([[0.013, 0], [0, 0]], { segments: 8 });
    });
  });
}

/** The empire's banner on a tall pole (the field, its band), its cloth hanging toward +Z off a cross-arm. */
export function drawBannerPole(b: MeshBuilder, colour: number): void {
  const field = bannerColor(colour), band = bandColor(field);
  const top = 1.28;
  b.with({ color: BARRACKS.timber, pattern: PATTERN.planks, ink: 'banner-pole' }, () => {
    b.lathe([[0.022, 0], [0.018, top]], { segments: 6, capTop: true });
    b.box([-0.012, top - 0.07, -0.012], [0.012, top - 0.045, 0.3]);
  });
  b.with({ color: PALETTE.yellow, pattern: PATTERN.metal, ink: 'banner-knob' }, () => smoothBall(b, 0, top + 0.02, 0, 0.03, 0.03, 0.03, 6, 4));
  // The stone the pole is set in.
  b.with({ color: PALETTE.stoneShade, pattern: PATTERN.stone, ink: 'banner-foot' }, () => b.lathe([[0.07, 0], [0.06, 0.05], [0.03, 0.06]], { segments: 8, capTop: true }));
  const z0 = 0.02, z1 = 0.28, y1 = top - 0.07, y0 = y1 - 0.42, notch = 0.08;
  b.with({ color: field, pattern: PATTERN.cloth, ink: 'banner-cloth' }, () => {
    b.setSway((_x, y) => Math.max(0, Math.min(1, (y1 - y) / (y1 - y0))) * 0.25);
    const out: [number, number, number][] = [[0.004, y1, z0], [0.004, y1, z1], [0.004, y0, z1], [0.004, y0 + notch, (z0 + z1) / 2], [0.004, y0, z0]];
    b.polygon(out);
    b.polygon([...out].reverse().map(([, y, z]) => [-0.004, y, z] as [number, number, number]));
    b.setSway(0);
  });
  b.with({ color: band, pattern: PATTERN.cloth, ink: 'banner-band' }, () => {
    const t = 0.05, ym = y1 - 0.24;
    for (const x of [0.007, -0.007]) {
      const pts: [number, number, number][] = [[x, ym, z0], [x, ym + 0.12, (z0 + z1) / 2], [x, ym, z1], [x, ym + t, z1], [x, ym + 0.12 + t, (z0 + z1) / 2], [x, ym + t, z0]];
      b.polygon(x > 0 ? pts.reverse() : pts);
    }
  });
}

/** Two round shields hung on the wall (+Z out of it): the empire's colour and white by turns. */
export function drawShields(b: MeshBuilder, colour: number, look: number): void {
  const field = bannerColor(colour);
  const z = WALL + 0.02;
  for (let i = 0; i < 2; i++) {
    const x = -0.17 + i * 0.34, y = 0.42 + ((i + look) % 2) * 0.03;
    const c = (i + look) % 2 === 0 ? field : PALETTE.white;
    b.with({ color: c, pattern: PATTERN.none, ink: `shield${i}` }, () =>
      b.at(compose(translation(x, y, z), rotationX(Math.PI / 2)), () => b.lathe([[0.085, -0.012], [0.085, 0.004], [0.074, 0.014], [0, 0.017]], { segments: 14, capBottom: true })),
    );
    b.with({ color: PALETTE.metal, pattern: PATTERN.metal, ink: `shield${i}-boss` }, () => smoothBall(b, x, y, z + 0.03, 0.02, 0.02, 0.016, 6, 4));
  }
}

/** A rack of five spears against the wall (+Z out of it), butts in the foot rail. */
export function drawSpearRack(b: MeshBuilder, look: number): void {
  const z = WALL + 0.06;
  b.with({ color: BARRACKS.timber, pattern: PATTERN.planks, ink: 'rack' }, () => {
    for (const x of [-0.13, 0.13]) b.box([x - 0.016, 0, z - 0.016], [x + 0.016, 0.36, z + 0.016], { skip: ['bottom'] });
    b.box([-0.15, 0.3, z - 0.012], [0.15, 0.33, z + 0.012]);
    b.box([-0.15, 0.05, z + 0.016], [0.15, 0.075, z + 0.06]);
  });
  for (let i = 0; i < 5; i++) {
    const x = -0.1 + i * 0.05 + ((look * 7 + i * 3) % 5) * 0.002;
    b.at(compose(translation(x, 0.015, z + 0.045), rotationX(-0.1)), () => {
      b.with({ color: PALETTE.trunk, pattern: PATTERN.none, ink: 'spears' }, () => b.lathe([[0.008, 0], [0.007, 0.62]], { segments: 4, capTop: true }));
      b.with({ color: BARRACKS.iron, pattern: PATTERN.metal, ink: 'spearheads' }, () => b.lathe([[0.016, 0.62], [0.003, 0.7]], { segments: 4, capBottom: true }));
    });
  }
}

/** A plank door in the wall (+Z out of it), ledged and braced, a stone step before it. */
export function drawBackDoor(b: MeshBuilder): void {
  const z = WALL + 0.012, w = 0.13, h = 0.5;
  b.with({ color: PALETTE.ink, pattern: PATTERN.none, ink: 'door-frame' }, () => b.box([-w - 0.02, 0, WALL], [w + 0.02, h + 0.03, WALL + 0.01], { only: ['s'] }));
  b.with({ color: BARRACKS.timber, pattern: PATTERN.planksAcross, ink: 'back-door' }, () => b.box([-w, 0.03, WALL], [w, h, z], { skip: ['n', 'bottom'] }));
  b.with({ color: PALETTE.trunk, pattern: PATTERN.none, ink: 'door-ledges' }, () => {
    for (const y of [0.12, 0.4]) b.box([-w + 0.01, y, z], [w - 0.01, y + 0.03, z + 0.008], { skip: ['n'] });
    b.at(compose(translation(0, 0.27, z + 0.004), rotationZ(0.95)), () => b.box([-0.012, -0.17, 0], [0.012, 0.17, 0.006]));
  });
  b.with({ color: PALETTE.metal, pattern: PATTERN.metal, ink: 'door-latch' }, () => smoothBall(b, w - 0.04, 0.27, z + 0.012, 0.012, 0.012, 0.01, 5, 3));
  b.with({ color: PALETTE.stoneShade, pattern: PATTERN.stone, ink: 'door-step' }, () => b.box([-w - 0.03, 0, WALL], [w + 0.03, 0.04, WALL + 0.14], { skip: ['bottom'] }));
}

/** The squad's small banner on its pole (standing at the origin, the cloth toward +X). */
export function squadBannerMesh(colour: number): MeshData {
  return cached(`barracks:squad-banner:${colour}`, () => {
    const b = new MeshBuilder({ ink: 'squad-banner' });
    const field = bannerColor(colour), band = bandColor(field);
    const top = 0.62;
    b.with({ color: BARRACKS.timber, pattern: PATTERN.planks, ink: 'squad-pole' }, () => b.box([-0.008, 0, -0.008], [0.008, top, 0.008]));
    b.with({ color: PALETTE.yellow, pattern: PATTERN.metal, ink: 'squad-knob' }, () => smoothBall(b, 0, top + 0.012, 0, 0.016, 0.016, 0.016, 5, 3));
    const y1 = top - 0.02, y0 = y1 - 0.15;
    b.with({ color: field, pattern: PATTERN.cloth, ink: 'squad-flag' }, () => {
      for (const z of [0.004, -0.004]) {
        const pts: [number, number, number][] = [[0.008, y1, z], [0.2, y1 - 0.01, z], [0.16, (y0 + y1) / 2, z], [0.2, y0 + 0.01, z], [0.008, y0, z]];
        b.polygon(z > 0 ? pts : pts.reverse());
      }
    });
    b.with({ color: band, pattern: PATTERN.cloth, ink: 'squad-band' }, () => {
      for (const z of [0.006, -0.006]) {
        const pts: [number, number, number][] = [[0.04, y1 - 0.01, z], [0.07, y1 - 0.01, z], [0.07, y0 + 0.01, z], [0.04, y0 + 0.01, z]];
        b.polygon(z > 0 ? pts : pts.reverse());
      }
    });
    return b.build();
  });
}

/** For the part: which drawing a K11 prop is. */
export function drawBarracksProp(b: MeshBuilder, variant: string | undefined, colour: number, look: number, seed: number): void {
  switch (variant) {
    case 'ground':
      drawGround(b, seed);
      break;
    case 'target':
      drawTarget(b);
      break;
    case 'banner':
      drawBannerPole(b, colour);
      break;
    case 'shields':
      drawShields(b, colour, look);
      break;
    case 'spear-rack':
      drawSpearRack(b, look);
      break;
    case 'back-door':
      drawBackDoor(b);
      break;
  }
}

