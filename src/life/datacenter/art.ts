// The data center's moving things (L76), as meshes; datacenter.system.ts places them. Pure, apart from
// the placards' lettering, which is set with the browser's own type (see `lettering`) so a slogan can be
// in any of the game's languages; where there is no canvas (tests) a placard is blank.
//
//   placardMesh   a protester's sign on its stick, held at the origin: a picture, or a slogan
//   tomatoMesh    what is thrown, and splatMesh what it leaves on the wall
//   bottleMesh    the bottle of spirits (the rag's flame is the game's own flameMesh)
//   robotBody, robotHead   the little security robot; beamMesh its laser (and, thin, the line it looks about with)
//   sootMesh      a zapped person's two white eyes and hair on end, drawn over their blackened figure
//   captchaMesh   the robot's "I'm not a robot" box, unticked and ticked
//   rotorMesh     a roof cooler's fan; lampMesh the door's warning lamp, lit; pilotsMesh rack lamps blinking

import { rotationY } from '@/core/mat4';
import { airborne } from '@/gen/airborne';
import { MeshBuilder, PATTERN, type MeshData } from '@/gen/mesh';
import { smoothBall } from '@/gen/soft';
import { ball } from '@/parts/actors/kit';
import { mixColor } from '@/parts/ground/kit';
import { BAY, cloudShape, fanRotor, LAMPS } from '@/parts/monuments/server-hall';
import { balloon, dot, stroke } from '@/parts/people/balloon';
import { DAMAGE_COLORS } from '@/style/damage';
import { PALETTE } from '@/style/palette';

const AIR = airborne(PATTERN.none);
const AIR_GLOW = airborne(PATTERN.glow);

/** A placard's board: how wide, how tall, how thick; how far above the grip its foot is; the stick's reach below the grip. */
export const PLACARD = { w: 0.38, h: 0.26, t: 0.012, foot: 0.17, below: 0.07 } as const;

/** What a sign says: a picture, or a slogan as the player reads it (already through t()). */
export type Placard = { picture: 'no-cloud' | 'drop' | 'no-robot' } | { slogan: string };

/**
 * Rectangles (x0, y0, x1, y1 in 0–1 of a board `aspect` wide for 1 tall, y up) that letter `text` in bold,
 * fitted to the board on one to three lines. Null where there is no canvas to set type with.
 */
export function lettering(text: string, aspect: number): [number, number, number, number][] | null {
  const Canvas = (globalThis as { OffscreenCanvas?: new (w: number, h: number) => OffscreenCanvas }).OffscreenCanvas;
  if (!Canvas) return null;
  const H = 84, W = Math.round(H * aspect);
  let g: OffscreenCanvasRenderingContext2D | null = null;
  try {
    g = new Canvas(W, H).getContext('2d', { willReadFrequently: true });
  } catch {
    return null;
  }
  if (!g) return null;
  const font = (px: number): string => `900 ${px}px ui-rounded, 'SF Pro Rounded', 'Arial Rounded MT Bold', 'PingFang SC', 'Hiragino Sans', 'Apple SD Gothic Neo', 'Microsoft YaHei', 'Malgun Gothic', system-ui, sans-serif`;
  const words = text.split(/\s+/).filter(Boolean);
  // The best of one, two or three lines: the one that lets the letters be biggest.
  let best: { lines: string[]; px: number } | null = null;
  for (let n = 1; n <= Math.min(3, words.length); n++) {
    for (const lines of partitions(words, n)) {
      g.font = font(100);
      const widest = Math.max(...lines.map((l) => g!.measureText(l).width));
      const px = Math.min((H * 0.92) / n / 1.08, (W * 0.9 * 100) / widest);
      if (!best || px > best.px) best = { lines, px };
    }
  }
  if (!best) return [];
  g.clearRect(0, 0, W, H);
  g.font = font(best.px);
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.fillStyle = '#000';
  const lh = best.px * 1.08, top = (H - lh * best.lines.length) / 2;
  best.lines.forEach((l, i) => g!.fillText(l, W / 2, top + lh * (i + 0.5) + best!.px * 0.04));
  const data = g.getImageData(0, 0, W, H).data;
  // Runs of ink along each row, joined down the rows where the same run repeats.
  const out: [number, number, number, number][] = [];
  let open = new Map<number, number>();
  for (let y = 0; y <= H; y++) {
    const now = new Map<number, number>();
    if (y < H) {
      let x = 0;
      while (x < W) {
        while (x < W && data[(y * W + x) * 4 + 3]! < 110) x++;
        const x0 = x;
        while (x < W && data[(y * W + x) * 4 + 3]! >= 110) x++;
        if (x > x0) now.set(x0 * 4096 + x, open.get(x0 * 4096 + x) ?? y);
      }
    }
    for (const [k, y0] of open) {
      if (now.has(k)) continue;
      out.push([Math.floor(k / 4096) / W, 1 - y / H, (k % 4096) / W, 1 - y0 / H]);
    }
    open = now;
  }
  return out;
}

