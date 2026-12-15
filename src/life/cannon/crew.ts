// The gunner on top (design 7; pieces owner): a gun on a tower, a keep or a lighthouse is served by a
// resident who runs to the building's door and goes in (a plan on the town's board); a few seconds
// later they come up through the roof behind the gun, stand to it, cover their ears as it fires, and
// go back down the way they came when the raid is over (the resident then comes out at the door).
//
// Drawn with the people's own pieces and look (src/parts/people), so it is the same person.

import type { Mat4Like } from '@/core/mat4';
import { buildPerson, lookOf, PIECES, type Look } from '@/parts/people/person';
import { poseOf } from '@/parts/people/pose';
import type { InstanceHandle, LifeStage } from '../api';
import { placeFigure } from '../mischief/crew';
import type { Person } from '../people/crowd';
import type { GunState } from './guns';

/** Seconds inside, climbing, before the gunner comes up on top. */
export const CLIMB_SECONDS = 3;
/** Seconds to come up through the roof (or go back down). */
const RISE = 0.6;
/** How far below the roof the gunner starts, out of sight. */
const BELOW = 0.5;

const HIDDEN: Mat4Like = [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, -60, 0, 1];

export class TopGunner {
  private readonly look: Look;
  private pieces: InstanceHandle[];
  private t = 0;
  private leaving = -1;
  private out = new Float32Array(80);

  constructor(
    stage: LifeStage,
    who: Person,
    private readonly g: GunState,
    private readonly delay: number,
  ) {
    this.look = lookOf(who.look, false);
    const meshes = buildPerson(this.look, `gunner-${who.id}`);
    this.pieces = PIECES.map((p) => {
      const h = stage.spawnMesh(meshes[p], HIDDEN);
      h.setVisible(false);
      return h;
    });
  }

  /** Standing at the gun (up the stairs and through the roof). */
  get ready(): boolean {
    return this.leaving < 0 && this.t >= this.delay + RISE;
  }

  /** Back down the way they came. */
  down(): void {
    if (this.leaving < 0) this.leaving = this.t < this.delay ? this.delay + RISE : Math.max(0, RISE - Math.max(0, this.t - this.delay));
  }

  /** Every frame; false once gone back down. */
  step(dt: number): boolean {
    this.t += dt;
    if (this.leaving >= 0) this.leaving += dt;
    const shown = this.t >= this.delay && this.leaving < RISE;
    if (!shown) {
      for (const h of this.pieces) h.setVisible(false);
      return this.leaving < 0 || this.leaving < RISE;
    }
    const up = Math.min(1, (this.t - this.delay) / RISE);
    const off = this.leaving >= 0 ? Math.max(0, 1 - this.leaving / RISE) : up;
    const { gun, heading } = this.g;
    // Behind the breech and to its side, facing the way the gun points.
    const fx = Math.sin(heading), fz = -Math.cos(heading);
    const x = gun.x - fx * 0.3 + -fz * 0.3, z = gun.z - fz * 0.3 + fx * 0.3;
    const y = gun.y - BELOW * (1 - off);
    const name = this.g.since < 0.9 ? 'cover' : 'ready';
    placeFigure(this.look, poseOf(name, this.t * 0.5), x, y, z, Math.PI - heading, this.out);
    for (let i = 0; i < this.pieces.length; i++) {
      const h = this.pieces[i]!;
      h.setMatrix(this.out.subarray(i * 16, i * 16 + 16));
      h.setVisible(true);
    }
    return true;
  }

  release(): void {
    for (const h of this.pieces) h.release();
    this.pieces = [];
  }
}
