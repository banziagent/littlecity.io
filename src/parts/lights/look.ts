// The colours of the town's own things in "The lights went out" (src/parts/lights): the gold of a coin,
// a card's cord, bunting. Read inside builders, never at module load. Copied from the first Empire
// build's src/style/empire.ts so nothing here depends on the retired code.

export const LIGHTS_LOOK = {
  gold: '#f2c23a',
  goldDark: '#c48a1a',
  purse: '#b5793e',
  cord: '#7a4b2a',
  crate: '#c98b4a',
  crateBand: '#7d5330',
  banner: '#e56b58',
  /** The wreck's hull, its weathered planks and its torn sail. */
  hull: '#8a6a4a',
  hullDark: '#5e4632',
  sail: '#e9e0cc',
  /** Drag marks hauled up the sand from the wreck. */
  drag: '#d9c58f',
  /** The fire's wood smoke: the chimneys' white, a shade darker. */
  smoke: '#d8d2ca',
  /** The bundles the settlers carry, and the fire's stones. */
  bundle: '#c9b48a',
  stone: '#9c958a',
} as const;
