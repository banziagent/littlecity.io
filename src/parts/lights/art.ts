// The town's things in "The lights went out" (design 4, 7), meshes only: src/life/lights places them.
// Copied from the first Empire build's src/parts/empire/art.ts (branch empire/town) where noted, and
// new: the coin that rises (markerMesh), cards in bubbles (cardMesh), bunting and confetti.
//
//   glint     a four-pointed sparkle that shines by itself (a golden bubble, a coin turning)
//   card      a picture (a sheaf, an apple, a fish, coins, blocks, a star) on a round card with a tail,
//             turned to the camera by whoever draws it: the ripe bubble
//   marker    a big gold coin with a stamped crown, ringed in white: the coin that rises from a building
//   garland   a string of bunting between two poles; confetti
//
// Every mesh is built once and cached. Colours come from LIGHTS_LOOK (./look.ts), read when a mesh is
// first built.

import { translation, type Vec3 } from '@/core/mat4';
import { MeshBuilder, PATTERN, type MeshData } from '@/gen/mesh';
import { balloon, dot, stroke } from '@/parts/people/balloon';
import { PALETTE, RAMPS } from '@/style/palette';
import { LIGHTS_LOOK as E } from './look';

type P2 = readonly [number, number];

const cache = new Map<string, MeshData>();
export function cached(key: string, make: () => MeshData): MeshData {
  let m = cache.get(key);
  if (!m) cache.set(key, (m = make()));
  return m;
}

const ell = (cx: number, cy: number, rx: number, ry: number, n = 20): P2[] => {
  const out: P2[] = [];
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2;
    out.push([cx + Math.cos(a) * rx, cy + Math.sin(a) * ry]);
  }
  return out;
};
const rect = (x0: number, y0: number, x1: number, y1: number): P2[] => [[x0, y0], [x1, y0], [x1, y1], [x0, y1]];

/** A flat shape facing +Z at depth z, in its own ink group (wound either way). */
function shape(b: MeshBuilder, ink: string, colour: string, pts: readonly P2[], z: number): void {
  b.setInk(ink).setColor(colour);
  let area = 0;
  for (let i = 0; i < pts.length; i++) {
    const [x0, y0] = pts[i]!, [x1, y1] = pts[(i + 1) % pts.length]!;
    area += x0 * y1 - x1 * y0;
  }
  const ccw = area >= 0 ? pts : [...pts].reverse();
  b.polygon(ccw.map(([x, y]): Vec3 => [x, y, z]));
}
function line(b: MeshBuilder, ink: string, colour: string, pts: readonly P2[], w: number, z: number): void {
  b.setInk(ink).setColor(colour);
  stroke(b, pts, w, z);
}
function spot(b: MeshBuilder, ink: string, colour: string, x: number, y: number, r: number, z: number): void {
  b.setInk(ink).setColor(colour);
  dot(b, x, y, r, z, 10);
}

/** Layers of a picture, each a hair proud of the one under it. */
const L0 = 0, L1 = 0.003, L2 = 0.006;

/** A four-pointed sparkle, self-lit, about 0.16 across, facing +Z. */
export function glintMesh(): MeshData {
  return cached('glint', () => {
    const b = new MeshBuilder({ ink: 'lights-glint' });
    b.setPattern(PATTERN.glow).setInk('glint').setColor(PALETTE.yellow);
    const pts: P2[] = [];
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2 + Math.PI / 2;
      const r = i % 2 === 0 ? 0.08 : 0.018;
      pts.push([Math.cos(a) * r, Math.sin(a) * r]);
    }
    shape(b, 'glint', PALETTE.yellow, pts, 0.002);
    b.setPattern(PATTERN.glow);
    shape(b, 'glint-back', PALETTE.yellow, [...pts].reverse().map(([x, y]) => [x, y] as const), -0.002);
    return b.build();
  });
}

/** What a card can show: a stock's piece, coins, a house to build, a fish, a sheaf. */
export type CardPicture =
  | 'blocks' | 'stairs' | 'windmill' | 'marble' | 'pillar' | 'path' | 'plaza' | 'garden' | 'field' | 'fence' | 'wall' | 'stall' | 'tree' | 'fountain' | 'cannon' | 'flag'
  | 'coins' | 'build' | 'fish' | 'sheaf' | 'purse' | 'star'
  | 'apple' | 'wool' | 'herbs' | 'honey' | 'hourglass' | 'loaf' | 'flour' | 'chest';

