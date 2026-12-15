// FROZEN CONTRACT (Stage 0). Do not edit; see docs/swarm/CONTRACTS.md.
// Empire (2026-12-09): the pieces owner added `cannon`, `flag` and `empireOnly` (docs/empire/CONTRACTS.md),
// and in Stage 4 of the Lights `monument` (docs/lights/requests/pieces.md), last, so every code stays.
// Little City 1.1 (2026-12-15): the three are on Free build's tray too (`freeBuild`), by hand only, and
// the share code carries them from version 6 (src/world/save.ts).
//
// The one table every kind-specific behaviour reads (design sections 5 to 7).

/** A resolved block kind. */
export type Kind =
  | 'house'
  | 'tower'
  | 'lighthouse'
  | 'arch'
  | 'dock' // Auto can become these five
  | 'marble'
  | 'pillar'
  | 'stairs'
  | 'windmill'
  | 'tree'
  | 'fountain'
  | 'stall'
  | 'fence'
  | 'wall'
  | 'cannon'
  | 'flag' // Empire's own (empireOnly); Free build's too since 1.1 (freeBuild)
  | 'monument'; // Empire's own (Stage 4, pieces owner); not on Free build's tray (Derek, 2026-12-15), though its codes carry it
/** What is stored in the save: a kind, or 'auto' ("decide for me"). */
export type PlacedKind = Kind | 'auto';
export type FloorKind = 'path' | 'plaza' | 'garden' | 'field';
export type EdgeKind = 'fence' | 'wall';
/**
 * What a Structure can be. Floor regions are structures of a FloorKind;
 * fence and wall runs (cell pieces and edge pieces together) are structures
 * of kind 'fence' or 'wall'.
 */
export type StructureKind = Kind | FloorKind;

export interface KindInfo {
  /** Can carry other blocks (design section 5, "Solid"). */
  solid: boolean;
  /** Counts as a building block for the Auto rules (section 5, "Building block"). */
  building: boolean;
  /** Auto can resolve to it; it is in the Change tool's cycle. */
  autoTarget: boolean;
  /**
   * How blocks of this kind merge into one structure (section 6 table):
   * 'vertical' = directly above/below; 'touching' = any shared face;
   * 'run' = the kind's own run rule (arch runs and tiers, stair flights,
   * fence and wall runs including edge pieces).
   */
  merge: 'none' | 'vertical' | 'touching' | 'run';
  /** Merging also needs equal colour. */
  mergeNeedsColor: boolean;
  /** May only be placed onto a walkable top (terrain top or the top of a solid block). */
  needsWalkableTop: boolean;
  /** May only be placed at y = 0 over open water. */
  waterOnly: boolean;
  /** A floor already in the cell stays when this is placed (arch: only if the cell below is solid). */
  keepsFloor: boolean;
  /** Placed on bare terrain or water it gets palette index hash(seed, cell) mod 8; otherwise index 0. */
  variedColor: boolean;
  /** Which palette ramp its colour index selects from (src/style/palette.ts). */
  ramp: 'wall' | 'stone' | 'wood' | 'none';
  /**
   * A piece made for Empire (design section 7): not one of the fourteen, never chosen by the town maker
   * or a random edit, and outside the share code's four-bit kind field (version 6 writes it after an
   * escape). Left out of ALL_KINDS; listed in EMPIRE_KINDS.
   */
  empireOnly: boolean;
  /** Little City 1.1: an Empire piece Free build has too, placed by hand from the Ground drawer. */
  freeBuild: boolean;
}

const base: KindInfo = {
  solid: false,
  building: false,
  autoTarget: false,
  merge: 'none',
  mergeNeedsColor: false,
  needsWalkableTop: false,
  waterOnly: false,
  keepsFloor: false,
  variedColor: false,
  ramp: 'none',
  empireOnly: false,
  freeBuild: false,
};