/** Every way to break `words` into `n` runs, in order (they are few: a slogan is a handful of words). */
function partitions(words: readonly string[], n: number): string[][] {
  if (n === 1) return [[words.join(' ')]];
  const out: string[][] = [];
  for (let i = 1; i <= words.length - (n - 1); i++) {
    for (const rest of partitions(words.slice(i), n - 1)) out.push([words.slice(0, i).join(' '), ...rest]);
  }
  return out;
}

/** A red ring with a bar through it (no entry), `r` across, at depth z: over the thing objected to. */
function barred(b: MeshBuilder, x: number, y: number, r: number, z: number): void {
  b.setColor(PALETTE.red);
  const n = 20, w = r * 0.2;
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2, c = ((i + 1) / n) * Math.PI * 2;
    b.quad(
      [x + Math.cos(a) * (r - w), y + Math.sin(a) * (r - w), z],
      [x + Math.cos(a) * r, y + Math.sin(a) * r, z],
      [x + Math.cos(c) * r, y + Math.sin(c) * r, z],
      [x + Math.cos(c) * (r - w), y + Math.sin(c) * (r - w), z],
    );
  }
  const k = (r - w * 0.5) * Math.SQRT1_2;
  stroke(b, [[x - k, y + k], [x + k, y - k]], w, z);
}

const placards = new Map<string, MeshData>();
/**
 * A sign on its stick, upright in its XY plane and painted on both faces; the origin is where the hand
 * holds the stick. `tint` picks the card.
 */