export const CARD_PICTURES: readonly CardPicture[] = [
  'blocks', 'stairs', 'windmill', 'marble', 'pillar', 'path', 'plaza', 'garden', 'field', 'fence', 'wall', 'stall', 'tree', 'fountain', 'cannon', 'flag',
  'coins', 'build', 'fish', 'sheaf', 'purse', 'star',
  'apple', 'wool', 'herbs', 'honey', 'hourglass', 'loaf', 'flour', 'chest',
];

function coin(b: MeshBuilder, x: number, y: number, r: number, z: number, ink: string): void {
  shape(b, ink, E.gold, ell(x, y, r, r, 20), z);
  line(b, `${ink}-ring`, E.goldDark, [...ell(x, y, r * 0.62, r * 0.62, 16), [x + r * 0.62, y]], r * 0.14, z + L1);
}

function house(b: MeshBuilder, x: number, y: number, k: number, z: number, ink: string, wall: string, roof: string): void {
  shape(b, `${ink}-wall`, wall, rect(x - 0.06 * k, y - 0.06 * k, x + 0.06 * k, y + 0.02 * k), z + L0);
  shape(b, `${ink}-roof`, roof, [[x - 0.078 * k, y + 0.015 * k], [x + 0.078 * k, y + 0.015 * k], [x, y + 0.075 * k]], z + L1);
  shape(b, `${ink}-door`, PALETTE.redDark, rect(x - 0.015 * k, y - 0.06 * k, x + 0.015 * k, y - 0.015 * k), z + L1);
}

/** One squared block seen from above a corner: its top, its two sides (plaster, and timber in the shade), a post on each side. */
function blockCube(b: MeshBuilder, cx: number, cy: number, w: number, z: number, ink: string): void {
  const h = w, t = cy + h / 2, u = cy - h / 2;
  shape(b, `${ink}-top`, '#f6ecd4', [[cx - w, t], [cx, t + w / 2], [cx + w, t], [cx, t - w / 2]], z);
  shape(b, `${ink}-left`, '#e7d4ad', [[cx - w, t], [cx, t - w / 2], [cx, u - w / 2], [cx - w, u]], z);
  shape(b, `${ink}-right`, '#c99d66', [[cx, t - w / 2], [cx + w, t], [cx + w, u], [cx, u - w / 2]], z);
  line(b, `${ink}-posts`, '#8a5f34', [[cx - w / 2, t - w / 4], [cx - w / 2, u - w / 4]], w * 0.16, z + L1);
  line(b, `${ink}-posts2`, '#8a5f34', [[cx + w / 2, t - w / 4], [cx + w / 2, u - w / 4]], w * 0.16, z + L1);
}

/** The block stack: two blocks side by side and one on them, about 0.16 across round (0, 0). */
function blockStack(b: MeshBuilder, z: number): void {
  const w = 0.04;
  // (Each a step nearer than the one before, its posts included: nothing fights for the same depth.)
  blockCube(b, -w, -0.03, w, z, 'b1');
  blockCube(b, w, -0.03, w, z + 3 * L1, 'b2');
  blockCube(b, 0, -0.03 + w, w, z + 6 * L1, 'b3');
}

