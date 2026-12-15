// Empire's Cannon (design 7; pieces owner): its look and its firing. Read inside build/update, never
// at module load, so the tuning panel redraws it.

import { defineStyle } from '@/core/style';

export const CANNON = defineStyle(
  'cannon',
  {
    // ── the look (src/gen/cannon) ──
    /** The gun's bronze: a warm gold a step darker than the yellow accent, so it stands off the paper and the red carriage. */
    bronze: '#d2a24c',
    /** The whole gun's size against a real one's: drawn a little large, so it reads from the default view. */
    scale: 1.22,
    /** Length of the barrel, breech knob to muzzle. */
    barrel: 0.62,
    /** Radius at the breech; the chase tapers to about 70% of it and swells again at the muzzle. */
    bore: 0.072,
    /** Height of the trunnions (the barrel's pivot) over the floor. */
    trunnionY: 0.25,
    /** The muzzle's rise, radians. */
    elevation: 0.12,
    /** Radius of the two wheels. */
    wheel: 0.15,
    /** Radius of a ball in the pile beside the gun. */
    ball: 0.048,

    // ── firing (src/life/cannon/guns.ts, design 6.6 and 7) ──
    /** Squares from the gun within which a raid's longship is fired on (design 7 says 12; 16 lets guns about the town reach a ship coming in, not only once it is beached). */
    range: 16,
    /** Seconds between a crewed gun's shots. */
    reload: 6,
    /** Chance a crewed gun's shot hits. */
    hit: 0.35,
    /** Seconds a ball is in the air at full range (shorter shots are quicker). */
    flight: 1.6,
    /** How high a ball's arc rises over the straight line at full range, in world units. */
    arc: 2.4,
    /** Seconds the gunner takes to run to the gun before the first shot. */
    muster: 2.5,
    /** How far back the gun jumps when it fires, and seconds to run back out. */
    recoil: 0.16,
    runOut: 1.2,
    /** Most guns firing at once, by device: a phone, a laptop, a desktop. */
    gunsPhone: 2,
    gunsLaptop: 4,
    gunsDesktop: 8,
    /** Smoke puffs per shot at full quality (half at the rough levels). */
    puffs: 6,
    /** Seconds the smoke takes to clear. */
    smokeLife: 2.6,
  },
  {
    scale: [0.8, 1.5, 0.01],
    barrel: [0.4, 0.8, 0.01],
    bore: [0.04, 0.1, 0.002],
    trunnionY: [0.15, 0.35, 0.01],
    elevation: [0, 0.5, 0.01],
    wheel: [0.08, 0.22, 0.005],
    ball: [0.02, 0.08, 0.002],
    range: [4, 20, 1],
    reload: [1, 15, 0.5],
    hit: [0, 1, 0.05],
    flight: [0.4, 4, 0.1],
    arc: [0, 6, 0.1],
    muster: [0, 8, 0.5],
    recoil: [0, 0.4, 0.01],
    runOut: [0.2, 4, 0.1],
    gunsPhone: [0, 8, 1],
    gunsLaptop: [0, 12, 1],
    gunsDesktop: [0, 16, 1],
    puffs: [1, 12, 1],
    smokeLife: [0.5, 6, 0.1],
  },
);
