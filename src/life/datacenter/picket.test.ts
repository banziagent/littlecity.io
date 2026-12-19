// The protest outside a data center, stepped with no drawing (L76).

import { describe, expect, test } from 'vitest';
import { createPicket, PICKET, picketSize, type Forecourt, type Picket, type PicketEvent } from './picket';

const GROUND: Forecourt = { x: 20.5, y: 0.8, z: 21, nx: 0, nz: 1, ux: 1, uz: 0, left: 1, right: 1, deep: true };
const QUIET = { burning: false, sound: true };

/** Steps it, checking as it goes that nobody jumps; returns what happened. */
function run(p: Picket, seconds: number, env = QUIET): PicketEvent[] {
  const out: PicketEvent[] = [];
  const dt = 1 / 60;
  for (let t = 0; t < seconds; t += dt) {
    const before = p.protesters.map((q) => [q.x, q.z] as const);
    p.step(dt, env);
    p.protesters.forEach((q, i) => {
      const d = Math.hypot(q.x - before[i]![0], q.z - before[i]![1]);
      expect(d, `protester ${i} moved ${d.toFixed(3)} in a frame (${p.mood}, ${q.act})`).toBeLessThan(PICKET.run * dt * 1.5 + 1e-6);
    });
    out.push(...p.events);
  }
  return out;
}

describe('the picket', () => {
  test('as many as the forecourt has room for, seven at the most, fewer on a phone', () => {
    expect(picketSize({ left: 0, right: 0, deep: false })).toBe(4);
    expect(picketSize({ left: 1, right: 1, deep: true })).toBe(7);
    expect(picketSize({ left: 2, right: 2, deep: true }, true)).toBe(4);
  });

  test('they march a loop in front of the door, never through the wall, and stop to chant and throw tomatoes', () => {
    const p = createPicket(GROUND, 7, [], 5, true);
    expect(p.mood).toBe('march');
    const start = p.protesters.map((q) => [q.x, q.z]);
    run(p, 3);
    // Everybody has walked on, and everybody is out in front of the wall (z > 21) within the forecourt.
    p.protesters.forEach((q, i) => {
      expect(Math.hypot(q.x - start[i]![0]!, q.z - start[i]![1]!)).toBeGreaterThan(0.3);
      expect(q.z).toBeGreaterThan(21.3);
      expect(Math.abs(q.x - 20.5)).toBeLessThan(1.6);
    });
    const events = run(p, 22);
    expect(events.filter((e) => e.type === 'splat').length).toBeGreaterThan(0);
    // A splat is on the wall, beside the door (not on it).
    for (const e of events) if (e.type === 'splat') expect(Math.abs(e.x - 20.5)).toBeGreaterThan(0.55);
  });

  test('the robot: the door opens, it picks one, zaps them black and flat, and goes in; they get up and dust off', () => {
    const p = createPicket(GROUND, 6, [], 9, true);
    run(p, 1);
    p.provoke('robot');
    let opened = 0;
    let victim = -1;
    const dt = 1 / 60;
    for (let t = 0; t < 14 && p.robot.phase !== 'in' || t < 0.5; t += dt) {
      p.step(dt, QUIET);
      opened = Math.max(opened, p.robot.door);
      for (const e of p.events) if (e.type === 'zap') victim = e.victim;
      // While it looks them over, they hide behind their signs.
      if (p.robot.phase === 'lock') for (const q of p.protesters) if (q.sign >= 0) expect(q.signUp).toBeLessThan(0.5);
    }
    expect(opened).toBe(1);
    expect(p.robot.door).toBe(0);
    expect(p.robot.visible).toBe(false);
    expect(victim).toBeGreaterThanOrEqual(0);
    const v = p.protesters[victim]!;
    expect(v.charred).toBe(true);
    expect(['down', 'sit', 'dust']).toContain(v.act);
    run(p, PICKET.down + PICKET.sit + PICKET.dust + 1);
    expect(v.charred).toBe(false);
    expect(v.dazed).toBe(false);
    expect(v.act).toBe('none');
    expect(v.dropped).toBeNull();
  });

  test('the bottle: thrown at the door; when it burns they run, look on, and come back when it is out', () => {
    const p = createPicket(GROUND, 5, [], 3, true);
    run(p, 1);
    p.provoke('riot');
    const events = run(p, 5);
    const smash = events.find((e) => e.type === 'smash');
    expect(smash).toBeDefined();
    // At the door.
    expect(Math.abs(smash!.x - 20.5)).toBeLessThan(0.2);
    run(p, 0.2, { burning: true, sound: false });
    expect(p.mood).toBe('flee');
    run(p, 6, { burning: true, sound: false });
    expect(p.mood).toBe('watch');
    run(p, PICKET.calm - 1, { burning: false, sound: false });
    expect(p.mood).toBe('watch');
    run(p, 12, { burning: false, sound: false });
    expect(['march', 'chant']).toContain(p.mood);
    // No robot and no second bottle while the wall is being mended.
    const later = run(p, 120, { burning: false, sound: false });
    expect(later.some((e) => e.type === 'smash' || e.type === 'zap')).toBe(false);
    expect(p.robot.phase).toBe('in');
  });

  test('a zap makes them angry enough for the bottle, by themselves', () => {
    const p = createPicket(GROUND, 6, [], 11, true);
    const events = run(p, 110);
    const zap = events.findIndex((e) => e.type === 'zap'), smash = events.findIndex((e) => e.type === 'smash');
    expect(zap).toBeGreaterThanOrEqual(0);
    expect(smash).toBeGreaterThan(zap);
  });

  test('new, they arrive one after another; the data center gone, they cheer and go', () => {
    const p = createPicket(GROUND, 4, [], 2);
    expect(p.mood).toBe('arrive');
    expect(p.protesters.every((q) => q.scale === 0)).toBe(true);
    run(p, 0.3);
    expect(p.protesters.filter((q) => q.scale > 0)).toHaveLength(1);
    run(p, 12);
    expect(['march', 'chant']).toContain(p.mood);
    expect(p.protesters.every((q) => q.scale === 1)).toBe(true);
    p.disband();
    run(p, 4);
    expect(p.mood).toBe('gone');
    expect(p.protesters.every((q) => q.scale === 0)).toBe(true);
  });
});
