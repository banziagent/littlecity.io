// The drawn things of a cannon firing (design 7; pieces owner): the ball in the air and the flash
// at the muzzle. Smoke is the town's own puff (src/parts/actors/puff.part.ts), the splash the
// mischief's spout (src/life/mischief/meshes.ts). Built once, shared.

import { airborne } from '@/gen/airborne';
import { MeshBuilder, PATTERN, type MeshData } from '@/gen/mesh';
import { smoothBall } from '@/gen/soft';
import { DAMAGE_COLORS } from '@/style/damage';
import { PALETTE } from '@/style/palette';

let ball: MeshData | null = null;
/** A cannon ball in flight: an iron ball, drawn a little large so its arc reads from the default view. */
export function cannonBallMesh(): MeshData {
  if (ball) return ball;
  const b = new MeshBuilder({ ink: 'cannon-ball' });
  b.setColor(PALETTE.metal).setPattern(airborne(PATTERN.metal)).setInk('ball');
  smoothBall(b, 0, 0, 0, 0.085, 0.085, 0.085, 10, 6);
  return (ball = b.build());
}

let flash: MeshData | null = null;
/** The flash at the muzzle: a bright self-lit burst along +Z, about 0.5 long. */
export function muzzleFlashMesh(): MeshData {
  if (flash) return flash;
  const b = new MeshBuilder({ ink: 'cannon-flash' });
  b.setPattern(airborne(PATTERN.glow)).setInk('flash');
  b.setColor(DAMAGE_COLORS.flameTip);
  smoothBall(b, 0, 0, 0.14, 0.13, 0.13, 0.2, 10, 5);
  b.setColor(PALETTE.yellow);
  smoothBall(b, 0, 0, 0.3, 0.08, 0.08, 0.16, 8, 4);
  return (flash = b.build());
}

let ring: MeshData | null = null;
/**
 * Where the player's ball will come down: a white ring lying on the water, 1.5 across, and a little
 * white pin standing in it so it still reads when the eye looks along the water at it.
 */
export function aimRingMesh(): MeshData {
  if (ring) return ring;
  const b = new MeshBuilder({ ink: 'cannon-aim' });
  b.setColor(PALETTE.foam).setPattern(airborne(PATTERN.none)).setInk('ring');
  b.lathe([[0.75, 0], [0.56, 0]], { segments: 24 });
  b.setInk('pin');
  b.lathe([[0.07, 0], [0.05, 0.22], [0, 0.4]], { segments: 8 });
  return (ring = b.build());
}