/** One picture, about 0.2 across round (0, 0), facing +Z at depth z. */
function drawCard(b: MeshBuilder, pic: CardPicture, z: number): void {
  const stone = RAMPS.stone[1]!, roof = RAMPS.roof[0]!, wall = RAMPS.wall[0]!;
  switch (pic) {
    case 'blocks':
      // The game's building block, not a house (Derek, 2026-12-09): a neat stack of three squared blocks, plaster
      // faces with a timber post, the same as the interface's (src/ui/lights/block-icon.ts).
      blockStack(b, z);
      break;
    case 'build':
      house(b, -0.02, 0.0, 1.2, z, 'h', wall, roof);
      // A hammer across the corner: the town wants it built.
      line(b, 'haft', PALETTE.wood, [[0.02, -0.08], [0.09, 0.02]], 0.016, z + L2);
      shape(b, 'head', PALETTE.metal, [[0.065, 0.03], [0.11, -0.005], [0.12, 0.008], [0.077, 0.045]], z + L2 + L1);
      break;
    case 'stairs':
      shape(b, 'steps', stone, [[-0.08, -0.07], [0.08, -0.07], [0.08, 0.07], [0.035, 0.07], [0.035, 0.025], [-0.01, 0.025], [-0.01, -0.02], [-0.08, -0.02]], z + L0);
      line(b, 'nosing', PALETTE.stoneShade, [[-0.08, -0.02], [-0.01, -0.02], [-0.01, 0.025], [0.035, 0.025], [0.035, 0.07], [0.08, 0.07]], 0.008, z + L1);
      break;
    case 'windmill':
      shape(b, 'tower', PALETTE.white, [[-0.04, -0.085], [0.04, -0.085], [0.025, 0.02], [-0.025, 0.02]], z + L0);
      shape(b, 'cap', roof, [[-0.03, 0.015], [0.03, 0.015], [0, 0.045]], z + L1);
      for (let i = 0; i < 4; i++) {
        const a = Math.PI / 4 + (i * Math.PI) / 2;
        const c = Math.cos(a), s = Math.sin(a);
        const px = (u: number, v: number): readonly [number, number] => [c * u - s * v, 0.025 + s * u + c * v];
        shape(b, `sail${i}`, PALETTE.wood, [px(0.01, -0.012), px(0.085, -0.012), px(0.085, 0.012), px(0.01, 0.012)], z + L2);
      }
      spot(b, 'hub', PALETTE.metal, 0, 0.025, 0.01, z + L2 + L1);
      break;
    case 'marble':
      shape(b, 'block', PALETTE.marble, rect(-0.075, -0.07, 0.075, 0.06), z + L0);
      line(b, 'vein', '#c9c3d6', [[-0.06, 0.03], [-0.02, 0.0], [0.01, 0.02], [0.06, -0.04]], 0.007, z + L1);
      line(b, 'bevel', PALETTE.stoneShade, [[-0.075, 0.045], [0.075, 0.045]], 0.008, z + L1);
      break;
    case 'pillar':
      shape(b, 'base', PALETTE.stoneShade, rect(-0.055, -0.085, 0.055, -0.065), z + L1);
      shape(b, 'shaft', PALETTE.marble, rect(-0.032, -0.07, 0.032, 0.065), z + L0);
      shape(b, 'capital', PALETTE.stoneShade, rect(-0.055, 0.06, 0.055, 0.085), z + L1);
      for (const x of [-0.015, 0.005]) line(b, `flute${x}`, '#ddd6cc', [[x, -0.06], [x, 0.055]], 0.006, z + L1);
      break;
    case 'path':
      shape(b, 'grass', PALETTE.grass, ell(0, 0, 0.09, 0.07, 18), z + L0);
      shape(b, 'path', PALETTE.path, [[-0.09, -0.03], [0.0, -0.035], [0.09, 0.02], [0.09, 0.05], [0.0, -0.005], [-0.09, 0.0]], z + L1);
      break;
    case 'plaza':
      shape(b, 'plaza', PALETTE.plaza, rect(-0.08, -0.07, 0.08, 0.07), z + L0);
      for (const x of [-0.027, 0.027]) line(b, `gx${x}`, PALETTE.stoneShade, [[x, -0.07], [x, 0.07]], 0.006, z + L1);
      for (const y of [-0.023, 0.023]) line(b, `gy${y}`, PALETTE.stoneShade, [[-0.08, y], [0.08, y]], 0.006, z + L1);
      break;
    case 'garden':
      shape(b, 'lawn', PALETTE.garden, ell(0, -0.01, 0.09, 0.065, 18), z + L0);
      for (const [x, y, c] of [[-0.04, 0.0, PALETTE.pink], [0.01, 0.02, PALETTE.yellow], [0.045, -0.025, PALETTE.red], [-0.01, -0.035, PALETTE.white]] as const) spot(b, `fl${x}`, c, x, y, 0.016, z + L1);
      break;
    case 'field':
    case 'sheaf':
      if (pic === 'field') shape(b, 'soil', PALETTE.dirt, rect(-0.085, -0.07, 0.085, -0.04), z + L0);
      for (let i = 0; i < 5; i++) {
        const x = -0.06 + i * 0.03;
        line(b, `stalk${i}`, '#c8a54a', [[x, -0.06], [x + (pic === 'sheaf' ? (2 - i) * -0.01 : 0), 0.04]], 0.008, z + L1);
        shape(b, `ear${i}`, '#e8c25a', ell(x + (pic === 'sheaf' ? (2 - i) * -0.011 : 0), 0.055, 0.012, 0.025, 10), z + L2);
      }
      if (pic === 'sheaf') line(b, 'tie', E.cord, [[-0.035, -0.015], [0.035, -0.015]], 0.012, z + L2 + L1);
      break;
    case 'fence':
      for (let i = 0; i < 4; i++) {
        const x = -0.06 + i * 0.04;
        shape(b, `picket${i}`, PALETTE.white, [[x - 0.012, -0.07], [x + 0.012, -0.07], [x + 0.012, 0.04], [x, 0.06], [x - 0.012, 0.04]], z + L1);
      }
      shape(b, 'rail', PALETTE.white, rect(-0.085, -0.02, 0.085, 0.0), z + L0);
      break;
    case 'wall':
      shape(b, 'wall', stone, rect(-0.085, -0.065, 0.085, 0.05), z + L0);
      for (const y of [-0.025, 0.012]) line(b, `course${y}`, PALETTE.stoneShade, [[-0.085, y], [0.085, y]], 0.006, z + L1);
      for (const [x, y0, y1] of [[-0.03, -0.065, -0.025], [0.04, -0.065, -0.025], [0.005, -0.025, 0.012], [-0.06, 0.012, 0.05], [0.05, 0.012, 0.05]] as const) line(b, `joint${x}${y0}`, PALETTE.stoneShade, [[x, y0], [x, y1]], 0.006, z + L1);
      shape(b, 'coping', PALETTE.stoneShade, rect(-0.09, 0.05, 0.09, 0.068), z + L1);
      break;
    case 'stall':
      shape(b, 'counter', PALETTE.wood, rect(-0.07, -0.075, 0.07, -0.02), z + L0);
      line(b, 'pole-l', PALETTE.wood, [[-0.065, -0.02], [-0.065, 0.04]], 0.01, z + L0);
      line(b, 'pole-r', PALETTE.wood, [[0.065, -0.02], [0.065, 0.04]], 0.01, z + L0);
      shape(b, 'awning', PALETTE.red, [[-0.085, 0.035], [0.085, 0.035], [0.07, 0.08], [-0.07, 0.08]], z + L1);
      for (const x of [-0.04, 0.0, 0.04]) shape(b, `stripe${x}`, PALETTE.white, [[x - 0.012, 0.035], [x + 0.012, 0.035], [x + 0.01, 0.08], [x - 0.01, 0.08]], z + L2);
      for (const x of [-0.035, 0.0, 0.035]) spot(b, `ware${x}`, PALETTE.red, x, -0.008, 0.014, z + L1);
      break;
    case 'tree':
      shape(b, 'trunk', PALETTE.trunk, rect(-0.014, -0.085, 0.014, -0.02), z + L0);
      shape(b, 'crown', PALETTE.leaf, ell(0, 0.02, 0.07, 0.065, 20), z + L1);
      shape(b, 'crown2', PALETTE.leafDark, ell(0.03, -0.01, 0.035, 0.03, 14), z + L2);
      break;
    case 'fountain':
      shape(b, 'basin', stone, [[-0.085, -0.075], [0.085, -0.075], [0.075, -0.03], [-0.075, -0.03]], z + L0);
      shape(b, 'water', PALETTE.shallow, rect(-0.07, -0.042, 0.07, -0.03), z + L1);
      line(b, 'spout', PALETTE.stoneShade, [[0, -0.03], [0, 0.03]], 0.016, z + L0);
      for (const s of [-1, 1]) line(b, `jet${s}`, PALETTE.sea, [[0, 0.035], [s * 0.035, 0.06], [s * 0.06, 0.0]], 0.01, z + L1);
      break;
    case 'cannon':
      shape(b, 'carriage', PALETTE.wood, [[-0.07, -0.05], [0.04, -0.05], [0.04, -0.015], [-0.07, -0.015]], z + L0);
      shape(b, 'barrel', '#b8893a', [[-0.06, -0.015], [0.085, 0.03], [0.085, 0.06], [-0.065, 0.02]], z + L1);
      shape(b, 'wheel', PALETTE.wood, ell(-0.02, -0.055, 0.03, 0.03, 16), z + L2);
      spot(b, 'hub', PALETTE.metal, -0.02, -0.055, 0.008, z + L2 + L1);
      break;
    case 'flag':
      line(b, 'pole', PALETTE.wood, [[-0.05, -0.09], [-0.05, 0.085]], 0.012, z + L0);
      shape(b, 'banner', E.banner, [[-0.045, 0.08], [0.085, 0.065], [0.07, 0.035], [0.085, 0.005], [-0.045, 0.01]], z + L1);
      spot(b, 'finial', E.gold, -0.05, 0.088, 0.01, z + L1);
      break;
    case 'coins':
      coin(b, -0.035, -0.025, 0.055, z + L0, 'coin-a');
      coin(b, 0.035, -0.015, 0.055, z + L1, 'coin-b');
      coin(b, 0.0, 0.035, 0.055, z + L2, 'coin-c');
      break;
    case 'purse':
      shape(b, 'bag', E.purse, [[-0.06, -0.07], [0.06, -0.07], [0.07, -0.02], [0.035, 0.03], [0.05, 0.06], [-0.05, 0.06], [-0.035, 0.03], [-0.07, -0.02]], z + L0);
      line(b, 'cord', E.cord, [[-0.04, 0.03], [0.04, 0.03]], 0.012, z + L1);
      coin(b, 0.0, -0.02, 0.03, z + L1, 'coin');
      break;
    case 'fish':
      shape(b, 'fish', '#8fc3e8', ell(-0.015, 0, 0.085, 0.045, 22), z + L0);
      shape(b, 'tail', '#6a9cc4', [[0.06, 0], [0.115, 0.05], [0.105, 0], [0.115, -0.05]], z + L1);
      spot(b, 'eye', PALETTE.ink, -0.065, 0.012, 0.009, z + L1);
      break;
    case 'apple':
      shape(b, 'apple', PALETTE.red, ell(0, -0.012, 0.074, 0.068, 24), z + L0);
      line(b, 'stalk', PALETTE.trunk, [[0, 0.045], [0.004, 0.07], [0.014, 0.09]], 0.012, z + L1);
      shape(b, 'leaf', PALETTE.leafDark, ell(0.042, 0.078, 0.032, 0.014, 12), z + L1);
      spot(b, 'shine', '#f7a59a', -0.03, 0.012, 0.012, z + L1);
      break;
    case 'wool':
      for (const [x, y, r] of [[-0.04, -0.02, 0.045], [0.03, -0.025, 0.05], [0, 0.03, 0.05], [-0.05, 0.03, 0.035], [0.055, 0.025, 0.035]] as const) spot(b, `w${x}${y}`, '#f6f1e4', x, y, r, z + L0 + (y > 0 ? L1 : 0));
      line(b, 'tie', E.cord, [[-0.06, -0.06], [0.06, -0.06]], 0.01, z + L2);
      break;
    case 'herbs':
      for (let i = 0; i < 5; i++) {
        const a = -0.5 + i * 0.25;
        line(b, `stem${i}`, '#5d8f3a', [[0, -0.07], [Math.sin(a) * 0.07, 0.04]], 0.009, z + L0);
        shape(b, `lf${i}`, PALETTE.leafDark, ell(Math.sin(a) * 0.075, 0.055, 0.02, 0.03, 10), z + L1);
      }
      line(b, 'band', E.cord, [[-0.025, -0.04], [0.025, -0.04]], 0.014, z + L2);
      break;
    case 'honey':
      shape(b, 'jar', '#e9a23a', [[-0.05, -0.07], [0.05, -0.07], [0.06, 0.03], [-0.06, 0.03]], z + L0);
      shape(b, 'lid', '#f2e2c4', rect(-0.055, 0.03, 0.055, 0.06), z + L1);
      for (const [x, y] of [[-0.02, -0.03], [0.02, -0.03], [0, 0.0]] as const) shape(b, `cell${x}${y}`, '#c97a1a', [[x - 0.015, y], [x - 0.008, y + 0.013], [x + 0.008, y + 0.013], [x + 0.015, y], [x + 0.008, y - 0.013], [x - 0.008, y - 0.013]], z + L1);
      break;
    case 'hourglass':
      shape(b, 'frame-t', PALETTE.wood, rect(-0.06, 0.065, 0.06, 0.085), z + L0);
      shape(b, 'frame-b', PALETTE.wood, rect(-0.06, -0.085, 0.06, -0.065), z + L0);
      shape(b, 'glass', '#dff0f8', [[-0.045, 0.065], [0.045, 0.065], [0.006, 0], [0.045, -0.065], [-0.045, -0.065], [-0.006, 0]], z + L0);
      shape(b, 'sand-t', '#e8c25a', [[-0.025, 0.03], [0.025, 0.03], [0.004, 0.004], [-0.004, 0.004]], z + L1);
      shape(b, 'sand-b', '#e8c25a', [[-0.04, -0.065], [0.04, -0.065], [0, -0.03]], z + L1);
      break;
    case 'loaf':
      shape(b, 'loaf', '#e8892a', ell(0, -0.005, 0.1, 0.052, 24), z + L0);
      for (const x of [-0.045, 0, 0.045]) line(b, `score${x}`, '#f8cf8a', [[x - 0.014, -0.022], [x + 0.014, 0.022]], 0.01, z + L1);
      break;
    case 'flour':
      shape(b, 'sack', '#f0e6cc', [[-0.06, -0.075], [0.06, -0.075], [0.07, 0.03], [0.03, 0.06], [-0.03, 0.06], [-0.07, 0.03]], z + L0);
      line(b, 'tie', E.cord, [[-0.035, 0.045], [0.035, 0.045]], 0.012, z + L1);
      shape(b, 'ear', '#d9a520', ell(0, -0.015, 0.015, 0.03, 10), z + L1);
      break;
    case 'chest':
      shape(b, 'box', '#a56a32', rect(-0.08, -0.07, 0.08, 0.02), z + L0);
      shape(b, 'lid', '#8a5428', [[-0.08, 0.02], [0.08, 0.02], [0.07, 0.065], [-0.07, 0.065]], z + L0);
      line(b, 'band', E.gold, [[-0.08, 0.02], [0.08, 0.02]], 0.012, z + L1);
      shape(b, 'lock', E.gold, rect(-0.015, -0.02, 0.015, 0.02), z + L1);
      break;
    case 'star': {
      const pts: P2[] = [];
      for (let i = 0; i < 10; i++) {
        const a = Math.PI / 2 + (i / 10) * Math.PI * 2;
        const r = i % 2 === 0 ? 0.085 : 0.036;
        pts.push([Math.cos(a) * r, Math.sin(a) * r]);
      }
      shape(b, 'star', E.gold, pts, z + L0);
      break;
    }
  }
}

