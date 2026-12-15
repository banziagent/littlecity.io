// Empire's Flag (design 7; pieces owner): the tall flagstaff that says an island is the empire's.
// Read inside build, never at module load, so the tuning panel redraws it.

import { defineStyle } from '@/core/style';

export const FLAG = defineStyle(
  'flag',
  {
    /** The pole's height over its foot: well over a two-storey house's roof, so an island reads as yours from across the sea. */
    pole: 2.9,
    /** The banner: its depth at the pole (hoist) and its length (fly), both in world units. */
    hoist: 0.62,
    fly: 1.3,
    /** How deep the swallow tail is cut, as a share of the fly. */
    tail: 0.22,
    /** How far the free end moves with the wind (0–1; the pole end never moves). */
    sway: 1,
    /**
     * The banner's colour for each palette index of the empire's colour (the first house's wall,
     * RAMPS.wall): the same hue, strong enough to read as cloth against the sky and the paper.
     */
    cloth: ['#f0bd3c', '#8f78d6', '#e56b58', '#4fa58a', '#5f86d0', '#fdfaf3', '#ea8a3c', '#8fb83f'],
  },
  {
    pole: [1.5, 4, 0.05],
    hoist: [0.2, 0.8, 0.01],
    fly: [0.4, 1.6, 0.01],
    tail: [0, 0.5, 0.01],
    sway: [0, 1, 0.05],
  },
);
