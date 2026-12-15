// A figure held in a pose of its own (Stage 4; pieces owner): the town's little person (src/parts/people),
// drawn from a Pose the caller makes, standing where the caller says, a tool riding the right arm. The
// sawyers at the pit and the quarrymen at the face. The same look as a Walker made with the same seed and
// index (./walker.ts), so one can take over from the other where they stand without a change.

import { rand } from '@/core/rand';
import type { Mat4Like, Vec3 } from '@/core/mat4';
import type { MeshData } from '@/gen/mesh';
import type { InstanceHandle, LifeStage } from '@/life/api';
import { aimArm, figureToBody } from '@/parts/people/hands';
import { buildPerson, lookOf, PIECES, rigOf, type Look, type Rig } from '@/parts/people/person';
import { rigMatrices, type Pose } from '@/parts/people/pose';

const HIDDEN: Mat4Like = [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, -60, 0, 1];
const REST: Pose = { legL: 0, legR: 0, armL: 0, armR: 0, outL: 0.1, outR: 0.1, lean: 0, lift: 0, twist: 0 };

/** A fresh pose at rest, to be set by hand. */
export const restPose = (): Pose => ({ ...REST });

export class Figure {
  readonly look: Look;
  readonly rig: Rig;
  private pieces: InstanceHandle[];
  private tool: InstanceHandle | null = null;
  private local = new Float32Array(80);
  private world = new Float32Array(80);
  shown = false;

  constructor(stage: LifeStage, seed: number, i: number, tool: MeshData | null = null) {
    const lookSeed = (rand(seed, 'settler', i) * 1e9) >>> 0;
    this.look = lookOf(lookSeed, false);
    this.rig = rigOf(this.look);
    const meshes = buildPerson(this.look, `settler-${lookSeed}`);
    this.pieces = PIECES.map((p) => stage.spawnMesh(meshes[p], HIDDEN));
    if (tool) this.tool = stage.spawnMesh(tool, HIDDEN);
  }

  /** Puts both hands on a point (figure frame, world units from the feet: x to his left-right, y up, z forward). */
  grip(pose: Pose, side: 1 | -1, p: Vec3): void {
    const k = 1 / this.look.scale;
    aimArm(pose, this.rig, side, figureToBody([p[0] * k, p[1] * k, p[2] * k], pose, this.rig));
  }

  /** Draws him in `pose` with his feet at (x, y, z), facing `heading` (0 along +Z, as a Walker's). */
  draw(pose: Pose, x: number, y: number, z: number, heading: number): void {
    rigMatrices(this.look, pose, this.local, 0, this.rig);
    const sc = this.look.scale, c = Math.cos(heading) * sc, sn = Math.sin(heading) * sc;
    const m = this.world;
    for (let i = 0; i < 5; i++) {
      const k = i * 16;
      for (let col = 0; col < 4; col++) {
        const o = k + col * 4;
        const lx = this.local[o]!, ly = this.local[o + 1]!, lz = this.local[o + 2]!;
        m[o] = c * lx + sn * lz + (col === 3 ? x : 0);
        m[o + 1] = sc * ly + (col === 3 ? y : 0);
        m[o + 2] = -sn * lx + c * lz + (col === 3 ? z : 0);
        m[o + 3] = col === 3 ? 1 : 0;
      }
      this.pieces[i]!.setMatrix(m.subarray(k, k + 16));
    }
    // The tool rides the right arm (PIECES[4]), as the people's hammers do.
    this.tool?.setMatrix(m.subarray(64, 80));
    this.shown = true;
  }

  hide(): void {
    if (!this.shown) return;
    for (const p of this.pieces) p.setMatrix(HIDDEN);
    this.tool?.setMatrix(HIDDEN);
    this.shown = false;
  }

  release(): void {
    for (const p of this.pieces) p.release();
    this.tool?.release();
    this.pieces = [];
    this.tool = null;
  }
}
