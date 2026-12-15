import { afterEach, expect, test } from 'vitest';
import { loudness } from './sound.system';

const g = globalThis as { __lc?: unknown };
afterEach(() => {
  delete g.__lc;
});

test('a gun is loud close by and quieter across the island, and quieter again from the whole-island view', () => {
  g.__lc = { view: { getCamera: () => ({ zoom: 6, target: [20, 1, 20] }), getEyeCamera: () => null } };
  const near = loudness(20, 0.8, 20), far = loudness(32, 0.8, 20);
  expect(near).toBeGreaterThan(0.95);
  expect(far).toBeLessThan(near / 2.5);
  g.__lc = { view: { getCamera: () => ({ zoom: 1.6, target: [20, 1, 20] }), getEyeCamera: () => null } };
  expect(loudness(20, 0.8, 20)).toBeLessThan(near * 0.6);
  // Behind the gun in a job: the eye is the ear.
  g.__lc = { view: { getCamera: () => ({ zoom: 1.6, target: [0, 0, 0] }), getEyeCamera: () => ({ eye: [20, 1.5, 21] }) } };
  expect(loudness(20, 1.2, 20.3)).toBeGreaterThan(0.85);
});