/** The round card's size: half width, half height, the middle's height over the tail's tip. */
export const CARD = { rx: 0.17, ry: 0.16, cy: 0.25, t: 0.008 } as const;

/** A picture on a white card (gold, and self-lit, for a golden harvest) with a short tail, its tip at the origin; drawn both sides. Faces +Z. */
export function cardMesh(pic: CardPicture, golden = false): MeshData {
  return cached(`card:${pic}:${golden}`, () => {
    const { rx, ry, cy, t } = CARD;
    const b = new MeshBuilder({ ink: `lights-card-${pic}${golden ? '-gold' : ''}` });
    b.setPattern(golden ? PATTERN.glow : PATTERN.none);
    b.setInk('card').setColor(golden ? '#ffd76a' : PALETTE.white);
    balloon(b, { rx, ry, cy, t, left: -Math.PI / 2 - 0.16, right: -Math.PI / 2 + 0.16, tipX: 0, bow: 0, segments: 40 });
    for (const back of [0, Math.PI]) {
      b.at([Math.cos(back), 0, -Math.sin(back), 0, 0, 1, 0, 0, Math.sin(back), 0, Math.cos(back), 0, 0, 0, 0, 1], () => b.at(translation(0, cy, t + 0.004), () => drawCard(b, pic, 0)));
    }
    return b.build();
  });
}

