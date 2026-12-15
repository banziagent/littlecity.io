// The town's cannons answer a raid in Free build (Little City 1.1). Owner: pieces.
//
// Runs the battery (./guns.ts, Empire's own): when a raid's vessel comes within CANNON.range squares of
// a Cannon and nothing solid stands between them, the gun swings round to her and fires every
// CANNON.reload seconds from that moment, served from inside until a resident has run to it (or gone in
// and up, for one on a tower or keep): a flash, a plume of smoke, the gun jumping back, a ball in a high arc, and a
// splash or a hit. Each hit is one stage of the raid's own damage on that hull (./hit.ts): scorched and
// slowed, burning, broken and sinking, her raiders swimming for it. No player aiming, no jobs, no gold.
// At most CANNON.gunsPhone / gunsLaptop / gunsDesktop fire at once, and half the smoke at the life
// governor's rough levels (gunCap, ./guns.ts).
//
// lights/main: Empire's defence system (src/life/lights/raid/defence.system.ts) runs the same battery
// (batteryFor) where an empire is on the stage; there this system must stand aside (see the 1.1 handoff).

import { defineSystem, type LifeStage } from '@/life/api';
import { raidsOf } from '@/life/raid/raids';
import type { ShapePlan } from '@/resolve/plan';
import { batteryFor, dropBattery, type CannonBattery } from './guns';

interface State {
  stage: LifeStage;
  seed: number;
  battery: CannonBattery | null;
  shape: ShapePlan | null;
}

/** Has the town a Cannon? Only then is there a battery to run. */
const hasGuns = (shape: ShapePlan): boolean => {
  for (const s of shape.structures.values()) if (s.kind === 'cannon') return true;
  return false;
};

export default defineSystem<State>({
  id: 'cannon.battery',
  // After the raid (26), so its ships have moved this frame.
  order: 27,
  create(ctx) {
    return { stage: ctx.stage, seed: ctx.seed, battery: null, shape: null };
  },
  sync(st, next) {
    st.shape = next.shape;
    if (!st.battery && hasGuns(next.shape)) st.battery = batteryFor(st.stage, st.seed);
    st.battery?.sync(next.shape);
  },
  update(st, dt) {
    st.battery?.step(dt, raidsOf(st.stage).board);
  },
  dispose(st) {
    if (st.battery) dropBattery(st.stage);
    st.battery = null;
  },
});
