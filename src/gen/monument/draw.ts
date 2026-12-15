// The Monument (Empire only; Stage 4, chapter 5; pieces owner): a marble column on a stepped plinth, a figure
// on its top holding up a lamp whose flame burns by itself after dark (the lights went out; this one never
// does). One square; about as tall as a two-storey house, shorter than the Flag.
//
// Built standing on the origin (the centre of the cell's floor), the figure's lamp held out toward +X. Not
// a generator file: monument.gen.ts places it.

import { compose, rotationZ, translation } from '@/core/mat4';
import { PATTERN, type MeshBuilder } from '@/gen/mesh';
import { stick } from '@/parts/actors/boats/hull';
import { PALETTE } from '@/style/palette';

/** Heights: the plinth's three steps, the die, the column, its capital: where the figure stands. */
export const MONUMENT = { step: 0.07, die: 0.34, shaft: 0.92, top: 1.66 } as const;

export function drawMonument(b: MeshBuilder, wobble = 0.5): void {
  const { step, die, shaft } = MONUMENT;
  // The stepped plinth.
  b.with({ color: PALETTE.stoneShade, pattern: PATTERN.marble, ink: 'plinth' }, () => {
    [0.88, 0.72, 0.56].forEach((w, i) => b.boxAt([0, i * step, 0], [w, step, w], { skip: ['bottom'], bevelTop: true }));
  });
  // The die: a base moulding, the block, its cornice.
  const y0 = 3 * step;
  b.with({ color: PALETTE.marble, pattern: PATTERN.marble, ink: 'die' }, () => {
    b.boxAt([0, y0, 0], [0.46, 0.04, 0.46], { skip: ['bottom'] });
    b.boxAt([0, y0 + 0.04, 0], [0.4, die - 0.08, 0.4], { skip: ['bottom'] });
    b.boxAt([0, y0 + die - 0.04, 0], [0.47, 0.04, 0.47], { skip: ['bottom'], bevelTop: true });
  });
  // A sunk panel on each face of the die.
  b.with({ color: PALETTE.stoneShade, pattern: PATTERN.none, ink: 'panels' }, () => {
    const h0 = y0 + 0.09, h1 = y0 + die - 0.09, w = 0.13, f = 0.201;
    b.quad([-w, h0, f], [w, h0, f], [w, h1, f], [-w, h1, f]);
    b.quad([w, h0, -f], [-w, h0, -f], [-w, h1, -f], [w, h1, -f]);
    b.quad([f, h0, w], [f, h0, -w], [f, h1, -w], [f, h1, w]);
    b.quad([-f, h0, -w], [-f, h0, w], [-f, h1, w], [-f, h1, -w]);
  });
  // The column: a moulded base, a fluted shaft narrowing as it rises, a round capital under a square abacus.
  const c0 = y0 + die;
  b.with({ color: PALETTE.marble, pattern: PATTERN.marble, ink: 'column' }, () => {
    b.at(translation(0, c0, 0), () => {
      b.lathe([[0.135, 0], [0.135, 0.025], [0.115, 0.045], [0.1, 0.05]], { segments: 14 });
      b.lathe([[0.1, 0.05], [0.096, 0.05 + shaft * 0.35], [0.084, 0.05 + shaft]], { segments: 16 });
      b.lathe([[0.084, 0.05 + shaft], [0.096, 0.05 + shaft + 0.02], [0.125, 0.05 + shaft + 0.05]], { segments: 14 });
    });
    b.boxAt([0, c0 + shaft + 0.1, 0], [0.29, 0.045, 0.29], { bevelTop: true });
  });
  // Flutes: thin shade lines up the shaft.
  b.with({ color: PALETTE.stoneShade, pattern: PATTERN.none, ink: 'flutes' }, () => {
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2;
      const r0 = 0.1, r1 = 0.085;
      stick(b, [Math.cos(a) * r0, c0 + 0.08, Math.sin(a) * r0], [Math.cos(a) * r1, c0 + shaft + 0.02, Math.sin(a) * r1], 0.008, 0.004);
    }
  });
  // The figure: a robed figure in marble, the lamp held up and out.
  const top = c0 + shaft + 0.145;
  b.at(translation(0, top, 0), () => {
    b.with({ color: PALETTE.marble, pattern: PATTERN.marble, ink: 'figure' }, () => {
      b.lathe([[0.075, 0], [0.068, 0.05], [0.052, 0.15], [0.042, 0.2], [0.05, 0.215], [0.028, 0.235], [0, 0.24]], { segments: 10 });
      b.at(translation(0, 0.275, 0), () => b.lathe([[0, -0.04], [0.028, -0.032], [0.04, 0], [0.028, 0.032], [0, 0.04]], { segments: 10 }));
      // The raised arm out to +X, the other down at the side.
      stick(b, [0.03, 0.205, 0], [0.1, 0.34, 0.01], 0.026);
      stick(b, [-0.04, 0.2, 0], [-0.055, 0.1, 0.01], 0.024);
    });
    // The lamp: a little gilt bowl in the hand and its flame.
    b.at(compose(translation(0.105, 0.345, 0.012), rotationZ((wobble - 0.5) * 0.1)), () => {
      b.with({ color: '#d9a640', pattern: PATTERN.metal, ink: 'lamp' }, () => b.lathe([[0.012, -0.01], [0.038, 0.02], [0.034, 0.03]], { segments: 10 }));
      b.with({ color: PALETTE.yellow, pattern: PATTERN.glow, ink: 'flame' }, () => b.lathe([[0.022, 0.02], [0.026, 0.045], [0.016, 0.075], [0, 0.105]], { segments: 8, capBottom: true }));
    });
  });
}