// ──────────────────────────────────────────────────────── purse markers ──

/**
 * The marker over a purse worth collecting, read from the whole-island view: a big gold coin with a
 * stamped crown, ringed in white so it stands off any roof, facing +Z (turned to the camera by whoever
 * draws it), its middle at the origin, about 0.3 across. Drawn on both faces.
 */
export function markerMesh(): MeshData {
  return cached('marker', () => {
    const b = new MeshBuilder({ ink: 'lights-marker' });
    b.setPattern(PATTERN.none);
    const t = 0.012;
    const ring = ell(0, 0, 0.17, 0.17, 28);
    // The white halo: a disc with a rim, both faces.
    b.setInk('halo').setColor(PALETTE.white);
    b.polygon(ring.map(([x, y]): Vec3 => [x, y, t]));
    b.polygon([...ring].reverse().map(([x, y]): Vec3 => [x, y, -t]));
    for (let i = 0; i < ring.length; i++) {
      const p = ring[i]!, q = ring[(i + 1) % ring.length]!;
      const n0: Vec3 = [p[0] / 0.17, p[1] / 0.17, 0], n1: Vec3 = [q[0] / 0.17, q[1] / 0.17, 0];
      b.quad([p[0], p[1], -t], [q[0], q[1], -t], [q[0], q[1], t], [p[0], p[1], t], { normals: [n0, n1, n1, n0] });
    }
    for (const side of [1, -1]) {
      const z = side * (t + 0.002);
      const face = (fn: () => void): void => {
        if (side > 0) fn();
        else b.at([-1, 0, 0, 0, 0, 1, 0, 0, 0, 0, -1, 0, 0, 0, 0, 1], fn);
      };
      face(() => {
        // Self-lit, so the town's money still shows at night (a lantern's glow).
        b.setPattern(PATTERN.glow);
        shape(b, `coin${side}`, E.gold, ell(0, 0, 0.135, 0.135, 26), Math.abs(z));
        b.setPattern(PATTERN.none);
        line(b, `rim${side}`, E.goldDark, [...ell(0, 0, 0.105, 0.105, 24), [0.105, 0]], 0.014, Math.abs(z) + L1);
        // A little crown stamped in the middle.
        shape(b, `crown${side}`, E.goldDark, [[-0.055, -0.035], [0.055, -0.035], [0.06, 0.03], [0.03, 0.0], [0, 0.045], [-0.03, 0.0], [-0.06, 0.03]], Math.abs(z) + L1);
        spot(b, `shine${side}`, '#fff3c4', -0.06, 0.06, 0.018, Math.abs(z) + L2);
      });
    }
    return b.build();
  });
}

