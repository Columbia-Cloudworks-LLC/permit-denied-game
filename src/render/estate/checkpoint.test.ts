import { Graphics } from 'pixi.js';
import { expect, it } from 'vitest';
import { biomeById } from '../../world/biomes';
import { climateById } from '../../world/climate';
import { countyAt, countyEnvironment } from '../../world/counties';
import { authorityProfile } from '../../game/authority';
import { createAuthority } from '../../sim/authority';
import { createTraffic, trafficConfigFor } from '../../vehicle/traffic';
import { pointOnRoad } from '../../world/roads';
import { traversalAt } from '../../world/terrain';
import { regionalPlacement } from '../../world/regionalCatalog';
import { REGIONS } from '../../world/regions';
import { createTown } from '../../world/town';
import { outfitEstate } from './architecture';
import { bindCheckpoint, paintApron, paintApproach } from './checkpoint';
import { gateRole } from './gatehouse';
import { privateDrive } from './privateDrive';

it.each(['US-CO', 'US-AZ', 'US-FL', 'US-HI', 'US-ME', 'US-CA'] as const)(
  '%s dresses the inspection lots and keeps the private drive open',
  (id) => {
    const region = REGIONS.find((r) => r.id === id)!;
    const c = countyAt(id, 7)!,
      env = countyEnvironment(region, 7);
    const t = createTown({
      district: 'd30',
      campaign: c.level,
      seed: c.seed,
      regional: regionalPlacement(region, 7),
      biome: biomeById(env.biomeId),
      climate: climateById(env.climateId),
    });
    const { gate } = t.estateApproach!;
    // No wild or roadside trees through the parking bays or the helipad.
    const wild = t.props.filter((p) => t.biome.trees.some((id) => id === p.assetId) || p.assetId === 'power-pole');
    expect(
      wild.some((p) => {
        const x = p.x + p.w / 2 - gate.x,
          y = p.y + p.d / 2 - gate.y;
        return (Math.abs(x) < 14.7 && y > -13 && y < 6.7) || Math.hypot(x + 10.87, y - 12.695) < 5.82;
      }),
    ).toBe(false);
    const road = privateDrive(t)!;
    expect(privateDrive({ ...t, estateApproach: undefined })).toBeUndefined();
    expect(road.borders.some((p) => p.bed && p.specimen)).toBe(true);
    expect(road.borders.some((p) => p.lamp)).toBe(true);
    expect(road.borders.some((p) => p.next)).toBe(true);
    const clear = ({ x, y }: { x: number; y: number }) =>
      traversalAt(t.surface, x, y) === 'open' && !pointOnRoad(t.network, x, y);
    expect(
      road.borders.every(
        (p) =>
          clear(p) &&
          (!p.bed || clear(p.bed)) &&
          (!p.next || !pointOnRoad(t.network, (p.x + p.next.x) / 2, (p.y + p.next.y) / 2)),
      ),
    ).toBe(true);

    t.traffic = createTraffic(t, trafficConfigFor(t), true);
    createAuthority(t, authorityProfile(7));
    const props = t.props.length,
      lots = t.buildings.length;
    outfitEstate(t);
    bindCheckpoint(t);
    const booths = t.buildings.filter((b) => gateRole(t, b));
    expect(booths.map((b) => gateRole(t, b)).sort()).toEqual(
      id === 'US-HI' ? [] : ['guardhouse', 'lookout', 'porter'],
    );
    const gates = t.props.filter((p) => p.assetId === 'chain-link-gate' && p.drawSiteProp);
    expect(gates.length).toBeGreaterThanOrEqual(2);
    expect(t.props).toHaveLength(props);
    expect(t.buildings).toHaveLength(lots);

    const g = new Graphics();
    const check = () => {
      const { width, height } = g.getLocalBounds();
      expect(width > 0 && height > 0 && Number.isFinite(width + height)).toBe(true);
      g.clear();
    };
    for (const b of booths)
      for (const model of [b.placeModel!, b.placeModel!.distant!]) {
        model.run(g);
        check();
      }
    for (const p of gates) {
      p.drawSiteProp!(g, p);
      check();
    }
    for (const paint of [paintApron, paintApproach]) {
      paint(g, t, id === 'US-CO');
      check();
    }
    g.destroy();
  },
);
