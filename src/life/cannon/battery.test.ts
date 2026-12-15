// The town's cannons answer a raid in Free build (Little City 1.1): the harbour town with guns along its
// shore (scenarios/v11/pieces-raid.scenario.ts), a longship summoned, and the guns crewed, swung round and
// firing on her; a ball that strikes counts on her hull as the raid's own damage.

import { describe, expect, test } from 'vitest';
import { buildScenario } from '@/scenario';
import { findScenario } from '@/scenario/discover';
import { createTurmoil } from '../../../tests/helpers/turmoil';
import { raidsOf } from '../raid/raids';
import { batteryFor } from './guns';

describe('the cannons in a raid', () => {
  test('a longship comes in: the guns swing round and fire on her at sea, are crewed, and their hits break her', () => {
    const built = buildScenario(findScenario('v11-pieces-raid')!);
    const t = createTurmoil({ world: built.world, terrain: built.terrain });
    t.run(3);
    const battery = batteryFor(t.stage, built.world.seed);
    expect(battery.guns.size, 'guns along the shore').toBeGreaterThan(6);
    const raids = raidsOf(t.stage);
    expect(raids.summon({ at: null, kind: 'landing' })).toBeNull();
    const raid = raids.current!;
    let turned = 0, s = 0;
    let firstShot = -1, firstShotBeat = '', hitsAtSea = 0;
    for (; s < 150 && (raid.ship?.hurt ?? 0) < 3; s++) {
      t.run(1);
      for (const g of battery.guns.values()) if (Math.abs(g.heading - g.gun.rest) > 0.05) turned++;
      if (firstShot < 0 && battery.tally.shots > 0) [firstShot, firstShotBeat] = [s, raid.beat];
      if (raid.beat === 'sighted' || raid.beat === 'landing') hitsAtSea = battery.tally.hits;
    }
    console.log(`after ${s} s: ${battery.tally.shots} shots, ${battery.tally.hits} hits (${hitsAtSea} before she landed), the longship's damage ${raid.ship?.hurt}; first shot at ${firstShot} s (${firstShotBeat})`);
    expect(turned, 'a gun swung round off its rest').toBeGreaterThan(0);
    // The guns open fire as she comes in, not only once a gunner has run to them (then she was already ashore).
    expect(['sighted', 'landing'], 'the first shot while she is still at sea').toContain(firstShotBeat);
    expect(hitsAtSea, 'hit before she lands').toBeGreaterThan(0);
    expect(battery.tally.shots, 'shots fired').toBeGreaterThan(0);
    expect(battery.tally.hits, 'hits on the hull').toBeGreaterThan(0);
    expect(raid.ship?.hurt ?? 3, 'the longship took the hits').toBeGreaterThan(0);
  }, 300_000);
});