export function placardMesh(p: Placard, tint: number): MeshData {
  const key = `${'picture' in p ? p.picture : p.slogan}|${tint % 3}`;
  let m = placards.get(key);
  if (m) return m;
  const { w, h, t, foot, below } = PLACARD;
  const b = new MeshBuilder({ ink: `placard-${key}` });
  b.setPattern(PATTERN.none);
  b.setInk('stick').setColor(PALETTE.wood);
  b.box([-0.012, -below, -0.01], [0.012, foot + h * 0.7, 0.01]);
  const card = [PALETTE.white, PALETTE.yellow, PALETTE.paper][tint % 3]!;
  b.setInk('card').setColor(card);
  b.box([-w / 2, foot, 0.01], [w / 2, foot + h, 0.01 + t]);
  const cy = foot + h / 2, zf = 0.01 + t + 0.002;
  const paint = (draw: (z: number) => void): void => {
    // The front, and the back (about the card's own middle plane, so it reads the right way round from behind).
    draw(zf);
    b.at([-1, 0, 0, 0, 0, 1, 0, 0, 0, 0, -1, 0, 0, 0, 0.02 + t, 1], () => draw(zf));
  };
  b.setInk('paint');
  if ('picture' in p) {
    if (p.picture === 'no-cloud') {
      paint((z) => {
        b.setColor(PALETTE.glass);
        cloudShape(b, 0, cy - 0.012, 0.27, z);
        barred(b, 0, cy, h * 0.43, z + 0.002);
      });
    } else if (p.picture === 'no-robot') {
      paint((z) => {
        // A square head, two eyes, an aerial.
        b.setColor(PALETTE.metal);
        b.quad([-0.055, cy - 0.06, z], [0.055, cy - 0.06, z], [0.055, cy + 0.035, z], [-0.055, cy + 0.035, z]);
        stroke(b, [[0, cy + 0.035], [0, cy + 0.07]], 0.014, z);
        dot(b, 0, cy + 0.075, 0.014, z, 8);
        b.setColor(PALETTE.white);
        dot(b, -0.026, cy - 0.005, 0.016, z + 0.001, 8);
        dot(b, 0.026, cy - 0.005, 0.016, z + 0.001, 8);
        barred(b, 0, cy, h * 0.43, z + 0.002);
      });
    } else {
      paint((z) => {
        // A drop of water, and what is left of it.
        b.setColor(PALETTE.glass);
        dot(b, 0, cy - 0.025, 0.06, z, 14);
        b.polygon([[-0.052, cy + 0.005, z], [0.052, cy + 0.005, z], [0, cy + 0.1, z]]);
        b.setColor(PALETTE.white);
        dot(b, -0.02, cy - 0.03, 0.017, z + 0.001, 8);
      });
    }
  } else {
    const ink = tint % 3 === 1 ? PALETTE.redDark : PALETTE.ink;
    const rects = lettering(p.slogan, (w - 0.03) / (h - 0.03));
    if (rects) {
      paint((z) => {
        b.setColor(ink);
        const x0 = -w / 2 + 0.015, y0 = foot + 0.015, sx = w - 0.03, sy = h - 0.03;
        for (const [a, c, d, e] of rects) b.quad([x0 + a * sx, y0 + c * sy, z], [x0 + d * sx, y0 + c * sy, z], [x0 + d * sx, y0 + e * sy, z], [x0 + a * sx, y0 + e * sy, z]);
      });
    }
  }
  placards.set(key, (m = b.build()));
  return m;
}

let tomato: MeshData | null = null;
/** A tomato, about 0.09 across, centred on the origin. In the air: it throws no shade. */
export function tomatoMesh(): MeshData {
  if (tomato) return tomato;
  const b = new MeshBuilder({ ink: 'dc-tomato' });
  b.setPattern(AIR).setInk('tomato').setColor(PALETTE.red);
  ball(b, 0, 0, 0, 0.046, 0.04, 0.046, 8, 5);
  b.setColor(PALETTE.leafDark);
  for (let i = 0; i < 4; i++) b.at(rotationY((i * Math.PI) / 2), () => b.tri([0, 0.04, 0], [0.03, 0.038, 0.012], [0.03, 0.038, -0.012]));
  return (tomato = b.build());
}

const splats = new Map<number, MeshData>();
/** What a tomato leaves on a wall: a red star of juice with a run or two down from it. Flat in XY facing +Z, about 0.2 across. */
export function splatMesh(look: number): MeshData {
  let m = splats.get(look % 3);
  if (m) return m;
  const b = new MeshBuilder({ ink: `dc-splat${look % 3}` });
  b.setPattern(AIR).setInk('splat').setColor(PALETTE.red);
  // A round smack of juice, drops flung out round it, and a run or two down the wall.
  dot(b, 0, 0, 0.058, 0, 14);
  for (let i = 0; i < 7; i++) {
    const a = (i / 7) * Math.PI * 2 + look * 0.9, far = 0.075 + 0.028 * ((i * 3 + look) % 3), r = 0.014 + 0.007 * ((i + look) % 3);
    dot(b, Math.cos(a) * far, Math.sin(a) * far * 0.9, r, 0, 8);
    if (i % 2 === 0) stroke(b, [[Math.cos(a) * 0.04, Math.sin(a) * 0.04], [Math.cos(a) * far, Math.sin(a) * far * 0.9]], 0.016, 0);
  }
  for (const [x, len] of [[-0.028, 0.13], [0.03, 0.08 + 0.03 * (look % 3)]] as const) {
    stroke(b, [[x, 0], [x, -len]], 0.02, 0);
    dot(b, x, -len, 0.015, 0, 8);
  }
  b.setColor(PALETTE.redDark);
  dot(b, 0.006, 0.006, 0.028, 0.001, 10);
  splats.set(look % 3, (m = b.build()));
  return m;
}