export const KINDS: Record<Kind, KindInfo> = {
  house: { ...base, solid: true, building: true, autoTarget: true, merge: 'touching', mergeNeedsColor: true, variedColor: true, ramp: 'wall' },
  tower: { ...base, solid: true, building: true, autoTarget: true, merge: 'vertical', mergeNeedsColor: true, variedColor: true, ramp: 'stone' },
  lighthouse: { ...base, solid: true, building: true, autoTarget: true, merge: 'vertical' },
  arch: { ...base, solid: true, autoTarget: true, merge: 'run', keepsFloor: true, ramp: 'stone' },
  dock: { ...base, solid: true, autoTarget: true, merge: 'touching', waterOnly: true, ramp: 'wood' },
  marble: { ...base, solid: true, building: true, merge: 'touching', mergeNeedsColor: true, ramp: 'stone' },
  pillar: { ...base, solid: true, merge: 'vertical', ramp: 'stone' },
  stairs: { ...base, merge: 'run', needsWalkableTop: true, ramp: 'stone' },
  windmill: { ...base, building: true, merge: 'vertical', needsWalkableTop: true },
  tree: { ...base, needsWalkableTop: true, keepsFloor: true },
  fountain: { ...base, needsWalkableTop: true, keepsFloor: true },
  stall: { ...base, needsWalkableTop: true, keepsFloor: true },
  fence: { ...base, merge: 'run', needsWalkableTop: true, keepsFloor: true },
  wall: { ...base, merge: 'run', needsWalkableTop: true, keepsFloor: true, ramp: 'stone' },
  // Empire's two (design 7): each stands alone on a walkable top, like a stall, and keeps the floor under it.
  cannon: { ...base, needsWalkableTop: true, keepsFloor: true, empireOnly: true, freeBuild: true },
  flag: { ...base, needsWalkableTop: true, keepsFloor: true, empireOnly: true, freeBuild: true },
  // Stage 4 (pieces owner): the Monument, a marble column on a stepped plinth, alone on a walkable top like the Flag.
  monument: { ...base, needsWalkableTop: true, keepsFloor: true, empireOnly: true, freeBuild: false }, // Derek, 2026-12-15: not in Free build
};

/** The same facts for an unresolved Auto block: solid, a building block, varied colour. */
export const AUTO_INFO: KindInfo = { ...base, solid: true, building: true, variedColor: true, ramp: 'wall' };

export function placedInfo(kind: PlacedKind): KindInfo {
  return kind === 'auto' ? AUTO_INFO : KINDS[kind];
}

/**
 * The fourteen kinds of Stage 0, in the kind table's order. Everything that walks this (the town
 * maker, random edits, the codecs' tests, hashes and codes) sees exactly what it always saw. Empire's
 * kinds are EMPIRE_KINDS; EVERY_KIND is both, Empire's last. Free build's tray walks FREE_KINDS.
 */
export const ALL_KINDS = (Object.keys(KINDS) as Kind[]).filter((k) => !KINDS[k].empireOnly);
/** Empire's own kinds (design 7): Cannon, Flag and Monument. */
export const EMPIRE_KINDS = (Object.keys(KINDS) as Kind[]).filter((k) => KINDS[k].empireOnly);
/** Every kind: Free build's, then Empire's. Codes made from it keep Free build's codes as they were. */
export const EVERY_KIND: readonly Kind[] = [...ALL_KINDS, ...EMPIRE_KINDS];
/** Every kind Free build's tray offers (1.1: the fourteen, then the Empire pieces marked freeBuild). */
export const FREE_KINDS: readonly Kind[] = EVERY_KIND.filter((k) => !KINDS[k].empireOnly || KINDS[k].freeBuild);
/** A kind made for Empire (Cannon, Flag, Monument): outside ALL_KINDS and the share code's kind field. */
export function isEmpireKind(kind: PlacedKind | string): boolean {
  return kind === 'cannon' || kind === 'flag' || kind === 'monument';
}
/** The kinds Auto can become, in Change-tool order (Auto → these → Auto). */
export const AUTO_KINDS: readonly Kind[] = ['house', 'tower', 'lighthouse', 'arch', 'dock'];
export const FLOOR_KINDS: readonly FloorKind[] = ['path', 'plaza', 'garden', 'field'];
export const EDGE_KINDS: readonly EdgeKind[] = ['fence', 'wall'];
/** Number of colours in every palette ramp; Block.color is 0 … PALETTE_SIZE − 1. */
export const PALETTE_SIZE = 8;

export function isFloorKind(k: StructureKind): k is FloorKind {
  return k === 'path' || k === 'plaza' || k === 'garden' || k === 'field';
}