// ──────────────────────────────────────────────────────────── the festival ──

const FLAG_COLOURS = (): string[] => [PALETTE.red, PALETTE.yellow, RAMPS.roof[1]!, PALETTE.white, PALETTE.pink, RAMPS.roof[3]!];

/**
 * A string of bunting `len` long along +z between two poles `high` tall (their feet at y = 0, at z = 0
 * and z = len): a sagging line with big pennants in the festival colours, made to read from the whole
 * island. `poles`: 0 none, 1 the first only, 2 both (strings in a row share their poles).
 */
export function garlandMesh(len: number, high: number, poles: 0 | 1 | 2 = 2): MeshData {
  const L = Math.max(1, Math.round(len * 2) / 2);
  return cached(`garland:${L}:${high}:${poles}`, () => {
    const b = new MeshBuilder({ ink: `lights-garland-${L}` });
    b.setPattern(PATTERN.none);
    if (poles > 0) {
      b.setInk('poles').setColor(PALETTE.wood).setPattern(PATTERN.planks);
      for (const z of poles === 2 ? [0, L] : [0]) {
        b.at(translation(0, 0, z), () => b.lathe([[0.05, 0], [0.04, high], [0.07, high + 0.04], [0, high + 0.1]], { segments: 6, smooth: false }));
      }
      b.setPattern(PATTERN.none);
    }
    const sag = Math.min(0.6, L * 0.08);
    const yAt = (z: number): number => high - 0.04 - sag * 4 * (z / L) * (1 - z / L);
    // The line.
    b.setInk('line').setColor(RAMPS.wood[7]!);
    const n = Math.max(4, Math.ceil(L / 0.5));
    for (let i = 0; i < n; i++) {
      const z0 = (i / n) * L, z1 = ((i + 1) / n) * L;
      b.box([-0.012, yAt(z0) - 0.012, z0], [0.012, yAt(z0) + 0.012, z1]);
    }
    // Pennants hanging from it, both faces.
    const colours = FLAG_COLOURS();
    const step = 0.42;
    for (let k = 0, z = 0.3; z < L - 0.2; z += step, k++) {
      const y = yAt(z);
      b.setInk(`flag${k % 6}`).setColor(colours[k % colours.length]!);
      const a: Vec3 = [0, y, z - 0.15], c: Vec3 = [0, y, z + 0.15], d: Vec3 = [0, y - 0.36, z];
      b.tri(a, d, c);
      b.tri(c, d, a);
    }
    return b.build();
  });
}