let bottle: MeshData | null = null;
/** The bottle: green glass, a rag in its neck. Upright, its foot at the origin; the rag's tip is at BOTTLE_TIP. */
export function bottleMesh(): MeshData {
  if (bottle) return bottle;
  const b = new MeshBuilder({ ink: 'dc-bottle' });
  b.setPattern(AIR).setInk('bottle').setColor(PALETTE.leafDark);
  b.lathe([[0, 0], [0.03, 0], [0.032, 0.07], [0.013, 0.1], [0.013, 0.135], [0, 0.135]], { segments: 8 });
  b.setColor(PALETTE.white);
  b.lathe([[0.011, 0.13], [0.014, 0.165], [0, 0.175]], { segments: 6 });
  return (bottle = b.build());
}
export const BOTTLE_TIP = 0.17;

/** The robot: how tall its neck stands (where the head turns), and where the eye is on the head. */
export const ROBOT = { neck: 0.215, eye: [0, 0.055, 0.075] as const, height: 0.36, scale: 1.3 } as const;

let robotB: MeshData | null = null;
/** The robot's body: a white box of a chassis on two dark tracks, the cloud on its chest. Feet at the origin, facing +Z. */
export function robotBody(): MeshData {
  if (robotB) return robotB;
  const b = new MeshBuilder({ ink: 'dc-robot' });
  b.setPattern(PATTERN.none);
  b.setInk('tracks').setColor(PALETTE.metal);
  for (const sx of [-1, 1]) {
    b.box([sx * 0.1 - 0.028, 0.012, -0.085], [sx * 0.1 + 0.028, 0.062, 0.085]);
    for (const z of [-0.085, 0.085]) b.at([1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, sx * 0.1, 0.037, z, 1], () => b.at([0, 1, 0, 0, -1, 0, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1], () => b.lathe([[0.037, -0.028], [0.037, 0.028]], { segments: 10, capBottom: true })));
  }
  b.setInk('chassis').setColor(PALETTE.white);
  b.box([-0.078, 0.04, -0.07], [0.078, 0.19, 0.07]);
  b.setColor(PALETTE.stoneShade);
  b.box([-0.085, 0.03, -0.076], [0.085, 0.07, 0.076]);
  b.box([-0.03, 0.19, -0.03], [0.03, ROBOT.neck, 0.03], { skip: ['bottom', 'top'] });
  b.setColor(PALETTE.glass);
  cloudShape(b, 0, 0.135, 0.1, 0.0715);
  return (robotB = b.build());
}

let robotH: MeshData | null = null;
/** The robot's head: a pale box with a dark visor, one red eye in it, an aerial with a yellow bob. Its neck at the origin, facing +Z. */
export function robotHead(): MeshData {
  if (robotH) return robotH;
  const b = new MeshBuilder({ ink: 'dc-robot-head' });
  b.setPattern(PATTERN.none);
  b.setInk('head').setColor(PALETTE.white);
  b.box([-0.085, 0, -0.065], [0.085, 0.11, 0.07]);
  b.setColor(PALETTE.metal);
  b.quad([-0.07, 0.025, 0.0715], [0.07, 0.025, 0.0715], [0.07, 0.085, 0.0715], [-0.07, 0.085, 0.0715]);
  b.setColor(PALETTE.red).setPattern(PATTERN.glow);
  dot(b, ROBOT.eye[0], ROBOT.eye[1], 0.024, 0.073, 10);
  b.setPattern(PATTERN.none).setColor(PALETTE.metal);
  b.box([0.045, 0.11, -0.006], [0.057, 0.19, 0.006], { skip: ['bottom'] });
  b.setColor(PALETTE.yellow);
  smoothBall(b, 0.051, 0.2, 0, 0.02, 0.02, 0.02, 6, 4);
  return (robotH = b.build());
}

