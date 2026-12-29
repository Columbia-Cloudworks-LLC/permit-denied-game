import { describe, expect, it } from 'vitest';
import { buildPlanStreets, type CityPlan } from '../world/cityPlan';
import { CITY_PLANS } from '../world/cityPlans';
import { DESTINATIONS } from '../world/destinations';
import { destinationPlan } from '../world/destinationPlans';
import { RoadBuilder } from '../world/roads';
import { edgeExitNodes } from '../world/edgeRoads';
import { trafficGateways, publicReach } from './gateways';

function grid(plan: CityPlan) {
  const builder = new RoadBuilder();
  buildPlanStreets(builder, plan);
  return { network: builder.finish(), minX: -6, minY: -6, maxX: plan.width + 6, maxY: plan.depth + 6 };
}

const plans = DESTINATIONS.map(destinationPlan).filter(plan => plan !== undefined);
describe('authored street continuations', () => {
  it.each(plans)('$id has two-way public service inside the world margin', plan => {
    const town = grid(plan);
    const exits = trafficGateways(town);
    expect(edgeExitNodes(town.network, town)).toHaveLength(0);
    expect(exits.length).toBeGreaterThanOrEqual(2);
    for (const e of exits) {
      const inbound = town.network.lanes.find(l => l.id === e.inbound)!;
      const road = town.network.segments.find(s => s.id === inbound.segmentId)!;
      expect(road.laneIds).toContain(e.outbound);
      expect(road.roadClass).not.toBe('driveway');
      expect(inbound.dir === 1 ? road.points[0] : road.points.at(-1)).toMatchObject({ x: e.x, y: e.y });
      const reached = publicReach(town.network, e.inbound);
      for (const other of exits) if (e !== other) expect(reached.has(other.outbound)).toBe(true);
    }
    expect(trafficGateways(grid(plan))).toEqual(exits);
  });

  it('keeps Liberty Island and Navy Pier as local destinations', () => {
    const ny = trafficGateways(grid(CITY_PLANS['US-NY']!));
    expect(ny).toHaveLength(6);
    expect(ny.every(e => e.y === 0 || e.x === 0 || e.x === CITY_PLANS['US-NY']!.width)).toBe(true);
    expect(trafficGateways(grid(CITY_PLANS['US-IL']!))).toHaveLength(11);
  });

  it('respects setback portals, decorative ends, private lanes and isolated spurs', () => {
    const town = grid({ ...CITY_PLANS['US-IL']!, width: 100, depth: 100, streets: [
      { axis: 'x', at: 10, from: 3, to: 97, gateways: 'both' },
      { axis: 'x', at: 30, from: 0, to: 100, gateways: 'none' },
      { axis: 'x', at: 50, from: 0, to: 40 },
      { axis: 'x', at: 70, from: 0, to: 100, roadClass: 'driveway' },
    ] });
    const exits = trafficGateways(town);
    expect(exits.map(e => e.x)).toEqual([3, 97]);
    town.network.segments[0]!.laneIds.pop();
    expect(trafficGateways(town)).toEqual([]);
  });
});