/** A scrap of confetti, 0.09 square, both faces, in one of the festival colours. */
export function confettiMesh(colour: number): MeshData {
  const c = FLAG_COLOURS()[colour % 6]!;
  return cached(`confetti:${colour % 6}`, () => {
    const b = new MeshBuilder({ ink: `lights-confetti-${colour % 6}` });
    b.setPattern(PATTERN.none).setInk('bit').setColor(c);
    const pts: Vec3[] = [[-0.045, -0.045, 0], [0.045, -0.045, 0], [0.045, 0.045, 0], [-0.045, 0.045, 0]];
    b.polygon(pts);
    b.polygon([...pts].reverse());
    return b.build();
  });
}



// ────────────────────────────────────────────────────────────── discovery ──

/** A big five-pointed gold star, self-lit, rimmed darker, about 0.36 across, both faces, facing +Z. */
export function starMesh(): MeshData {
  return cached('star', () => {
    const b = new MeshBuilder({ ink: 'lights-star' });
    const pts = (r0: number, r1: number): P2[] => {
      const out: P2[] = [];
      for (let i = 0; i < 10; i++) {
        const a = Math.PI / 2 + (i / 10) * Math.PI * 2;
        const r = i % 2 === 0 ? r0 : r1;
        out.push([Math.cos(a) * r, Math.sin(a) * r]);
      }
      return out;
    };
    for (const side of [1, -1]) {
      const face = (fn: () => void): void => {
        if (side > 0) fn();
        else b.at([-1, 0, 0, 0, 0, 1, 0, 0, 0, 0, -1, 0, 0, 0, 0, 1], fn);
      };
      face(() => {
        b.setPattern(PATTERN.glow);
        shape(b, `rim${side}`, E.goldDark, pts(0.18, 0.08), 0.004);
        shape(b, `star${side}`, E.gold, pts(0.15, 0.065), 0.008);
        b.setPattern(PATTERN.none);
        spot(b, `shine${side}`, '#fff3c4', -0.03, 0.04, 0.02, 0.011);
      });
    }
    return b.build();
  });
}