let beam: MeshData | null = null;
/**
 * The laser, as a ribbon of light the system turns to face the reader: one unit long along +Z from the
 * origin, one unit wide across X, flat, facing +Y (and −Y). A white-hot core down the middle, light red
 * either side of it, rounded off at both ends; one shape to the pen (the colours are not outlined apart).
 */
export function beamMesh(): MeshData {
  if (beam) return beam;
  const b = new MeshBuilder({ ink: 'dc-beam' });
  const glow = mixColor(PALETTE.red, PALETTE.white, 0.42);
  b.setPattern(AIR_GLOW).setInk('beam');
  // Three strips side by side in one plane (never one laid over another: two sheets that close flicker
  // into stripes), drawn on both faces; and a blunt round nose of the red at each end.
  const strip = (x0: number, x1: number): void => {
    b.quad([x0, 0, 1], [x1, 0, 1], [x1, 0, 0], [x0, 0, 0]);
    b.quad([x0, 0, 0], [x1, 0, 0], [x1, 0, 1], [x0, 0, 1]);
  };
  const nose = (z: number, sign: number): void => {
    const pts: [number, number, number][] = [];
    const n = 6;
    for (let i = 0; i <= n; i++) {
      const a = (i / n) * Math.PI;
      pts.push([Math.cos(a) * 0.5 * sign, 0, z + Math.sin(a) * 0.01 * sign]);
    }
    b.polygon(pts);
    b.polygon([...pts].reverse());
  };
  b.setColor(glow);
  strip(-0.5, -0.22);
  strip(0.22, 0.5);
  nose(1, 1);
  nose(0, -1);
  b.setColor(PALETTE.white);
  strip(-0.22, 0.22);
  return (beam = b.build());
}

let soot: MeshData | null = null;
/**
 * What shows on somebody the laser has blackened, in the figure's own units over the body piece (head centre
 * at `headY`, radius `r`): two white eyes with a dot each, and the hair standing on end.
 */
export function sootMesh(headY: number, r: number): MeshData {
  if (soot) return soot;
  const b = new MeshBuilder({ ink: 'dc-soot' });
  b.setPattern(PATTERN.none);
  b.setInk('hair').setColor(DAMAGE_COLORS.charDeep);
  for (let i = 0; i < 5; i++) {
    const a = ((i - 2) / 2) * 0.9;
    const bx = Math.sin(a) * r * 0.75, by = headY + Math.cos(a) * r * 0.75;
    const tx = Math.sin(a) * r * 1.75, ty = headY + Math.cos(a) * r * 1.75;
    b.tri([bx - 0.012, by, 0], [bx + 0.012, by, 0], [tx, ty, 0]);
    b.tri([bx + 0.012, by, 0], [bx - 0.012, by, 0], [tx, ty, 0]);
    b.tri([bx, by, -0.012], [bx, by, 0.012], [tx, ty, 0]);
    b.tri([bx, by, 0.012], [bx, by, -0.012], [tx, ty, 0]);
  }
  b.setInk('eyes').setColor(PALETTE.white);
  for (const sx of [-1, 1]) {
    b.at([1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, sx * r * 0.36, headY + r * 0.1, r * 0.88, 1], () => {
      b.setColor(PALETTE.white);
      dot(b, 0, 0, r * 0.3, 0, 8);
      b.setColor(PALETTE.ink);
      dot(b, 0, 0, r * 0.1, 0.002, 6);
    });
  }
  return (soot = b.build());
}

const captchas: (MeshData | null)[] = [null, null];
/**
 * The robot's balloon: a little box to tick and a cloud beside it ("I'm not a robot"). `ticked`: it has ticked
 * it. Flat in XY facing +Z, lettered on the back too; the tail's tip at the origin.
 */
