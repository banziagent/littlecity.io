// Free build's yards and barracks at work (Little City 1.1): the preview village (scenarios/v11/yards.scenario.ts)
// run with the app's own wiring: the quarry's and the sawpit's crews there and working, the stock growing a cut a
// minute, the barracks' rank and the target's man in the Flag's colour, and the rank's drill a round that ends
// where it began; nobody in the ruins after a nuke, all back once mended.

import { describe, expect, test } from 'vitest';
import { bannerColor } from '@/gen/flag/draw';
import { buildScenario } from '@/scenario';
import { findScenario } from '@/scenario/discover';
import { createTurmoil } from '../../../../tests/helpers/turmoil';
import { drillAt, drillOn, DRILL } from './drill.system';
import { freeYardsOn } from './free-yards.system';
import { STACK_FIRST } from './yards';

describe('the yards and the barracks at work in Free build', () => {
  test('the crews work, the stock grows, the soldiers drill in the Flag’s colour', () => {
    const built = buildScenario(findScenario('v11-yards')!);
    const t = createTurmoil({ world: built.world, terrain: built.terrain });
    t.run(2);
    const yards = freeYardsOn(t.stage)!.yards;
    expect(yards.map((y) => y.kind).sort()).toEqual(['quarry', 'sawpit']);
    expect(yards.find((y) => y.kind === 'sawpit')!.crew).toEqual(['top', 'pit']);
    expect(yards.find((y) => y.kind === 'quarry')!.crew).toEqual(['pick', 'split']);
    expect(yards.every((y) => y.stock === STACK_FIRST)).toBe(true);
    t.run(61);
    expect(freeYardsOn(t.stage)!.yards.every((y) => y.stock === STACK_FIRST + 1), 'a cut a minute').toBe(true);
    const drill = drillOn(t.stage)!.barracks;
    expect(drill).toHaveLength(1);
    // A hall four long: a rank of three and the target's man, in the Flag's colour (swatch 6).
    expect(drill[0]!.soldiers).toBe(4);
    expect(drill[0]!.colour).toBe(bannerColor(6));
    expect(t.report().filter((k) => k.kind.startsWith('pieces.')).reduce((n, k) => n + k.nonFinite, 0), 'no broken matrices').toBe(0);
  }, 120_000);

  test('a nuke on the village: nobody at work or at drill in the ruins; mended, all back at it', () => {
    const built = buildScenario(findScenario('v11-yards')!);
    const t = createTurmoil({ world: built.world, terrain: built.terrain });
    t.run(3);
    t.mischief.dropNuke([20.5, 1.2, 22.5]);
    t.run(10);
    expect(freeYardsOn(t.stage)!.yards).toEqual([]);
    expect(drillOn(t.stage)!.barracks).toEqual([]);
    for (const [cell, b] of t.game.world.blocks) if (b.ruin) t.game.edit({ type: 'repair', cell });
    t.run(3);
    expect(freeYardsOn(t.stage)!.yards.map((y) => y.crew.length)).toEqual([2, 2]);
    expect(drillOn(t.stage)!.barracks.map((b) => b.soldiers)).toEqual([4]);
  }, 120_000);

  test('the drill: out a square and back, turned about and about again, the round ends where it began', () => {
    expect(drillAt(0).out).toBe(0);
    const outs = Array.from({ length: DRILL * 10 }, (_, i) => drillAt(i / 10));
    expect(Math.max(...outs.map((d) => d.out))).toBeCloseTo(1, 5);
    expect(Math.min(...outs.map((d) => d.out))).toBeGreaterThanOrEqual(0);
    expect(outs.some((d) => d.turn === 1), 'facing back on the way back').toBe(true);
    expect(drillAt(DRILL - 0.01).out).toBe(0);
    expect(drillAt(DRILL - 0.01).turn % 2).toBe(0);
  });
});