// ─────────────────────────────────────────────────────────────── the mood ──

/**
 * One shutter: a board of planks with a Z brace, 0.15 wide and 0.4 tall, hinged on its left edge at the
 * origin (it covers x 0 → 0.15, y 0 → 0.4), facing +Z, both faces. Closed, two of them meet over a window.
 */
export function shutterMesh(): MeshData {
  return cached('shutter', () => {
    const b = new MeshBuilder({ ink: 'lights-shutter' });
    b.setInk('board').setColor(RAMPS.wood[4]!).setPattern(PATTERN.planks);
    b.box([0.004, 0, -0.012], [0.15, 0.4, 0.012]);
    b.setInk('brace').setColor(RAMPS.wood[6]!).setPattern(PATTERN.none);
    for (const z of [0.014, -0.014]) {
      b.box([0.01, 0.06, z - 0.004], [0.145, 0.09, z + 0.004]);
      b.box([0.01, 0.31, z - 0.004], [0.145, 0.34, z + 0.004]);
      // The diagonal, as a thin quad from low hinge-side to high far-side.
      b.quad([0.02, 0.09, z], [0.14, 0.31, z], [0.12, 0.31, z], [0.02, 0.12, z]);
      b.quad([0.02, 0.12, z], [0.12, 0.31, z], [0.14, 0.31, z], [0.02, 0.09, z]);
    }
    return b.build();
  });
}