export function captchaMesh(ticked: boolean): MeshData {
  const k = ticked ? 1 : 0;
  if (captchas[k]) return captchas[k]!;
  const b = new MeshBuilder({ ink: `dc-captcha${k}` });
  const rx = 0.15, ry = 0.085, cy = 0.17, t = 0.008;
  b.setPattern(AIR).setInk('balloon').setColor(PALETTE.white);
  balloon(b, { rx, ry, cy, t, segments: 30, tipX: -0.03, bow: 0.015 });
  b.setInk('box');
  for (const side of [0, Math.PI]) {
    b.at(rotationY(side), () => {
      const z = t + 0.002, s = 0.042, x = -0.07;
      b.setColor(PALETTE.ink);
      stroke(b, [[x - s, cy - s], [x + s, cy - s], [x + s, cy + s], [x - s, cy + s], [x - s, cy - s]], 0.012, z);
      if (ticked) {
        b.setColor(PALETTE.leafDark);
        stroke(b, [[x - 0.03, cy], [x - 0.006, cy - 0.028], [x + 0.045, cy + 0.045]], 0.02, z + 0.001);
      }
      // A little robot face: it is, of course.
      b.setColor(PALETTE.metal);
      b.quad([0.03, cy - 0.04, z], [0.105, cy - 0.04, z], [0.105, cy + 0.03, z], [0.03, cy + 0.03, z]);
      stroke(b, [[0.0675, cy + 0.03], [0.0675, cy + 0.055]], 0.01, z);
      b.setColor(PALETTE.red);
      dot(b, 0.0675, cy - 0.005, 0.014, z + 0.001, 8);
    });
  }
  return (captchas[k] = b.build());
}

let rotor: MeshData | null = null;
/** A cooler's fan, flat about the origin (turned about Y). In the air: turning it never redraws the ground's shade. */
export function rotorMesh(): MeshData {
  if (rotor) return rotor;
  const b = new MeshBuilder({ ink: 'dc-rotor' });
  fanRotor(b, 'r');
  const m = b.build();
  for (let i = 0; i < m.pattern.length; i++) m.pattern[i] = (m.pattern[i]! | 128) as number;
  return (rotor = m);
}

let lamp: MeshData | null = null;
/** The door's warning lamp, lit: a red dome that shines, centred on the origin, with a flat halo. */
export function lampMesh(): MeshData {
  if (lamp) return lamp;
  const b = new MeshBuilder({ ink: 'dc-lamp' });
  b.setPattern(AIR_GLOW).setInk('lamp').setColor(PALETTE.red);
  ball(b, 0, 0, 0, 0.044, 0.048, 0.044, 8, 5);
  return (lamp = b.build());
}

const pilots = new Map<number, MeshData>();
/**
 * A few of the rack lamps behind the open door, lit in other colours: laid over the baked ones and swapped
 * a few times a second, so the racks blink. In the bay's frame (the door's foot at the origin, +Z out).
 */
export function pilotsMesh(look: number): MeshData {
  let m = pilots.get(look % 3);
  if (m) return m;
  const b = new MeshBuilder({ ink: `dc-pilots${look % 3}` });
  b.setPattern(AIR_GLOW).setInk('pilots');
  const pitch = 0.094, unit = 0.06;
  for (let i = 0; i < 5; i++) {
    for (const sx of [-1, 1]) {
      const k = i * 2 + (sx > 0 ? 1 : 0);
      if ((k * 7 + look * 3) % 3 !== 0) continue;
      b.setColor(LAMPS[(k + look * 2) % LAMPS.length] === PALETTE.leaf ? PALETTE.yellow : PALETTE.leaf);
      const y = BAY.sill + 0.04 + i * pitch + unit / 2, lx = sx * 0.2 - sx * 0.06, s = 0.017;
      b.quad([lx - s, y - s, 0.019], [lx + s, y - s, 0.019], [lx + s, y + s, 0.019], [lx - s, y + s, 0.019]);
    }
  }
  pilots.set(look % 3, (m = b.build()));
  return m;
}
