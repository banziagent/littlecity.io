// The raiders' banner (pieces owner; asked for by Voyage): a Flag standing in a raiders' nest is not an
// empire's flag. The nest's world is made by src/empire/sea/start.ts, which marks its seed here; the flag
// generator then draws that world's Flags red with a black band on a dark staff, so the camp reads hostile
// from across the sea. Nothing else is marked: Free build has no Flags at all.

const worlds = new Set<number>();

/** The world with this seed is a raiders' nest: its Flags are the raiders' banner. */
export function markRaidersWorld(seed: number): void {
  worlds.add(seed);
}

/** Whether a world's Flags are the raiders' banner. */
export function isRaidersWorld(seed: number): boolean {
  return worlds.has(seed);
}
